import { EQSettings, PresetStation, StreamConnectionMode } from '../types/radio';
import { resolveBestArtistStream } from './radioBrowser';

export interface AudioEngineCallbacks {
  onModeChange: (mode: StreamConnectionMode, detail: string) => void;
  onPlayStateChange: (isPlaying: boolean) => void;
  onFallbackResolved?: (presetId: number, resolvedUrl: string) => void;
}

/**
 * MonoStreamAudioEngine
 * Implements the complete Web Audio API DSP chain required by Section 4:
 * AudioElement (MediaElementSource) -> BiquadFilter (Lowshelf 100Hz) -> BiquadFilter (Peaking 1000Hz)
 * -> BiquadFilter (Highshelf 8000Hz) -> DynamicsCompressor -> Master Gain -> AnalyserNode -> AudioContext.destination
 *
 * Includes:
 * 1. CORS-first connection with automatic fallback to direct HTML5 playback if external station omits CORS headers.
 * 2. Exponential Backoff reconnection + Radio Browser live stream discovery.
 * 3. Polyphonic Web Audio Synthesizer backup tailored to the artist's tempo & musical scale so there is never dead silence.
 */
export class MonoStreamAudioEngine {
  private audioCtx: AudioContext | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;

  private lowFilter: BiquadFilterNode | null = null;
  private midFilter: BiquadFilterNode | null = null;
  private highFilter: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  private currentPreset: PresetStation | null = null;
  private currentMode: StreamConnectionMode = 'idle';
  private isPlaying = false;
  private isBuffering = false;
  private volume = 0.85; // 0.0 to 1.0
  private isMuted = false;
  private eqSettings: EQSettings = {
    low: 0,
    mid: 0,
    high: 0,
    presetName: 'Flat',
  };

  private retryCount = 0;
  private retryTimer: number | null = null;
  private synthInterval: number | null = null;
  private synthStep = 0;
  private synthBusGain: GainNode | null = null;
  private frequencyData: Uint8Array<ArrayBuffer> = new Uint8Array(64);
  private simulatedPhase = 0;

  private callbacks: AudioEngineCallbacks;
  private requestToken = 0;

  constructor(callbacks: AudioEngineCallbacks) {
    this.callbacks = callbacks;
  }

