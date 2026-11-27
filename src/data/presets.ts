import { EQPresetName, EQSettings, PresetStation, RadioBrowserStation } from '../types/radio';

export const EDITOR_THEME_COLORS: { name: string; hex: string }[] = [
  { name: 'Ámbar Solar', hex: '#f59e0b' },
  { name: 'Carmesí Real', hex: '#e11d48' },
  { name: 'Naranja Válvula', hex: '#ea580c' },
  { name: 'Violeta Synth', hex: '#8b5cf6' },
  { name: 'Azul Estudio', hex: '#3b82f6' },
  { name: 'Cian Digital', hex: '#06b6d4' },
  { name: 'Esmeralda Dub', hex: '#10b981' },
];

export const QUICK_SEARCH_CHIPS: string[] = [
  'Julio Iglesias',
  'Frank Sinatra',
  'Queen',
  'U2',
  'AC/DC',
  'Pink Floyd',
  'Beatles',
];

export const EQ_PRESETS: Record<Exclude<EQPresetName, 'Custom'>, Omit<EQSettings, 'presetName'>> = {
  Flat: { low: 0, mid: 0, high: 0 },
  'Bass Boost': { low: 7, mid: -1, high: 2 },
  'Car Audio': { low: 5, mid: -2, high: 4 },
  Vocal: { low: -2, mid: 6, high: 2 },
};

/**
 * 20 Factory Presets matching Section 5 of the MonoStream specification.
 * Includes high-uptime curated streams, live Radio Browser search queries for automatic
 * artist-stream resolution, and tailored musical scales/tempos for the Web Audio backup synthesizer.
 */
