import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Home,
  Moon,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sliders,
  Sun,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { EqualizerDrawer } from './components/EqualizerDrawer';
import {
  PresetAvatarSvg,
  createMediaSessionArtworkDataUrl,
} from './components/PresetAvatarSvg';
import { PresetEditorModal } from './components/PresetEditorModal';
import { VerticalHiFiSpectrum } from './components/VerticalHiFiSpectrum';
import { INITIAL_20_PRESETS } from './data/presets';
import { MonoStreamAudioEngine } from './services/audioEngine';
import {
  EQSettings,
  PresetStation,
  StreamConnectionMode,
  ToastMessage,
} from './types/radio';

const STORAGE_KEYS = {
  PRESETS: 'monostream_presets_v2',
  ACTIVE_ID: 'monostream_active_id_v1',
  VOLUME: 'monostream_volume_v1',
  EQ: 'monostream_eq_v1',
  THEME: 'audiocar_theme_v1',
};

export default function App() {
  // Unified AudioCar Day/Night Theme State (defaults to Night Mode #121316)
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEYS.THEME);
      return saved ? saved === 'dark' : true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(STORAGE_KEYS.THEME, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  // 1. State initialization with localStorage persistence
  const [presets, setPresets] = useState<PresetStation[]>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEYS.PRESETS);
      if (saved) {
        const parsed = JSON.parse(saved) as PresetStation[];
        if (Array.isArray(parsed) && parsed.length === 20) {
          return parsed;
        }
      }
    } catch {
      // Fallback to factory 20 presets
    }
    return INITIAL_20_PRESETS;
  });

  const [activeId, setActiveId] = useState<number>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEYS.ACTIVE_ID);
      const id = saved ? Number(saved) : 1;
      return id >= 1 && id <= 20 ? id : 1;
    } catch {
      return 1;
    }
  });

  const [volume, setVolume] = useState<number>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEYS.VOLUME);
      const v = saved ? Number(saved) : 85;
      return v >= 0 && v <= 100 ? v : 85;
    } catch {
      return 85;
    }
  });

  const [isMuted, setIsMuted] = useState(false);

  const [eqSettings, setEqSettings] = useState<EQSettings>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEYS.EQ);
      if (saved) {
        return JSON.parse(saved) as EQSettings;
      }
    } catch {
      // Default Flat EQ
    }
    return { low: 0, mid: 0, high: 0, presetName: 'Flat' };
  });

  const [isPlaying, setIsPlaying] = useState(false);
  const [connectionMode, setConnectionMode] = useState<StreamConnectionMode>('idle');
  const [statusDetail, setStatusDetail] = useState<string>(
    'Listo para sintonizar • Pulsa Play o elige uno de los 20 canales'
  );

  const [isEqOpen, setIsEqOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState<PresetStation | null>(null);
  const [isAddingPreset, setIsAddingPreset] = useState(false);
  const [confirmRestorePending, setConfirmRestorePending] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const engineRef = useRef<MonoStreamAudioEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastKeyTimeRef = useRef<number>(0);
  const playRequestIdRef = useRef<number>(0);

  const activePreset =
    presets.find((p) => p.id === activeId) || presets[0] || INITIAL_20_PRESETS[0];

  // Mutable refs so Tesla Model 3 MediaSession handlers registered once on mount never read stale closures
  const currentStationRef = useRef<PresetStation>(activePreset);
  const presetsRef = useRef<PresetStation[]>(presets);

  useEffect(() => {
    currentStationRef.current = activePreset;
  }, [activePreset]);

  useEffect(() => {
    presetsRef.current = presets;
  }, [presets]);

  // Non-blocking floating toast notification helper
  const showToast = useCallback(
    (title: string, description?: string, type: 'info' | 'success' | 'warning' = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, description, type }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  // Atomic live stream tuning & pause helpers shared between UI and Tesla steering wheel
  const playStationLive = useCallback((station: PresetStation) => {
    playRequestIdRef.current += 1;
    currentStationRef.current = station;
    setActiveId(station.id);

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'playing';
      } catch {
        // ignore
      }
    }

    engineRef.current?.playPreset(station);
  }, []);

  const pauseStationLive = useCallback(() => {
    playRequestIdRef.current += 1;
    engineRef.current?.pause();

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'paused';
      } catch {
        // ignore
      }
    }
  }, []);

  // Initialize Web Audio DSP Engine once
  useEffect(() => {
    const engine = new MonoStreamAudioEngine({
      onModeChange: (mode, detail) => {
        setConnectionMode(mode);
        setStatusDetail(detail);
      },
      onPlayStateChange: (playing) => {
        setIsPlaying(playing);
        if ('mediaSession' in navigator) {
          try {
            navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
          } catch {
            // ignore
          }
        }
      },
      onFallbackResolved: (presetId, resolvedUrl) => {
        setPresets((prev) =>
          prev.map((p) => (p.id === presetId ? { ...p, streamUrl: resolvedUrl } : p))
        );
      },
    });

    engine.setVolume(volume);
    engine.setEqualizer(eqSettings);
    engineRef.current = engine;

    return () => {
      engine.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist changes to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.PRESETS, JSON.stringify(presets));
    } catch {
      // ignore storage quota errors
    }
  }, [presets]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.ACTIVE_ID, String(activeId));
    } catch {
      // ignore
    }
  }, [activeId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.VOLUME, String(volume));
    } catch {
      // ignore
    }
  }, [volume]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.EQ, JSON.stringify(eqSettings));
    } catch {
      // ignore
    }
  }, [eqSettings]);

  // Playback Control Handlers
  const handlePlay = useCallback(() => {
    const station = currentStationRef.current;
    if (!station) return;
    playRequestIdRef.current += 1;
    setActiveId(station.id);
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'playing';
      } catch {
        // ignore
      }
    }
    engineRef.current?.resumeAudioContextAndPlay(station);
  }, []);

  const handlePause = useCallback(() => {
    pauseStationLive();
  }, [pauseStationLive]);

  const handleSelectPreset = useCallback(
    (preset: PresetStation) => {
      if (activeId === preset.id && isPlaying) {
        pauseStationLive();
      } else {
        playStationLive(preset);
      }
    },
    [activeId, isPlaying, pauseStationLive, playStationLive]
  );

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      handlePause();
    } else {
      handlePlay();
    }
  }, [isPlaying, handlePause, handlePlay]);

  const handlePrevPreset = useCallback(() => {
    const list = presetsRef.current;
    const currentId = currentStationRef.current.id;
    const currentIndex = list.findIndex((p) => p.id === currentId);
    const prevIndex = (currentIndex - 1 + list.length) % list.length;
    const prevPreset = list[prevIndex];
    if (prevPreset) {
      playStationLive(prevPreset);
    }
  }, [playStationLive]);

  const handleNextPreset = useCallback(() => {
    const list = presetsRef.current;
    const currentId = currentStationRef.current.id;
    const currentIndex = list.findIndex((p) => p.id === currentId);
    const nextIndex = (currentIndex + 1) % list.length;
    const nextPreset = list[nextIndex];
    if (nextPreset) {
      playStationLive(nextPreset);
    }
  }, [playStationLive]);

  const handleChangeVolume = useCallback((nextVal: number) => {
    setVolume(nextVal);
    if (nextVal > 0) setIsMuted(false);
    engineRef.current?.setMuted(false);
    engineRef.current?.setVolume(nextVal);
  }, []);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleChangeEQ = useCallback((nextEq: EQSettings) => {
    setEqSettings(nextEq);
    engineRef.current?.setEqualizer(nextEq);
  }, []);

  // 1. Synchronized actionsRef on every render so Tesla Model 3 steering wheel handlers never hit stale closures
  const actionsRef = useRef({
    play: handlePlay,
    pause: handlePause,
    togglePlay: handleTogglePlay,
    next: handleNextPreset,
    prev: handlePrevPreset,
  });

  actionsRef.current = {
    play: handlePlay,
    pause: handlePause,
    togglePlay: handleTogglePlay,
    next: handleNextPreset,
    prev: handlePrevPreset,
  };

  // 2. Register permanent MediaSession action handlers connected through actionsRef
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    const registerHandlers = () => {
      const actions: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
        ['play', () => actionsRef.current.play()],
        ['pause', () => actionsRef.current.pause()],
        ['stop', () => actionsRef.current.pause()], // Map stop to pause, never close session
        ['previoustrack', () => actionsRef.current.prev()],
        ['nexttrack', () => actionsRef.current.next()],
      ];

      for (const [action, handler] of actions) {
        try {
          navigator.mediaSession.setActionHandler(action, handler);
        } catch {
          // Ignore unsupported mediaSession action
        }
      }
    };

    registerHandlers();
  }, [activePreset, isPlaying]);

  // 3. Keep MediaSession metadata intact and playbackState strictly 'playing' or 'paused' (never 'none')
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    try {
      const artworkUrl = createMediaSessionArtworkDataUrl(
        activePreset.initials,
        activePreset.color,
        activePreset.numberLabel,
        activePreset.name
      );

      navigator.mediaSession.metadata = new MediaMetadata({
        title: `${activePreset.name} (#${activePreset.numberLabel})`,
        artist: activePreset.subtitle,
        album: 'MonoStream • Canales 24/7 de un solo artista',
        artwork: [
          {
            src: artworkUrl,
            sizes: '512x512',
            type: 'image/svg+xml',
          },
        ],
      });

      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    } catch {
      // Ignore unsupported mediaSession metadata
    }
  }, [activePreset, isPlaying]);

  // 4. Global Multimedia Keyboard & AVRCP Fallback Listener (MediaPlayPause, MediaPlay, MediaPause, MediaTrackNext, MediaTrackPrevious)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const now = Date.now();
      if (now - lastKeyTimeRef.current < 300) return;

      if (e.code === 'Space' || e.key === 'MediaPlayPause') {
        e.preventDefault();
        lastKeyTimeRef.current = now;
        actionsRef.current.togglePlay();
      } else if (e.key === 'MediaPlay') {
        e.preventDefault();
        lastKeyTimeRef.current = now;
        actionsRef.current.play();
      } else if (e.key === 'MediaPause' || e.key === 'MediaStop') {
        e.preventDefault();
        lastKeyTimeRef.current = now;
        actionsRef.current.pause();
      } else if (e.key === 'MediaTrackNext' || e.code === 'ArrowRight') {
        e.preventDefault();
        lastKeyTimeRef.current = now;
        actionsRef.current.next();
      } else if (e.key === 'MediaTrackPrevious' || e.code === 'ArrowLeft') {
        e.preventDefault();
        lastKeyTimeRef.current = now;
        actionsRef.current.prev();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleOpenAddModal = () => {
    const nextId = presets.length > 0 ? Math.max(...presets.map((p) => p.id)) + 1 : 1;
    const newPreset: PresetStation = {
      id: nextId,
      numberLabel: String(nextId).padStart(2, '0'),
      name: 'Nuevo Artista',
      subtitle: 'Emisora Personalizada • Directo',
      initials: 'NA',
      color: '#3B82F6',
      streamUrl: 'https://stream.pcradio.ru/Queen-hi',
      searchQuery: 'Queen',
      synthProfile: {
        tempo: 120,
        rootFreq: 220,
        scale: [0, 4, 7, 11, 12],
        waveform: 'sawtooth',
      },
    };
    setEditingPreset(newPreset);
    setIsAddingPreset(true);
  };

  const handleSavePreset = (updated: PresetStation, isNew: boolean) => {
    if (isNew) {
      const nextList = [...presets, updated];
      const indexed = nextList.map((p, idx) => ({
        ...p,
        numberLabel: String(idx + 1).padStart(2, '0'),
      }));
      setPresets(indexed);
      setActiveId(updated.id);
      showToast('Canal añadido', `${updated.name} añadido al catálogo. Total: ${indexed.length} canales.`, 'success');
      playStationLive(updated);
    } else {
      setPresets((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      showToast(
        `Botón #${updated.numberLabel} actualizado`,
        `${updated.name} • ${updated.subtitle}`,
        'success'
      );
      if (updated.id === activeId && isPlaying) {
        playStationLive(updated);
      }
    }
    setEditingPreset(null);
    setIsAddingPreset(false);
  };

  const handleDeletePreset = (id: number) => {
    if (presets.length <= 1) {
      showToast('No se puede eliminar', 'Debe mantenerse al menos un canal en el catálogo.', 'warning');
      return;
    }
    const filtered = presets.filter((p) => p.id !== id);
    const indexed = filtered.map((p, idx) => ({
      ...p,
      numberLabel: String(idx + 1).padStart(2, '0'),
    }));
    setPresets(indexed);
    setEditingPreset(null);
    setIsAddingPreset(false);
    showToast('Canal eliminado', 'El canal ha sido eliminado y se han reindexado los botones.', 'info');
    if (activeId === id) {
      playStationLive(indexed[0]);
    }
  };

  const handleRestoreDefaults = () => {
    if (!confirmRestorePending) {
      setConfirmRestorePending(true);
      showToast(
        'Pulsa de nuevo para confirmar',
        'Se restaurarán los 20 artistas originales de fábrica.',
        'warning'
      );
      window.setTimeout(() => setConfirmRestorePending(false), 4500);
      return;
    }

    setPresets(INITIAL_20_PRESETS);
    setConfirmRestorePending(false);
    showToast(
      'Catálogo original restaurado',
      'Los 20 presets de fábrica han sido restablecidos.',
      'success'
    );
    if (isPlaying) {
      const factoryActive =
        INITIAL_20_PRESETS.find((p) => p.id === activeId) || INITIAL_20_PRESETS[0];
      playStationLive(factoryActive);
    }
  };

  const handleExportJson = () => {
    try {
      const payload = {
        app: 'MonoStream Radio',
        version: 1,
        exportedAt: new Date().toISOString(),
        activeId,
        eqSettings,
        presets,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `monostream-20-presets.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(
        'Copia JSON exportada',
        'Tus 20 emisoras personalizadas se han descargado.',
        'success'
      );
    } catch {
      showToast('Error al exportar', 'No se pudo generar el archivo JSON.', 'warning');
    }
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const importedPresets: PresetStation[] = Array.isArray(parsed)
          ? parsed
          : parsed.presets;

        if (Array.isArray(importedPresets) && importedPresets.length === 20) {
          setPresets(importedPresets);
          showToast(
            '20 Presets importados',
            'Tu configuración personalizada se ha cargado con éxito.',
            'success'
          );
        } else {
          showToast(
            'Archivo JSON no válido',
            'El archivo debe contener exactamente 20 botones de MonoStream.',
            'warning'
          );
        }
      } catch {
        showToast(
          'Error al leer JSON',
          'Verifica que el archivo tenga un formato JSON válido.',
          'warning'
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#F4F6F9] dark:bg-[#121316] text-[#0F172A] dark:text-[#F8FAFC] flex flex-col select-none transition-colors duration-200">
      {/* ==========================================================================
          CABECERA SUPERIOR UNIFICADA (AudioCar Radio / MonoStream style)
          - Izq: Logo + MonoStream + subtítulo
          - Centro: Botón [Inicio]
          - Der: Botón [Ecualizador 3B] + Botón [Modo Día/Noche]
      ========================================================================== */}
      <header className="relative z-20 shrink-0 bg-[#FFFFFF] dark:bg-[#1C1E22] border-b border-[#E2E8F0] dark:border-[#2A2D34] shadow-sm transition-colors duration-200">
        <div className="max-w-7xl mx-auto h-[58px] sm:h-[64px] px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
          {/* Izquierda: Logo + Título */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 shrink-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-slate-950 border border-emerald-500/40 shadow-[0_0_15px_rgba(16,185,129,0.35)] flex items-center justify-center shrink-0 overflow-hidden relative">
              <svg viewBox="0 0 40 40" className="w-full h-full text-emerald-400" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="20" cy="20" r="18" fill="#064e3b" fillOpacity="0.35"/>
                <path d="M10 30 C13 25 15 28 20 25 C25 28 27 25 30 30" stroke="#10b981" strokeWidth="1" strokeOpacity="0.5" fill="none"/>
                <circle cx="14" cy="11" r="1" fill="#34d399" fillOpacity="0.6"/>
                <circle cx="26" cy="11" r="1" fill="#34d399" fillOpacity="0.6"/>
                <path d="M11 18 C11 9 29 9 29 18" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round"/>
                <rect x="7.5" y="15" width="5" height="11" rx="2.5" fill="#10b981"/>
                <rect x="27.5" y="15" width="5" height="11" rx="2.5" fill="#10b981"/>
                <rect x="17" y="12" width="6" height="11" rx="3" fill="#34d399" stroke="#065f46" strokeWidth="1"/>
                <line x1="17" y1="15" x2="23" y2="15" stroke="#065f46" strokeWidth="0.8"/>
                <line x1="17" y1="18" x2="23" y2="18" stroke="#065f46" strokeWidth="0.8"/>
                <line x1="17" y1="21" x2="23" y2="21" stroke="#065f46" strokeWidth="0.8"/>
                <path d="M16 23 C16 25 24 25 24 23" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round"/>
                <line x1="20" y1="25" x2="20" y2="29" stroke="#10b981" strokeWidth="1.5"/>
                <circle cx="20" cy="30" r="2" fill="#34d399"/>
              </svg>
            </div>
            <div className="flex flex-col justify-center leading-tight">
              <span className="text-sm sm:text-lg font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] whitespace-nowrap">
                MonoStream
              </span>
              <span className="hidden xs:inline text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] whitespace-nowrap">
                Canales 24/7 de un solo artista
              </span>
            </div>
          </div>

          {/* Derecha: Botón [Inicio] + Botón [Ecualizador 3B] + Botón [Modo Día/Noche] */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <a
              href="https://www.audio-car.es"
              target="_top"
              rel="noopener noreferrer"
              className="h-[36px] sm:h-[38px] px-3 sm:px-3.5 rounded-[10px] bg-[#FFFFFF] dark:bg-[#16181C] border border-[#E2E8F0] dark:border-[#2A2D34] text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#93C5FD] dark:hover:border-[#4DA8FF] text-xs font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Home className="w-3.5 h-3.5 text-[#3B82F6] dark:text-[#4DA8FF] shrink-0" />
              <span>Inicio</span>
            </a>

            <button
              type="button"
              onClick={() => setIsEqOpen((prev) => !prev)}
              className={`h-[36px] sm:h-[38px] px-3 sm:px-3.5 rounded-[10px] text-xs font-semibold border flex items-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isEqOpen
                  ? 'bg-[#EFF6FF] dark:bg-[#3B82F6] text-[#3B82F6] dark:text-white border-[#93C5FD] dark:border-[#3B82F6]'
                  : 'bg-[#FFFFFF] dark:bg-[#16181C] text-[#0F172A] dark:text-[#F8FAFC] border-[#E2E8F0] dark:border-[#2A2D34] hover:border-[#93C5FD] dark:hover:border-[#4DA8FF]'
              }`}
              aria-expanded={isEqOpen}
            >
              <Sliders className="w-3.5 h-3.5 text-[#3B82F6] dark:text-current shrink-0" />
              <span className="hidden sm:inline">Ecualizador 3B</span>
              <span className="sm:hidden">EQ</span>
            </button>

            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              className="h-[36px] sm:h-[38px] px-2.5 sm:px-3.5 rounded-[10px] text-xs font-semibold bg-[#FFFFFF] dark:bg-[#16181C] text-[#0F172A] dark:text-[#F8FAFC] border border-[#E2E8F0] dark:border-[#2A2D34] hover:border-[#93C5FD] dark:hover:border-[#4DA8FF] flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={isDark ? 'Cambiar a Modo Día' : 'Cambiar a Modo Noche'}
            >
              {isDark ? (
                <>
                  <Sun className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Modo Día</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#3B82F6]" />
                  <span className="hidden sm:inline">Modo Noche</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Cajón Desplegable del Ecualizador */}
        <EqualizerDrawer
          isOpen={isEqOpen}
          eqSettings={eqSettings}
          accentColor="#3B82F6"
          onChangeEQ={handleChangeEQ}
          onClose={() => setIsEqOpen(false)}
        />
      </header>

      {/* ==========================================================================
          ZONA PRINCIPAL 50/50 SPLIT SCREEN
          - Izquierda: Explorador / Parrilla de los 20 Canales de Artistas
          - Derecha: Reproductor Dedicado con Espectro Hi-Fi Vertical + Controles
      ========================================================================== */}
      <main className="relative z-10 flex-1 min-h-0 overflow-hidden px-2.5 py-2.5 sm:px-6 sm:py-5">
        <div className="max-w-7xl mx-auto h-full flex flex-col md:grid md:grid-cols-12 gap-2.5 md:gap-4 items-stretch">
          
          {/* PANEL DE CANALES: Debajo en móvil (order-2 flex-1), Izquierda en Tablet/Tesla (md:order-1 md:col-span-6) */}
          <div className="order-2 md:order-1 flex-1 min-h-0 md:col-span-6 md:h-full flex flex-col bg-[#FFFFFF] dark:bg-[#16181C] border border-[#E2E8F0] dark:border-[#2A2D34] rounded-2xl p-3 sm:p-5 shadow-sm overflow-hidden">
            
            {/* Cabecera de la lista con botones de control en la misma línea */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 md:pb-3 border-b border-[#E2E8F0] dark:border-[#2A2D34] shrink-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={handleOpenAddModal}
                  className="px-3 h-[30px] md:h-[32px] rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-bold flex items-center gap-1 shadow-sm transition-all cursor-pointer"
                  title="Añadir un nuevo canal"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>CANAL</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportJson}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={handleExportJson}
                  className="px-2.5 h-[30px] md:h-[32px] rounded-lg bg-[#F4F6F9] dark:bg-[#1C1E22] hover:border-[#93C5FD] dark:hover:border-[#4DA8FF] border border-[#E2E8F0] dark:border-[#2A2D34] text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] flex items-center gap-1 transition-colors cursor-pointer"
                  title="Exportar JSON"
                >
                  <Download className="w-3 h-3" />
                  <span className="hidden sm:inline">Exportar</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 h-[30px] md:h-[32px] rounded-lg bg-[#F4F6F9] dark:bg-[#1C1E22] hover:border-[#93C5FD] dark:hover:border-[#4DA8FF] border border-[#E2E8F0] dark:border-[#2A2D34] text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] flex items-center gap-1 transition-colors cursor-pointer"
                  title="Importar JSON"
                >
                  <Upload className="w-3 h-3" />
                  <span className="hidden sm:inline">Importar</span>
                </button>

                <button
                  type="button"
                  onClick={handleRestoreDefaults}
                  className={`px-2.5 h-[30px] md:h-[32px] rounded-lg border text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                    confirmRestorePending
                      ? 'bg-[#EF4444] text-white font-bold border-[#EF4444]'
                      : 'bg-[#F4F6F9] dark:bg-[#1C1E22] hover:border-[#93C5FD] dark:hover:border-[#4DA8FF] border-[#E2E8F0] dark:border-[#2A2D34] text-[#475569] dark:text-[#94A3B8]'
                  }`}
                  title="Restaurar 20 originales"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span className="hidden sm:inline">
                    {confirmRestorePending ? 'Confirmar' : 'Restaurar'}
                  </span>
                </button>
              </div>
            </div>

            {/* Lista scrollable de presets */}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pt-2.5 md:pt-3 pr-1 flex flex-col gap-2">
              {presets.map((preset) => {
                const isSelected = preset.id === activePreset.id;
                const isPresetPlaying = isSelected && isPlaying;

                return (
                  <div
                    key={preset.id}
                    onClick={() => handleSelectPreset(preset)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectPreset(preset);
                      }
                    }}
                    className={`group relative rounded-xl p-2.5 md:p-3 transition-all duration-150 flex items-center justify-between gap-3 cursor-pointer border ${
                      isSelected
                        ? 'bg-[#EFF6FF] dark:bg-[#1C1E22] border-[#93C5FD] dark:border-[#4DA8FF] shadow-sm'
                        : 'bg-[#F4F6F9]/50 dark:bg-[#121316] hover:bg-[#EFF6FF]/40 dark:hover:bg-[#1C1E22] border-[#E2E8F0] dark:border-[#2A2D34] hover:border-[#93C5FD] dark:hover:border-[#4DA8FF]/60'
                    }`}
                    aria-label={`Canal ${preset.numberLabel}: ${preset.name}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <PresetAvatarSvg
                        initials={preset.initials}
                        color={preset.color}
                        numberLabel={preset.numberLabel}
                        size="md"
                        isActive={isSelected}
                        isPlaying={isPresetPlaying}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-bold text-[#3B82F6] dark:text-[#4DA8FF]">
                            #{preset.numberLabel}
                          </span>
                          <h3 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                            {preset.name}
                          </h3>
                        </div>
                        <p className="text-xs text-[#475569] dark:text-[#94A3B8] truncate mt-0.5">
                          {preset.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isPresetPlaying && (
                        <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#3B82F6] text-white">
                          VIVO
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingPreset(preset);
                        }}
                        className="w-8 h-8 md:w-9 md:h-9 rounded-lg bg-[#FFFFFF] dark:bg-[#16181C] hover:bg-[#EFF6FF] dark:hover:bg-[#2A2D34] border border-[#E2E8F0] dark:border-[#2A2D34] text-[#475569] dark:text-[#94A3B8] hover:text-[#3B82F6] dark:hover:text-[#4DA8FF] flex items-center justify-center transition-colors cursor-pointer"
                        title={`Editar canal #${preset.numberLabel}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* PANEL DEL REPRODUCTOR: Arriba compacto en móvil (order-1 shrink-0), Derecha en Tablet/Tesla (md:order-2 md:col-span-6) */}
          <div className="order-1 md:order-2 shrink-0 md:col-span-6 md:h-full md:min-h-0 flex flex-col bg-[#FFFFFF] dark:bg-[#16181C] border border-[#E2E8F0] dark:border-[#2A2D34] rounded-2xl p-3 md:p-4 sm:p-6 shadow-sm overflow-hidden justify-between gap-2 md:gap-4">
            
            {/* 1. Cabecera del Reproductor con Carátula (48x48px en móvil, xl en md+) y Metadatos */}
            <div className="flex items-center gap-3 md:gap-4 shrink-0">
              <div className="md:hidden shrink-0">
                <PresetAvatarSvg
                  initials={activePreset.initials}
                  color={activePreset.color}
                  numberLabel={activePreset.numberLabel}
                  size="md"
                  isActive
                  isPlaying={isPlaying}
                />
              </div>
              <div className="hidden md:block shrink-0">
                <PresetAvatarSvg
                  initials={activePreset.initials}
                  color={activePreset.color}
                  numberLabel={activePreset.numberLabel}
                  size="xl"
                  isActive
                  isPlaying={isPlaying}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 md:gap-2 text-[11px] md:text-xs text-[#475569] dark:text-[#94A3B8] mb-0.5 md:mb-1">
                  <span className="font-mono font-bold text-[#3B82F6] dark:text-[#4DA8FF] shrink-0">
                    CANAL #{activePreset.numberLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{statusDetail}</span>
                </div>
                <h2 className="text-base md:text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] truncate leading-tight">
                  {activePreset.name}
                </h2>
                <p className="text-[11px] md:text-sm text-[#475569] dark:text-[#94A3B8] truncate mt-0.5 md:mt-1">
                  {activePreset.subtitle}
                </p>
              </div>
            </div>

            {/* 2. Recuadro Compacto del Analizador de Espectro Vertical (h-16 en móvil, h-20 en md, lg:h-28 en panorámico) */}
            <div className="shrink-0 flex flex-col gap-1 md:gap-1.5">
              <div className="flex items-center justify-between text-[11px] md:text-xs text-[#475569] dark:text-[#94A3B8] px-1">
                <span className="font-medium">
                  Espectro de Onda en Tiempo Real
                </span>
                <span className="font-mono font-bold text-[#3B82F6] dark:text-[#4DA8FF]">
                  EQ: {eqSettings.low >= 0 ? `+${eqSettings.low}` : eqSettings.low} /{' '}
                  {eqSettings.mid >= 0 ? `+${eqSettings.mid}` : eqSettings.mid} /{' '}
                  {eqSettings.high >= 0 ? `+${eqSettings.high}` : eqSettings.high} dB
                </span>
              </div>

              <div className="h-16 md:h-20 lg:h-28 bg-[#F4F6F9] dark:bg-[#121316] border border-[#E2E8F0] dark:border-[#2A2D34] rounded-xl md:rounded-2xl py-2 px-3 md:py-3 md:px-4 flex items-end overflow-hidden">
                <VerticalHiFiSpectrum
                  engine={engineRef.current}
                  isPlaying={isPlaying}
                  isDark={isDark}
                  className="w-full h-full"
                  barCount={48}
                />
              </div>
            </div>

            {/* 3. Botonera Principal de Transporte [Anterior] [Play/Pausa] [Siguiente] */}
            <div className="flex items-center justify-center gap-2.5 md:gap-3 shrink-0">
              <button
                type="button"
                onClick={handlePrevPreset}
                className="w-10 h-10 md:w-12 md:h-12 rounded-xl bg-[#F4F6F9] dark:bg-[#121316] hover:bg-[#EFF6FF] dark:hover:bg-[#2A2D34] border border-[#E2E8F0] dark:border-[#2A2D34] text-[#0F172A] dark:text-[#F8FAFC] flex items-center justify-center active:scale-95 transition-all cursor-pointer shadow-sm"
                aria-label="Canal Anterior"
              >
                <SkipBack className="w-4 h-4 md:w-5 md:h-5" />
              </button>

              <button
                type="button"
                onClick={handleTogglePlay}
                className="h-10 md:h-14 px-5 md:px-8 rounded-xl md:rounded-2xl font-bold text-sm md:text-base bg-[#3B82F6] hover:bg-[#2563EB] text-white flex items-center justify-center gap-2 md:gap-3 shadow-lg active:scale-95 transition-all cursor-pointer"
                aria-label={isPlaying ? 'Pausar' : 'Sintonizar'}
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-4 h-4 md:w-6 md:h-6 fill-white" />
                    <span>Pausar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 md:w-6 md:h-6 fill-white" />
                    <span>Sintonizar</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleNextPreset}
                className="w-10 h-10 md:w-12 md:h-12 rounded-xl bg-[#F4F6F9] dark:bg-[#121316] hover:bg-[#EFF6FF] dark:hover:bg-[#2A2D34] border border-[#E2E8F0] dark:border-[#2A2D34] text-[#0F172A] dark:text-[#F8FAFC] flex items-center justify-center active:scale-95 transition-all cursor-pointer shadow-sm"
                aria-label="Canal Siguiente"
              >
                <SkipForward className="w-4 h-4 md:w-5 md:h-5" />
              </button>
            </div>

            {/* 4. Control de Volumen Maestro */}
            <div className="flex items-center gap-2.5 md:gap-3 bg-[#F4F6F9] dark:bg-[#121316] border border-[#E2E8F0] dark:border-[#2A2D34] rounded-xl px-3 py-1.5 md:px-4 md:py-3 shrink-0">
              <button
                type="button"
                onClick={handleToggleMute}
                className="w-7 h-7 md:w-8 md:h-8 rounded-lg hover:bg-[#E2E8F0]/60 dark:hover:bg-[#2A2D34] flex items-center justify-center text-[#475569] dark:text-[#94A3B8] cursor-pointer"
                aria-label="Silenciar"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-[#EF4444]" />
                ) : (
                  <Volume2 className="w-4 h-4 text-[#3B82F6] dark:text-[#4DA8FF]" />
                )}
              </button>

              <input
                type="range"
                min={0}
                max={100}
                value={isMuted ? 0 : volume}
                onChange={(e) => handleChangeVolume(Number(e.target.value))}
                className="monostream-slider w-full h-5"
                style={{ accentColor: '#3B82F6' }}
                aria-label="Volumen maestro"
              />

              <span className="font-mono text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] w-9 md:w-10 text-right">
                {isMuted ? '0%' : `${volume}%`}
              </span>
            </div>

          </div>

        </div>
      </main>

      {/* Modal Editor por Botón */}
      <PresetEditorModal
        preset={editingPreset}
        isAdd={isAddingPreset}
        onClose={() => {
          setEditingPreset(null);
          setIsAddingPreset(false);
        }}
        onSave={handleSavePreset}
        onDelete={handleDeletePreset}
        onPreviewStart={() => {
          if (isPlaying) pauseStationLive();
        }}
      />

      {/* Notificaciones Toast */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#E2E8F0] dark:border-[#2A2D34] rounded-2xl px-4 py-3 shadow-xl flex flex-col gap-0.5"
            >
              <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {t.title}
              </span>
              {t.description && (
                <span className="text-xs text-[#475569] dark:text-[#94A3B8]">
                  {t.description}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
