export interface SynthProfile {
  tempo: number; // BPM
  rootFreq: number; // Base root frequency in Hz
  scale: number[]; // Semitone intervals relative to root
  waveform: OscillatorType;
}

export interface PresetStation {
  id: number; // 1 to 20
  numberLabel: string; // "01" to "20"
  name: string; // e.g., "Queen"
  subtitle: string; // e.g., "Queen Radio Official • Reino Unido"
  initials: string; // e.g., "QU"
  color: string; // Hex accent color e.g., "#f59e0b"
  streamUrl: string; // Direct stream URL
  searchQuery: string; // Used for automatic Radio Browser discovery/fallback
  synthProfile: SynthProfile;
}

export type EQPresetName = 'Flat' | 'Bass Boost' | 'Car Audio' | 'Vocal' | 'Custom';

export interface EQSettings {
  low: number; // 100Hz (-12 to +12 dB)
  mid: number; // 1kHz (-12 to +12 dB)
  high: number; // 8kHz (-12 to +12 dB)
  presetName: EQPresetName;
}

export type StreamConnectionMode =
  | 'idle'
  | 'connecting'
  | 'live-dsp' // Full Web Audio API DSP graph with CORS
  | 'live-direct' // Direct HTML5 Audio fallback when external server omits CORS headers
  | 'synth-backup'; // Polyphonic Web Audio synthesizer fallback when network/stream is down

export interface RadioBrowserStation {
  stationuuid: string;
  name: string;
  url: string;
  url_resolved: string;
  homepage: string;
  favicon: string;
  tags: string;
  country: string;
  countrycode: string;
  state: string;
  language: string;
  votes: number;
  codec: string;
  bitrate: number;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  type: 'info' | 'success' | 'warning';
}
