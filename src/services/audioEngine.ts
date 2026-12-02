import { EQSettings, PresetStation, StreamConnectionMode } from '../types/radio';
import { resolveBestArtistStream } from './radioBrowser';

export interface AudioEngineCallbacks {
  onModeChange: (mode: StreamConnectionMode, detail: string) => void;
  onPlayStateChange: (isPlaying: boolean) => void;
  onFallbackResolved?: (presetId: number, resolvedUrl: string) => void;
}

/**
 * MonoStreamAudioEngine
 * Implements the Web Audio API DSP chain:
 * AudioElement (MediaElementSource) -> BiquadFilter (Lowshelf 100Hz) -> BiquadFilter (Peaking 1000Hz)
 * -> BiquadFilter (Highshelf 8000Hz) -> DynamicsCompressor -> Master Gain -> AnalyserNode (fftSize=256, smoothingTimeConstant=0.75) -> AudioContext.destination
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
  private keepAliveOsc: OscillatorNode | null = null;
  private keepAliveGain: GainNode | null = null;

  private currentPreset: PresetStation | null = null;
  private currentMode: StreamConnectionMode = 'idle';
  private isPlaying = false;
  private isAudible = false;
  private isSearchingSignal = false;
  private isBuffering = false;
  private lastKnownTime = 0;
  private lastTimeCheckAt = 0;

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
  private frequencyData: Uint8Array<ArrayBuffer> = new Uint8Array(128);

  // Per-band transient energy modulator state for non-CORS external streams (no fixed dual-mountain sine wave)
  private bandEnergy: Float32Array = new Float32Array(64);
  private bandTargets: Float32Array = new Float32Array(64);
  private lastTransientTime = 0;
  private beatStep = 0;

  private callbacks: AudioEngineCallbacks;
  private requestToken = 0;

  constructor(callbacks: AudioEngineCallbacks) {
    this.callbacks = callbacks;
  }

  private ensureAudioContext(): AudioContext {
    if (!this.audioCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.75;
      this.frequencyData = new Uint8Array(this.analyser.frequencyBinCount);

      // Connect DSP Processing Chain
      this.lowFilter.connect(this.midFilter);
      this.midFilter.connect(this.highFilter);
      this.highFilter.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.audioCtx.destination);

      // Silent Keep-Alive Oscillator Bridge (gain = 0.0001 connected directly to destination, bypassing analyser)
      // Ensures Tesla Chromium retains MediaSession ownership while paused
      this.ensureKeepAliveBridge();
    }

    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }

    this.ensureKeepAliveBridge();

    return this.audioCtx;
  }

  private ensureKeepAliveBridge(): void {
    if (!this.audioCtx) return;
    if (!this.keepAliveOsc || !this.keepAliveGain) {
      try {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 20;
        gain.gain.value = 0.0001; // Inaudible keep-alive signal
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start();
        this.keepAliveOsc = osc;
        this.keepAliveGain = gain;
      } catch {
        // ignore
      }
    } else if (this.keepAliveGain && this.audioCtx) {
      this.keepAliveGain.gain.setValueAtTime(0.0001, this.audioCtx.currentTime);
    }
  }

  public async resumeAudioContextAndPlay(preset: PresetStation): Promise<void> {
    const ctx = this.ensureAudioContext();
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // ignore
      }
    }
    this.ensureKeepAliveBridge();

    // If the same preset's audio element is already loaded and simply paused, try immediate play() first
    if (
      this.audioEl &&
      this.currentPreset?.id === preset.id &&
      this.audioEl.src &&
      this.audioEl.paused
    ) {
      this.isPlaying = true;
      this.callbacks.onPlayStateChange(true);
      if ('mediaSession' in navigator) {
        try {
          navigator.mediaSession.playbackState = 'playing';
        } catch {
          // ignore
        }
      }
      try {
        await this.audioEl.play();
        this.isSearchingSignal = false;
        this.markAudibleIfReady();
        this.setMode(
          this.mediaSource ? 'live-dsp' : 'live-direct',
          this.mediaSource ? 'Stream Directo • DSP 3 Bandas Activo' : 'Stream En Vivo • Modo Directo'
        );
        return;
      } catch {
        // Fall through to full playPreset stream reconnection if paused stream buffer expired
      }
    }

    await this.playPreset(preset);
  }

  public getAudioElement(): HTMLAudioElement | null {
    return this.audioEl;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public isSearchingOrBuffering(): boolean {
    return (
      this.isSearchingSignal ||
      this.isBuffering ||
      this.currentMode === 'idle' ||
      this.currentMode === 'connecting'
    );
  }

  /**
   * Returns true ONLY when the real <audio> element is actively playing,
   * readyState >= 3, audio.currentTime > 0, not searching/buffering, and currentTime is advancing.
   */
  public isActuallyAudible(): boolean {
    if (!this.isPlaying || !this.isAudible || this.isSearchingOrBuffering()) {
      return false;
    }
    const audio = this.audioEl;
    if (!audio || audio.paused || audio.ended || audio.readyState < 3 || audio.currentTime <= 0) {
      return false;
    }

    const now = performance.now();
    const ct = audio.currentTime;
    if (now - this.lastTimeCheckAt > 450) {
      if (ct === this.lastKnownTime) {
        return false;
      }
      this.lastKnownTime = ct;
      this.lastTimeCheckAt = now;
    }

    return true;
  }

  public async playPreset(preset: PresetStation): Promise<void> {
    this.requestToken += 1;
    const token = this.requestToken;

    this.isAudible = false;
    this.isSearchingSignal = true;
    this.isBuffering = true;
    this.lastKnownTime = 0;
    this.lastTimeCheckAt = 0;
    this.bandEnergy.fill(0);
    this.bandTargets.fill(0);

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
      this.isSearchingSignal = false;
      this.markAudibleIfReady();
      this.setMode('live-dsp', 'Stream Directo • DSP 3 Bandas Activo');
      return;
    }

    // Attempt 2: Retry configured URL without crossOrigin (bypasses strict Icecast/Shoutcast CORS blocks)
    const directSuccess = await this.tryPlayStream(preset.streamUrl, false, token);
    if (token !== this.requestToken) return;
    if (directSuccess) {
      this.isSearchingSignal = false;
      this.markAudibleIfReady();
      this.setMode('live-direct', 'Stream En Vivo • Modo Directo');
      return;
    }

    // Attempt 3: Query Radio Browser API for live artist stream
    this.isAudible = false;
    this.isSearchingSignal = true;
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
        this.isSearchingSignal = false;
        this.markAudibleIfReady();
        this.callbacks.onFallbackResolved?.(preset.id, resolved.streamUrl);
        this.setMode('live-dsp', 'Stream Radio Browser • DSP Activo');
        return;
      }

      const rbDirectSuccess = await this.tryPlayStream(resolved.streamUrl, false, token);
      if (token !== this.requestToken) return;
      if (rbDirectSuccess) {
        this.isSearchingSignal = false;
        this.markAudibleIfReady();
        this.callbacks.onFallbackResolved?.(preset.id, resolved.streamUrl);
        this.setMode('live-direct', 'Stream Radio Browser • En Vivo');
        return;
      }
    }

    // Attempt 4: Schedule exponential backoff reconnection (keep spectrum completely flat while reconnecting)
    this.scheduleStreamReconnect(preset, token);
  }

  private markAudibleIfReady(): void {
    const audio = this.audioEl;
    if (
      audio &&
      !audio.paused &&
      !audio.ended &&
      audio.readyState >= 3 &&
      !this.isSearchingSignal
    ) {
      this.isBuffering = false;
      this.isAudible = true;
      this.lastKnownTime = audio.currentTime;
      this.lastTimeCheckAt = performance.now();
    } else {
      this.isAudible = false;
    }
  }

  private tryPlayStream(url: string, useCors: boolean, token: number): Promise<boolean> {
    return new Promise((resolve) => {
      if (token !== this.requestToken) {
        resolve(false);
        return;
      }

      this.isAudible = false;
      this.isBuffering = true;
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

      const timeoutId = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.isAudible = false;
          this.isBuffering = true;
          cleanupStartupListeners();
          resolve(false);
        }
      }, 4500);

      const onSilenceEvent = () => {
        if (this.audioEl === audio) {
          this.isAudible = false;
          this.isBuffering = true;
        }
      };

      const onRuntimePlaying = () => {
        if (this.audioEl !== audio || token !== this.requestToken) return;
        if (!audio.paused && audio.readyState >= 3 && !this.isSearchingSignal) {
          this.isBuffering = false;
          this.isAudible = true;
          this.lastKnownTime = audio.currentTime;
          this.lastTimeCheckAt = performance.now();
        }
      };

      const onTimeUpdate = () => {
        if (this.audioEl !== audio || token !== this.requestToken) return;
        if (
          !audio.paused &&
          audio.readyState >= 3 &&
          audio.currentTime > 0 &&
          !this.isSearchingSignal
        ) {
          this.isBuffering = false;
          this.isAudible = true;
        }
      };

      audio.addEventListener('loadstart', onSilenceEvent);
      audio.addEventListener('waiting', onSilenceEvent);
      audio.addEventListener('stalled', onSilenceEvent);
      audio.addEventListener('emptied', onSilenceEvent);
      audio.addEventListener('pause', onSilenceEvent);
      audio.addEventListener('ended', onSilenceEvent);
      audio.addEventListener('playing', onRuntimePlaying);
      audio.addEventListener('timeupdate', onTimeUpdate);

      const onInitialPlaying = () => {
        if (settled) return;
        if (!audio.paused && audio.readyState >= 3) {
          settled = true;
          window.clearTimeout(timeoutId);
          cleanupStartupListeners();
          this.isBuffering = false;
          if (!this.isSearchingSignal) {
            this.isAudible = true;
            this.lastKnownTime = audio.currentTime;
            this.lastTimeCheckAt = performance.now();
          }
          audio.addEventListener('error', () => {
            this.isAudible = false;
            this.isBuffering = true;
            if (this.isPlaying && token === this.requestToken && this.currentPreset) {
              this.scheduleStreamReconnect(this.currentPreset, token);
            }
          });
          resolve(true);
        }
      };

      const onInitialError = () => {
        this.isAudible = false;
        this.isBuffering = true;
        if (!settled) {
          settled = true;
          window.clearTimeout(timeoutId);
          cleanupStartupListeners();
          resolve(false);
        }
      };

      const cleanupStartupListeners = () => {
        audio.removeEventListener('playing', onInitialPlaying);
        audio.removeEventListener('error', onInitialError);
      };

      audio.addEventListener('playing', onInitialPlaying);
      audio.addEventListener('error', onInitialError);

      audio.play().catch(() => {
        onInitialError();
      });
    });
  }

  private scheduleStreamReconnect(preset: PresetStation, token: number): void {
    if (token !== this.requestToken || !this.isPlaying) return;

    this.isAudible = false;
    this.isSearchingSignal = true;
    this.isBuffering = true;
    this.stopSynthBackup();
    this.destroyAudioElement();

    const backoffSeconds = Math.min(20, Math.pow(2, this.retryCount + 1));
    this.setMode(
      'connecting',
      `Buscando señal alternativa para ${preset.name}... (reintento en ${backoffSeconds}s)`
    );

    this.retryTimer = window.setTimeout(async () => {
      if (token !== this.requestToken || !this.isPlaying || !this.currentPreset) return;
      this.retryCount += 1;

      const recoveredCors = await this.tryPlayStream(this.currentPreset.streamUrl, true, token);
      if (token !== this.requestToken) return;
      if (recoveredCors) {
        this.isSearchingSignal = false;
        this.markAudibleIfReady();
        this.retryCount = 0;
        this.setMode('live-dsp', 'Conexión Restaurada • DSP Activo');
        return;
      }

      const recoveredDirect = await this.tryPlayStream(this.currentPreset.streamUrl, false, token);
      if (token !== this.requestToken) return;
      if (recoveredDirect) {
        this.isSearchingSignal = false;
        this.markAudibleIfReady();
        this.retryCount = 0;
        this.setMode('live-direct', 'Conexión Restaurada • En Vivo');
        return;
      }

      this.scheduleStreamReconnect(this.currentPreset, token);
    }, backoffSeconds * 1000);
  }

  public stopSynthBackup(): void {
    if (this.synthInterval !== null) {
      window.clearInterval(this.synthInterval);
      this.synthInterval = null;
    }
  }

  public pause(): void {
    this.requestToken += 1;
    this.isPlaying = false;
    this.isAudible = false;
    this.isSearchingSignal = false;
    this.isBuffering = false;
    this.bandEnergy.fill(0);
    this.bandTargets.fill(0);
    this.clearTimers();
    this.stopSynthBackup();
    if (this.audioEl) {
      try {
        this.audioEl.pause();
      } catch {
        // ignore
      }
    }
    // Keep silent keep-alive bridge active so Tesla Chromium never drops MediaSession ownership while paused
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    this.ensureKeepAliveBridge();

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
      await this.resumeAudioContextAndPlay(preset);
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
   * Returns 48 logarithmically-mapped frequency bars (0..255) at 60fps.
   * - Distributes real FFT bins from left (sub-bass & kicks, 40–150 Hz) to right (vocals & cymbals, 2–12 kHz)
   *   with a logarithmic gain curve so both bass and highs react dynamically to the song rhythm.
   * - If `isActuallyAudible()` is false, returns all zeros immediately.
   * - ONLY if an external stream blocks CORS (`sum === 0` while `isActuallyAudible() === true`),
   *   uses a per-band transient energy modulator driven by bass/mid rhythmic impulses (never a fixed sine wave).
   */
  public getSpectrumData(barCount = 48): Uint8Array {
    const out = new Uint8Array(barCount);

    if (!this.isActuallyAudible()) {
      this.stopSynthBackup();
      this.bandEnergy.fill(0);
      return out;
    }

    const volScale = this.isMuted ? 0 : Math.max(0.15, this.volume);
    if (volScale === 0) {
      return out;
    }

    if (this.analyser) {
      if (this.frequencyData.length !== this.analyser.frequencyBinCount) {
        this.frequencyData = new Uint8Array(this.analyser.frequencyBinCount);
      }
      this.analyser.getByteFrequencyData(this.frequencyData);

      let sum = 0;
      for (let i = 0; i < this.frequencyData.length; i++) {
        sum += this.frequencyData[i];
      }

      if (sum > 0) {
        // Real FFT logarithmic frequency mapping across 48 bars (40Hz -> 12kHz)
        // With fftSize = 256 (128 bins) at 44.1kHz, each bin is ~172 Hz (bin 1 ~172Hz, bin 70 ~12kHz)
        const maxUsefulBin = Math.min(this.frequencyData.length - 1, 76);

        for (let i = 0; i < barCount; i++) {
          const norm = i / Math.max(1, barCount - 1);
          // Logarithmic bin index distribution from low bass (left) to highs (right)
          const logPos = Math.pow(norm, 1.65);
          const exactBin = 1 + logPos * (maxUsefulBin - 1);
          const binLow = Math.floor(exactBin);
          const binHigh = Math.min(maxUsefulBin, binLow + 1);
          const frac = exactBin - binLow;

          const rawVal =
            this.frequencyData[binLow] * (1 - frac) + this.frequencyData[binHigh] * frac;

          // Logarithmic tilt compensation so mid/high frequencies (vocals/hi-hats) have lively presence alongside kicks
          const tiltBoost = 0.92 + Math.log10(1 + norm * 9) * 0.52;
          const boosted = Math.min(255, Math.round(rawVal * tiltBoost));
          out[i] = boosted;
        }
        return out;
      }
    }

    // ONLY reached when an external station omits CORS headers (`sum === 0` while `isActuallyAudible() === true`):
    // Per-band transient energy modulator driven by kick/snare/hi-hat impulses (no fixed dual-mountain sine wave).
    const now = performance.now();
    const bpm = this.currentPreset?.synthProfile.tempo || 118;
    const sixteenthMs = (60000 / bpm) / 4;

    const lowEq = Math.pow(10, this.eqSettings.low / 28);
    const midEq = Math.pow(10, this.eqSettings.mid / 28);
    const highEq = Math.pow(10, this.eqSettings.high / 28);

    if (now - this.lastTransientTime >= sixteenthMs) {
      this.lastTransientTime = now;
      this.beatStep = (this.beatStep + 1) % 16;

      const isKick =
        this.beatStep % 4 === 0 || (this.beatStep === 14 && Math.random() > 0.45);
      const isSnareOrVocal =
        this.beatStep % 4 === 2 || (this.beatStep % 2 === 1 && Math.random() > 0.4);
      const isHiHat = this.beatStep % 2 === 0 || Math.random() > 0.35;

      for (let i = 0; i < barCount; i++) {
        const norm = i / Math.max(1, barCount - 1);
        let impulse = 0;

        if (norm < 0.22) {
          // Sub-bass & kick drum region (40–150 Hz)
          const bassShape = 1 - norm / 0.22;
          if (isKick) {
            impulse = (155 + Math.random() * 85) * (0.65 + 0.35 * bassShape);
          } else {
            impulse = (45 + Math.random() * 55) * bassShape;
          }
          impulse *= lowEq;
        } else if (norm < 0.68) {
          // Bass guitar, guitars, keys & vocals (150 Hz – 2.5 kHz)
          const midCenter = 1 - Math.abs(norm - 0.44) / 0.28;
          const clusterJitter = 0.55 + Math.random() * 0.85;
          if (isSnareOrVocal) {
            impulse = (110 + Math.random() * 95) * Math.max(0.35, midCenter) * clusterJitter;
          } else {
            impulse = (40 + Math.random() * 65) * Math.max(0.3, midCenter) * clusterJitter;
          }
          impulse *= midEq;
        } else {
          // Presence, vocals & cymbals (2.5 – 12 kHz)
          const highRoll = 1 - (norm - 0.68) / 0.42;
          if (isHiHat) {
            impulse = (65 + Math.random() * 95) * Math.max(0.25, highRoll);
          } else {
            impulse = (18 + Math.random() * 42) * Math.max(0.2, highRoll);
          }
          impulse *= highEq;
        }

        this.bandTargets[i] = Math.min(248, impulse * volScale);
      }
    }

    // Fast attack, natural exponential decay per frequency band
    for (let i = 0; i < barCount; i++) {
      const current = this.bandEnergy[i] || 0;
      const target = this.bandTargets[i] || 0;
      const norm = i / Math.max(1, barCount - 1);
      // Higher frequencies decay slightly faster than deep bass
      const decayRate = 0.82 - norm * 0.08;

      if (target > current) {
        this.bandEnergy[i] = current + (target - current) * 0.48;
      } else {
        this.bandEnergy[i] = current * decayRate;
      }
      this.bandTargets[i] *= 0.78;

      out[i] = Math.max(4, Math.min(252, Math.round(this.bandEnergy[i])));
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
    this.isAudible = false;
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
    if (this.keepAliveOsc) {
      try {
        this.keepAliveOsc.stop();
        this.keepAliveOsc.disconnect();
      } catch {
        // ignore
      }
      this.keepAliveOsc = null;
    }
    if (this.keepAliveGain) {
      try {
        this.keepAliveGain.disconnect();
      } catch {
        // ignore
      }
      this.keepAliveGain = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