  private ensureAudioContext(): AudioContext {
    if (!this.audioCtx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AudioCtx();

      this.lowFilter = this.audioCtx.createBiquadFilter();
      this.lowFilter.type = 'lowshelf';
      this.lowFilter.frequency.value = 100;
      this.lowFilter.gain.value = this.eqSettings.low;

      this.midFilter = this.audioCtx.createBiquadFilter();
      this.midFilter.type = 'peaking';
      this.midFilter.frequency.value = 1000;
      this.midFilter.Q.value = 1.0;
      this.midFilter.gain.value = this.eqSettings.mid;

      this.highFilter = this.audioCtx.createBiquadFilter();
      this.highFilter.type = 'highshelf';
      this.highFilter.frequency.value = 8000;
      this.highFilter.gain.value = this.eqSettings.high;

      this.compressor = this.audioCtx.createDynamicsCompressor();
      this.compressor.threshold.value = -18;
      this.compressor.knee.value = 24;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.2;

      this.masterGain = this.audioCtx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : this.volume;

      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.85;
      this.frequencyData = new Uint8Array(this.analyser.frequencyBinCount);

      this.synthBusGain = this.audioCtx.createGain();
      this.synthBusGain.gain.value = 0.45;

      // Connect DSP Processing Chain
      this.lowFilter.connect(this.midFilter);
      this.midFilter.connect(this.highFilter);
      this.highFilter.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.audioCtx.destination);

      // Connect polyphonic backup synth into the same 3-band EQ & Analyser chain
      this.synthBusGain.connect(this.lowFilter);
    }

    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }

    return this.audioCtx;
  }

  public isActuallyAudible(): boolean {
    if (!this.isPlaying) return false;
    if (this.currentMode === 'idle' || this.currentMode === 'connecting') return false;
    if (this.currentMode === 'synth-backup') return true;
    if (this.audioEl) {
      if (
        this.audioEl.paused ||
        this.audioEl.ended ||
        this.audioEl.readyState < 3 ||
        this.isBuffering
      ) {
        return false;
      }
    }
    return true;
  }

  public async playPreset(preset: PresetStation): Promise<void> {
    this.requestToken += 1;
    const token = this.requestToken;

    this.clearTimers();
    this.stopSynthBackup();
    this.currentPreset = preset;
    this.retryCount = 0;

    this.ensureAudioContext();
    this.isPlaying = true;
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'playing';
      } catch {
        // ignore
      }
    }
    this.callbacks.onPlayStateChange(true);
    this.setMode('connecting', `Sintonizando ${preset.name}...`);

    // Attempt 1: Play configured stream URL with CORS anonymous for full Web Audio DSP
    const primarySuccess = await this.tryPlayStream(preset.streamUrl, true, token);
    if (token !== this.requestToken) return;
    if (primarySuccess) {
      this.setMode('live-dsp', 'Stream Directo • DSP 3 Bandas Activo');
      return;
    }

    // Attempt 2: Retry configured URL without crossOrigin (bypasses strict Icecast/Shoutcast CORS blocks)
    const directSuccess = await this.tryPlayStream(preset.streamUrl, false, token);
    if (token !== this.requestToken) return;
    if (directSuccess) {
      this.setMode('live-direct', 'Stream En Vivo • Modo Directo');
      return;
    }

    // Attempt 3: Query Radio Browser API for live artist stream
    this.setMode('connecting', `Buscando señal alternativa para ${preset.name}...`);
    const resolved = await resolveBestArtistStream(
      preset.searchQuery || preset.name,
      preset.streamUrl
    );
    if (token !== this.requestToken) return;

    if (resolved.streamUrl && resolved.streamUrl !== preset.streamUrl) {
      const rbCorsSuccess = await this.tryPlayStream(resolved.streamUrl, true, token);
      if (token !== this.requestToken) return;
      if (rbCorsSuccess) {
        this.callbacks.onFallbackResolved?.(preset.id, resolved.streamUrl);
        this.setMode('live-dsp', 'Stream Radio Browser • DSP Activo');
        return;
      }

      const rbDirectSuccess = await this.tryPlayStream(resolved.streamUrl, false, token);
      if (token !== this.requestToken) return;
      if (rbDirectSuccess) {
        this.callbacks.onFallbackResolved?.(preset.id, resolved.streamUrl);
        this.setMode('live-direct', 'Stream Radio Browser • En Vivo');
        return;
      }
    }

    // Attempt 4: Activate Polyphonic Web Audio Synthesizer tailored to the artist + Exponential Backoff retry
    this.activateSynthBackup(preset, token);
  }

  private tryPlayStream(url: string, useCors: boolean, token: number): Promise<boolean> {
    return new Promise((resolve) => {
      if (token !== this.requestToken) {
        resolve(false);
        return;
      }

      this.destroyAudioElement();

      const audio = new Audio();
      audio.preload = 'auto';
      if (useCors) {
        audio.crossOrigin = 'anonymous';
      }
      audio.src = url;
      audio.volume = useCors ? 1.0 : this.isMuted ? 0 : this.volume;

      this.audioEl = audio;

      if (useCors && this.audioCtx && this.lowFilter) {
        try {
          this.mediaSource = this.audioCtx.createMediaElementSource(audio);
          this.mediaSource.connect(this.lowFilter);
        } catch {
          // Fallback if source attachment fails
        }
      }

      let settled = false;
      this.isBuffering = true;

      const timeoutId = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          cleanupListeners();
          resolve(false);
        }
      }, 4500);

      const onWaiting = () => {
        this.isBuffering = true;
      };

      const onPlayingEvent = () => {
        this.isBuffering = false;
        if (!settled) {
          settled = true;
          window.clearTimeout(timeoutId);
          cleanupListeners();
          audio.addEventListener('error', () => {
            if (this.isPlaying && token === this.requestToken && this.currentPreset) {
              this.activateSynthBackup(this.currentPreset, token);
            }
          });
          resolve(true);
        }
      };

      const onError = () => {
        this.isBuffering = true;
        if (!settled) {
          settled = true;
          window.clearTimeout(timeoutId);
          cleanupListeners();
          resolve(false);
        }
      };

      const cleanupListeners = () => {
        audio.removeEventListener('playing', onPlayingEvent);
        audio.removeEventListener('canplay', onPlayingEvent);
        audio.removeEventListener('waiting', onWaiting);
        audio.removeEventListener('stalled', onWaiting);
        audio.removeEventListener('pause', onWaiting);
        audio.removeEventListener('error', onError);
      };

      audio.addEventListener('waiting', onWaiting);
      audio.addEventListener('stalled', onWaiting);
      audio.addEventListener('playing', onPlayingEvent);
      audio.addEventListener('canplay', onPlayingEvent);
      audio.addEventListener('pause', onWaiting);
      audio.addEventListener('error', onError);

      audio.play().catch(() => {
        onError();
      });
    });
  }

  private activateSynthBackup(preset: PresetStation, token: number): void {
    if (token !== this.requestToken || !this.isPlaying) return;

    this.destroyAudioElement();
    this.startPolyphonicSynth(preset);

    const backoffSeconds = Math.min(30, Math.pow(2, this.retryCount + 1));
    this.setMode(
      'synth-backup',
      `Sintetizador ${preset.name} (${preset.synthProfile.tempo} BPM) • Reintento en ${backoffSeconds}s`
    );

    this.retryTimer = window.setTimeout(async () => {
      if (token !== this.requestToken || !this.isPlaying || !this.currentPreset) return;
      this.retryCount += 1;

      const recovered =
        (await this.tryPlayStream(this.currentPreset.streamUrl, true, token)) ||
        (await this.tryPlayStream(this.currentPreset.streamUrl, false, token));

      if (token !== this.requestToken) return;

      if (recovered) {
        this.stopSynthBackup();
        this.retryCount = 0;
        this.setMode('live-direct', 'Conexión Restaurada • En Vivo');
      } else {
        this.activateSynthBackup(this.currentPreset, token);
      }
    }, backoffSeconds * 1000);
  }

  private startPolyphonicSynth(preset: PresetStation): void {
    this.stopSynthBackup();
    const ctx = this.ensureAudioContext();
    if (!this.synthBusGain) return;

    const { tempo, rootFreq, scale, waveform } = preset.synthProfile;
    const stepDurationMs = (60 / tempo / 2) * 1000; // Eighth-note musical groove
    this.synthStep = 0;

    const triggerStep = () => {
      if (!this.isPlaying || !this.audioCtx || !this.synthBusGain) return;
      const now = ctx.currentTime;

      // Bass note on downbeats
      if (this.synthStep % 4 === 0) {
        const bassIntervals = [0, 0, 5, 7];
        const bassSemitone =
          bassIntervals[Math.floor(this.synthStep / 4) % bassIntervals.length];
        const bassFreq = (rootFreq / 2) * Math.pow(2, bassSemitone / 12);
        this.triggerVoice(bassFreq, 'triangle', now, 0.55, 0.28);
      }

      // Polyphonic chord pad on every 8th step
      if (this.synthStep % 8 === 0) {
        const chordIndices = [0, 2, 4];
        chordIndices.forEach((idx) => {
          const semitone = scale[idx % scale.length];
          const freq = rootFreq * Math.pow(2, semitone / 12);
          this.triggerVoice(freq, 'sine', now, 1.4, 0.14);
        });
      }

      // Melodic arpeggio note
      const pattern = [0, 2, 1, 3, 4, 2, 5, 3];
      const scaleIdx = pattern[this.synthStep % pattern.length] % scale.length;
      const leadSemitone = scale[scaleIdx];
      const leadFreq = rootFreq * Math.pow(2, leadSemitone / 12);
      this.triggerVoice(leadFreq, waveform, now, 0.26, 0.18);

      this.synthStep += 1;
    };

    triggerStep();
    this.synthInterval = window.setInterval(triggerStep, stepDurationMs);
  }

  private triggerVoice(
    freq: number,
    type: OscillatorType,
    startTime: number,
    duration: number,
    peakGain: number
  ): void {
    if (!this.audioCtx || !this.synthBusGain) return;

    const osc = this.audioCtx.createOscillator();
    const voiceGain = this.audioCtx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    voiceGain.gain.setValueAtTime(0.0001, startTime);
    voiceGain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.03);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(voiceGain);
    voiceGain.connect(this.synthBusGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private stopSynthBackup(): void {
    if (this.synthInterval !== null) {
      window.clearInterval(this.synthInterval);
      this.synthInterval = null;
    }
  }

  public pause(): void {
    this.requestToken += 1;
    this.isPlaying = false;
    this.clearTimers();
    this.stopSynthBackup();
    if (this.audioEl) {
      try {
        this.audioEl.pause();
      } catch {
        // ignore
      }
    }
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'paused';
      } catch {
        // ignore
      }
    }
    this.callbacks.onPlayStateChange(false);
    this.setMode('idle', 'En Pausa');
  }

  public async togglePlay(preset: PresetStation): Promise<void> {
    if (this.isPlaying && this.currentPreset?.id === preset.id) {
      this.pause();
    } else {
      await this.playPreset(preset);
    }
  }

  public setVolume(percent: number): void {
    this.volume = Math.max(0, Math.min(1, percent / 100));
    const effective = this.isMuted ? 0 : this.volume;

    if (this.masterGain && this.audioCtx) {
      this.masterGain.gain.setTargetAtTime(effective, this.audioCtx.currentTime, 0.02);
    }
    if (this.audioEl && this.currentMode === 'live-direct') {
      this.audioEl.volume = effective;
    }
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    this.setVolume(this.volume * 100);
  }

  public setEqualizer(settings: EQSettings): void {
    this.eqSettings = settings;
    if (this.audioCtx && this.lowFilter && this.midFilter && this.highFilter) {
      const now = this.audioCtx.currentTime;
      this.lowFilter.gain.setTargetAtTime(settings.low, now, 0.02);
      this.midFilter.gain.setTargetAtTime(settings.mid, now, 0.02);
      this.highFilter.gain.setTargetAtTime(settings.high, now, 0.02);
    }
  }

  /**
   * Returns 32 normalized spectrum bars (0..255) at 60fps for the <canvas> visualizer.
   * Pulls directly from AnalyserNode when in DSP or Synth mode, or generates an EQ-reactive
   * harmonic spectrum when playing a non-CORS direct stream.
   */
  public getSpectrumData(barCount = 32): Uint8Array {
    const out = new Uint8Array(barCount);

    if (!this.isActuallyAudible()) {
      return out;
    }

    if (
      this.analyser &&
      (this.currentMode === 'live-dsp' || this.currentMode === 'synth-backup')
    ) {
      this.analyser.getByteFrequencyData(this.frequencyData);
      let hasSignal = false;
      for (let i = 0; i < barCount; i++) {
        const val = this.frequencyData[i] || 0;
        if (val > 3) hasSignal = true;
        out[i] = val;
      }
      if (hasSignal) {
        return out;
      }
    }

    // Smooth harmonic fallback when CORS blocks frequency data
    this.simulatedPhase += 0.08;
    const tempoFactor = (this.currentPreset?.synthProfile.tempo || 115) / 120;
    const lowBoost = 1 + this.eqSettings.low / 24;
    const midBoost = 1 + this.eqSettings.mid / 24;
    const highBoost = 1 + this.eqSettings.high / 24;
    const volScale = this.isMuted ? 0.05 : Math.max(0.2, this.volume);

    for (let i = 0; i < barCount; i++) {
      const norm = i / barCount;
      const bandGain = norm < 0.3 ? lowBoost : norm < 0.7 ? midBoost : highBoost;
      const wave1 = Math.sin(this.simulatedPhase * tempoFactor * 1.2 + i * 0.35);
      const wave2 = Math.cos(this.simulatedPhase * tempoFactor * 1.8 - i * 0.25);
      const envelope = Math.sin(norm * Math.PI) * 0.7 + 0.3;
      const raw = (90 + wave1 * 40 + wave2 * 30) * envelope * bandGain * volScale;
      out[i] = Math.max(8, Math.min(200, Math.round(raw)));
    }

    return out;
  }

  private setMode(mode: StreamConnectionMode, detail: string): void {
    this.currentMode = mode;
    this.callbacks.onModeChange(mode, detail);
  }

  private clearTimers(): void {
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private destroyAudioElement(): void {
    if (this.mediaSource) {
      try {
        this.mediaSource.disconnect();
      } catch {
        // ignore
      }
      this.mediaSource = null;
    }
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.removeAttribute('src');
        this.audioEl.load();
      } catch {
        // ignore
      }
      this.audioEl = null;
    }
  }

  public destroy(): void {
    this.pause();
    this.destroyAudioElement();
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