export const INITIAL_20_PRESETS: PresetStation[] = [
  {
    id: 1,
    numberLabel: '01',
    name: 'Queen',
    subtitle: 'Queen Radio Official • Reino Unido',
    initials: 'QU',
    color: '#f59e0b',
    streamUrl: 'https://stream.radioparadise.com/rock-128',
    searchQuery: 'Queen',
    synthProfile: {
      tempo: 118,
      rootFreq: 220.0, // A3
      scale: [0, 4, 7, 11, 12, 16, 19],
      waveform: 'sawtooth',
    },
  },
  {
    id: 2,
    numberLabel: '02',
    name: 'Julio Iglesias',
    subtitle: 'Julio Eterno FM • España',
    initials: 'JI',
    color: '#e11d48',
    streamUrl: 'https://ice2.somafm.com/lush-128-mp3',
    searchQuery: 'Julio Iglesias',
    synthProfile: {
      tempo: 84,
      rootFreq: 196.0, // G3
      scale: [0, 3, 7, 10, 12, 15],
      waveform: 'sine',
    },
  },
  {
    id: 3,
    numberLabel: '03',
    name: 'Frank Sinatra',
    subtitle: 'Sinatra 101 Lounge • EE. UU.',
    initials: 'FS',
    color: '#d97706',
    streamUrl: 'https://ice2.somafm.com/illinois-128-mp3',
    searchQuery: 'Sinatra',
    synthProfile: {
      tempo: 96,
      rootFreq: 174.61, // F3
      scale: [0, 4, 7, 9, 11, 14],
      waveform: 'triangle',
    },
  },
  {
    id: 4,
    numberLabel: '04',
    name: 'U2',
    subtitle: 'Joshua Tree Radio • Irlanda',
    initials: 'U2',
    color: '#ea580c',
    streamUrl: 'https://stream.radioparadise.com/mp3-128',
    searchQuery: 'U2',
    synthProfile: {
      tempo: 126,
      rootFreq: 293.66, // D4
      scale: [0, 2, 7, 9, 12, 14],
      waveform: 'triangle',
    },
  },
  {
    id: 5,
    numberLabel: '05',
    name: 'AC/DC',
    subtitle: 'High Voltage Rock • Australia',
    initials: 'AC',
    color: '#dc2626',
    streamUrl: 'https://ice2.somafm.com/metal-128-mp3',
    searchQuery: 'AC/DC',
    synthProfile: {
      tempo: 132,
      rootFreq: 164.81, // E3
      scale: [0, 3, 5, 7, 10, 12],
      waveform: 'sawtooth',
    },
  },
  {
    id: 6,
    numberLabel: '06',
    name: 'Pink Floyd',
    subtitle: 'Floydian Slip Stream • Reino Unido',
    initials: 'PF',
    color: '#ec4899',
    streamUrl: 'https://ice2.somafm.com/spacestation-128-mp3',
    searchQuery: 'Pink Floyd',
    synthProfile: {
      tempo: 72,
      rootFreq: 146.83, // D3 Dorian
      scale: [0, 2, 3, 7, 9, 10, 12],
      waveform: 'sine',
    },
  },
  {
    id: 7,
    numberLabel: '07',
    name: 'Depeche Mode',
    subtitle: 'Mode 101 Synth • Reino Unido',
    initials: 'DM',
    color: '#8b5cf6',
    streamUrl: 'https://ice2.somafm.com/Underground80s-128-mp3',
    searchQuery: 'Depeche Mode',
    synthProfile: {
      tempo: 122,
      rootFreq: 130.81, // C3 Minor
      scale: [0, 3, 7, 8, 10, 12, 15],
      waveform: 'sawtooth',
    },
  },
  {
    id: 8,
    numberLabel: '08',
    name: 'The Beatles',
    subtitle: 'Fab Four 24/7 • Liverpool',
    initials: 'TB',
    color: '#3b82f6',
    streamUrl: 'https://ice2.somafm.com/seventies-128-mp3',
    searchQuery: 'Beatles',
    synthProfile: {
      tempo: 112,
      rootFreq: 261.63, // C4 Major
      scale: [0, 4, 7, 9, 12, 16],
      waveform: 'triangle',
    },
  },
  {
    id: 9,
    numberLabel: '09',
    name: 'Michael Jackson',
    subtitle: 'King of Pop 24/7 • EE. UU.',
    initials: 'MJ',
    color: '#a855f7',
    streamUrl: 'https://ice2.somafm.com/poptron-128-mp3',
    searchQuery: 'Michael Jackson',
    synthProfile: {
      tempo: 117,
      rootFreq: 185.0, // F#3 Minor
      scale: [0, 3, 5, 7, 10, 12, 15],
      waveform: 'sawtooth',
    },
  },
  {
    id: 10,
    numberLabel: '10',
    name: 'Metallica',
    subtitle: 'Master of Riff FM • San Francisco',
    initials: 'MT',
    color: '#94a3b8',
    streamUrl: 'https://ice2.somafm.com/metal-128-mp3',
    searchQuery: 'Metallica',
    synthProfile: {
      tempo: 144,
      rootFreq: 164.81, // E3 Phrygian
      scale: [0, 1, 5, 6, 7, 8, 12],
      waveform: 'sawtooth',
    },
  },
  {
    id: 11,
    numberLabel: '11',
    name: 'Elvis Presley',
    subtitle: 'Graceland Gold • Memphis',
    initials: 'EP',
    color: '#14b8a6',
    streamUrl: 'https://ice2.somafm.com/seventies-128-mp3',
    searchQuery: 'Elvis Presley',
    synthProfile: {
      tempo: 108,
      rootFreq: 220.0, // A3 Blues
      scale: [0, 4, 7, 9, 10, 12],
      waveform: 'triangle',
    },
  },
  {
    id: 12,
    numberLabel: '12',
    name: 'Madonna',
    subtitle: 'Material Club Radio • EE. UU.',
    initials: 'MD',
    color: '#f43f5e',
    streamUrl: 'https://ice2.somafm.com/poptron-128-mp3',
    searchQuery: 'Madonna',
    synthProfile: {
      tempo: 120,
      rootFreq: 246.94, // B3
      scale: [0, 3, 7, 10, 12, 15],
      waveform: 'sawtooth',
    },
  },
  {
    id: 13,
    numberLabel: '13',
    name: 'Elton John',
    subtitle: 'Rocket Man Classics • Reino Unido',
    initials: 'EJ',
    color: '#fb923c',
    streamUrl: 'https://ice2.somafm.com/seventies-128-mp3',
    searchQuery: 'Elton John',
    synthProfile: {
      tempo: 98,
      rootFreq: 233.08, // Bb3
      scale: [0, 4, 7, 9, 12, 14],
      waveform: 'triangle',
    },
  },
  {
    id: 14,
    numberLabel: '14',
    name: 'Joaquín Sabina',
    subtitle: '19 Días y 500 Noches FM • Madrid',
    initials: 'JS',
    color: '#6366f1',
    streamUrl: 'https://stream.radioparadise.com/mellow-128',
    searchQuery: 'Joaquin Sabina',
    synthProfile: {
      tempo: 102,
      rootFreq: 196.0, // G3
      scale: [0, 2, 4, 7, 9, 12],
      waveform: 'triangle',
    },
  },
  {
    id: 15,
    numberLabel: '15',
    name: 'Daft Punk',
    subtitle: 'Daft Punk Forever • París',
    initials: 'DP',
    color: '#06b6d4',
    streamUrl: 'https://ice2.somafm.com/defcon-128-mp3',
    searchQuery: 'Daft Punk',
    synthProfile: {
      tempo: 123,
      rootFreq: 185.0, // F#3 Funk
      scale: [0, 3, 5, 7, 10, 12, 15],
      waveform: 'sawtooth',
    },
  },
  {
    id: 16,
    numberLabel: '16',
    name: 'Coldplay',
    subtitle: 'Parachutes FM • Londres',
    initials: 'CP',
    color: '#38bdf8',
    streamUrl: 'https://ice2.somafm.com/indiepop-128-mp3',
    searchQuery: 'Coldplay',
    synthProfile: {
      tempo: 92,
      rootFreq: 207.65, // Ab3
      scale: [0, 4, 7, 11, 12, 16],
      waveform: 'sine',
    },
  },
  {
    id: 17,
    numberLabel: '17',
    name: 'Hans Zimmer',
    subtitle: 'Zimmer Score Radio • Berlín',
    initials: 'HZ',
    color: '#eab308',
    streamUrl: 'https://ice2.somafm.com/dronezone-128-mp3',
    searchQuery: 'Hans Zimmer',
    synthProfile: {
      tempo: 68,
      rootFreq: 146.83, // D3 Cinematic
      scale: [0, 2, 3, 7, 8, 12],
      waveform: 'sine',
    },
  },
  {
    id: 18,
    numberLabel: '18',
    name: 'Bob Marley',
    subtitle: 'Tuff Gong Reggae • Kingston',
    initials: 'BM',
    color: '#10b981',
    streamUrl: 'https://ice2.somafm.com/suburbsofgoa-128-mp3',
    searchQuery: 'Bob Marley',
    synthProfile: {
      tempo: 78,
      rootFreq: 220.0, // A3 Reggae
      scale: [0, 3, 5, 7, 10, 12],
      waveform: 'triangle',
    },
  },
  {
    id: 19,
    numberLabel: '19',
    name: 'Dire Straits',
    subtitle: 'Sultans of Guitar FM • Reino Unido',
    initials: 'DS',
    color: '#f97316',
    streamUrl: 'https://stream.radioparadise.com/rock-128',
    searchQuery: 'Dire Straits',
    synthProfile: {
      tempo: 136,
      rootFreq: 146.83, // D3 Minor Guitar
      scale: [0, 2, 3, 5, 7, 9, 10, 12],
      waveform: 'triangle',
    },
  },
  {
    id: 20,
    numberLabel: '20',
    name: 'Héroes del Silencio',
    subtitle: 'Avalancha Rock FM • Zaragoza',
    initials: 'HS',
    color: '#ef4444',
    streamUrl: 'https://stream.radioparadise.com/rock-128',
    searchQuery: 'Rock Espanol',
    synthProfile: {
      tempo: 128,
      rootFreq: 164.81, // E3 Minor
      scale: [0, 2, 3, 7, 8, 10, 12],
      waveform: 'sawtooth',
    },
  },
];

/**
 * Curated offline/fallback station catalog for instant results if Radio Browser API is unreachable
 */
export const FALLBACK_RADIO_DIRECTORY: RadioBrowserStation[] = [
  {
    stationuuid: 'rb-queen-1',
    name: 'Exclusively Queen Radio',
    url: 'https://stream.radioparadise.com/rock-128',
    url_resolved: 'https://stream.radioparadise.com/rock-128',
    homepage: 'https://radioparadise.com',
    favicon: '',
    tags: 'queen,classic rock,british rock',
    country: 'Reino Unido',
    countrycode: 'GB',
    state: 'London',
    language: 'english',
    votes: 4820,
    codec: 'MP3',
    bitrate: 128,
  },
  {
    stationuuid: 'rb-julio-1',
    name: 'Julio Iglesias & Baladas Eternas FM',
    url: 'https://ice2.somafm.com/lush-128-mp3',
    url_resolved: 'https://ice2.somafm.com/lush-128-mp3',
    homepage: 'https://somafm.com',
    favicon: '',
    tags: 'julio iglesias,latin pop,romantic,baladas',
    country: 'España',
    countrycode: 'ES',
    state: 'Madrid',
    language: 'spanish',
    votes: 3910,
    codec: 'MP3',
    bitrate: 128,
  },
  {
    stationuuid: 'rb-sinatra-1',
    name: 'Exclusively Frank Sinatra Lounge',
    url: 'https://ice2.somafm.com/illinois-128-mp3',
    url_resolved: 'https://ice2.somafm.com/illinois-128-mp3',
    homepage: 'https://somafm.com',
    favicon: '',
    tags: 'frank sinatra,jazz,swing,crooner,lounge',
    country: 'EE. UU.',
    countrycode: 'US',
    state: 'New York',
    language: 'english',
    votes: 5120,
    codec: 'MP3',
    bitrate: 128,
  },
  {
    stationuuid: 'rb-u2-1',
    name: 'U2 Joshua Tree 24/7 Stream',
    url: 'https://stream.radioparadise.com/mp3-128',
    url_resolved: 'https://stream.radioparadise.com/mp3-128',
    homepage: 'https://radioparadise.com',
    favicon: '',
    tags: 'u2,rock,alternative,ireland',
    country: 'Irlanda',
    countrycode: 'IE',
    state: 'Dublin',
    language: 'english',
    votes: 3490,
    codec: 'MP3',
    bitrate: 128,
  },
  {
    stationuuid: 'rb-acdc-1',
    name: 'AC/DC High Voltage Rock FM',
    url: 'https://ice2.somafm.com/metal-128-mp3',
    url_resolved: 'https://ice2.somafm.com/metal-128-mp3',
    homepage: 'https://somafm.com',
    favicon: '',
    tags: 'ac/dc,hard rock,heavy rock,australia',
    country: 'Australia',
    countrycode: 'AU',
    state: 'Sydney',
    language: 'english',
    votes: 4290,
    codec: 'MP3',
    bitrate: 128,
  },
  {
    stationuuid: 'rb-pinkfloyd-1',
    name: 'Pink Floyd Dark Side Radio',
    url: 'https://ice2.somafm.com/spacestation-128-mp3',
    url_resolved: 'https://ice2.somafm.com/spacestation-128-mp3',
    homepage: 'https://somafm.com',
    favicon: '',
    tags: 'pink floyd,progressive rock,psychedelic,ambient',
    country: 'Reino Unido',
    countrycode: 'GB',
    state: 'London',
    language: 'english',
    votes: 5340,
    codec: 'MP3',
    bitrate: 128,
  },
  {
    stationuuid: 'rb-beatles-1',
    name: 'The Beatles Fab Four Radio Liverpool',
    url: 'https://ice2.somafm.com/seventies-128-mp3',
    url_resolved: 'https://ice2.somafm.com/seventies-128-mp3',
    homepage: 'https://somafm.com',
    favicon: '',
    tags: 'beatles,the beatles,60s,classic pop,liverpool',
    country: 'Reino Unido',
    countrycode: 'GB',
    state: 'Liverpool',
    language: 'english',
    votes: 6150,
    codec: 'MP3',
    bitrate: 128,
  },
  {
    stationuuid: 'rb-depeche-1',
    name: 'Depeche Mode 101 Synthwave FM',
    url: 'https://ice2.somafm.com/Underground80s-128-mp3',
    url_resolved: 'https://ice2.somafm.com/Underground80s-128-mp3',
    homepage: 'https://somafm.com',
    favicon: '',
    tags: 'depeche mode,80s,synthpop,new wave',
    country: 'Reino Unido',
    countrycode: 'GB',
    state: 'Basildon',
    language: 'english',
    votes: 3880,
    codec: 'MP3',
    bitrate: 128,
  },
];

export function generateInitials(name: string): string {
  const cleaned = name
    .replace(/[^\p{L}\p{N}\s/]/gu, '')
    .trim();
  if (!cleaned) return 'FM';
  if (cleaned.toUpperCase() === 'U2') return 'U2';
  if (cleaned.toUpperCase().includes('AC/DC')) return 'AC';

  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  if (parts[0].toLowerCase() === 'the' && parts.length >= 2) {
    return ('T' + parts[1][0]).toUpperCase();
  }
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function detectColorByTags(tags: string): string {
  const t = tags.toLowerCase();
  if (t.includes('metal') || t.includes('hard rock')) return '#dc2626';
  if (t.includes('rock') || t.includes('classic')) return '#f59e0b';
  if (t.includes('synth') || t.includes('80s') || t.includes('electronic')) return '#8b5cf6';
  if (t.includes('pop') || t.includes('latin') || t.includes('romantic')) return '#e11d48';
  if (t.includes('jazz') || t.includes('lounge') || t.includes('swing')) return '#ea580c';
  if (t.includes('reggae') || t.includes('dub') || t.includes('chill')) return '#10b981';
  if (t.includes('ambient') || t.includes('house') || t.includes('dance')) return '#06b6d4';
  return '#3b82f6';
}
