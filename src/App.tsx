import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Home,
  Moon,
  Pause,
  Pencil,
  Play,
  Radio,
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
import { SpectrumVisualizer } from './components/SpectrumVisualizer';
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

    // Keep metadata intact on Tesla display and mark session as 'paused' (never 'none')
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
      pauseStationLive();
    } else {
      playStationLive(currentStationRef.current);
    }
  }, [isPlaying, pauseStationLive, playStationLive]);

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

  // 1. Register permanent MediaSession action handlers ONCE on mount using currentStationRef
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    const handleTeslaWheelPlay = () => {
      const station = currentStationRef.current;
      if (!station) return;
      playStationLive(station);
    };

    const handleTeslaWheelPause = () => {
      pauseStationLive();
    };

    const actions: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ['play', handleTeslaWheelPlay],
      ['pause', handleTeslaWheelPause],
      ['stop', handleTeslaWheelPause],
      ['previoustrack', () => handlePrevPreset()],
      ['nexttrack', () => handleNextPreset()],
    ];

    for (const [action, handler] of actions) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Ignore unsupported mediaSession action in specific browser
      }
    }
  }, [playStationLive, pauseStationLive, handlePrevPreset, handleNextPreset]);

  // 2. Keep MediaSession metadata and playbackState synced without ever clearing metadata on pause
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
        album: 'MonoStream • Artistas & Grupos',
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

  // Multimedia Keyboard Shortcuts with 300ms Debounce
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
        handleTogglePlay();
      } else if (e.key === 'MediaTrackNext' || e.code === 'ArrowRight') {
        e.preventDefault();
        lastKeyTimeRef.current = now;
        handleNextPreset();
      } else if (e.key === 'MediaTrackPrevious' || e.code === 'ArrowLeft') {
        e.preventDefault();
        lastKeyTimeRef.current = now;
        handlePrevPreset();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handleNextPreset, handlePrevPreset]);

  // Save edited preset button
  const handleSavePreset = (updated: PresetStation) => {
    setPresets((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setEditingPreset(null);
    showToast(
      `Botón #${updated.numberLabel} actualizado`,
      `${updated.name} • ${updated.subtitle}`,
      'success'
    );

    if (updated.id === activeId && isPlaying) {
      playStationLive(updated);
    }
  };

  // Restore original 20 factory presets without blocking confirm() dialog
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

  // Export 20 Presets to portable JSON file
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

  // Import 20 Presets from JSON file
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
          ZONA A: BLOQUE SUPERIOR COMPLETAMENTE FIJO (shrink-0)
          1. Cabecera Superior de 64px (sin botón/modo Drive)
          2. Reproductor Principal Fijo con Espectro de Onda Bicolor (#3B82F6 / #EF4444)
          3. Cajón Desplegable del Ecualizador 3B (oculto por defecto)
      ========================================================================== */}
      <header className="relative z-20 shrink-0 bg-[#FFFFFF] dark:bg-[#1C1E22] border-b border-[#E2E8F0] dark:border-[#2A2D34] shadow-sm transition-colors duration-200">
        {/* 1. Cabecera Superior Unificada */}
        <div className="max-w-7xl mx-auto h-[58px] sm:h-[64px] px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3 border-b border-[#E2E8F0] dark:border-[#2A2D34] overflow-hidden">
          {/* Izquierda: Logo redondeado + título MonoStream (subtítulo Canales 24/7 de un solo artista) */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 shrink-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-slate-950 border border-emerald-500/40 shadow-[0_0_15px_rgba(16,185,129,0.35)] flex items-center justify-center shrink-0 overflow-hidden relative">
              <svg viewBox="0 0 40 40" className="w-full h-full text-emerald-400" fill="none" xmlns="http://www.w3.org/2000/svg">
                {/* Background silhouettes / soundwaves / dots */}
                <circle cx="20" cy="20" r="18" fill="#064e3b" fillOpacity="0.35"/>
                <path d="M10 30 C13 25 15 28 20 25 C25 28 27 25 30 30" stroke="#10b981" strokeWidth="1" strokeOpacity="0.5" fill="none"/>
                <circle cx="14" cy="11" r="1" fill="#34d399" fillOpacity="0.6"/>
                <circle cx="26" cy="11" r="1" fill="#34d399" fillOpacity="0.6"/>
                {/* Headband */}
                <path d="M11 18 C11 9 29 9 29 18" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round"/>
                {/* Earcups */}
                <rect x="7.5" y="15" width="5" height="11" rx="2.5" fill="#10b981"/>
                <rect x="27.5" y="15" width="5" height="11" rx="2.5" fill="#10b981"/>
                {/* Vintage Mic */}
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

          {/* Centro: Botón [Inicio / Hub] (https://www.audio-car.es) + estado (EN VIVO / STANDBY) */}
          <div className="flex items-center gap-2 shrink-0">
            <a
              href="https://www.audio-car.es"
              target="_top"
              rel="noopener noreferrer"
              className="h-[36px] sm:h-[38px] px-3 sm:px-3.5 rounded-[10px] bg-[#FFFFFF] dark:bg-[#16181C] border border-[#E2E8F0] dark:border-[#2A2D34] text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#93C5FD] dark:hover:border-[#4DA8FF] text-xs font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Home className="w-3.5 h-3.5 text-[#3B82F6] dark:text-[#4DA8FF] shrink-0" />
              <span>Inicio</span>
              <span className="hidden sm:inline">/ Hub</span>
            </a>

            <div
              className={`hidden sm:flex h-[38px] px-3 rounded-[10px] border text-xs font-mono font-bold items-center gap-2 whitespace-nowrap shrink-0 ${
                isPlaying
                  ? 'bg-[#EFF6FF] dark:bg-[#3B82F6]/15 border-[#93C5FD] dark:border-[#3B82F6]/50 text-[#3B82F6] dark:text-[#4DA8FF]'
                  : 'bg-[#F4F6F9] dark:bg-[#16181C] border-[#E2E8F0] dark:border-[#2A2D34] text-[#475569] dark:text-[#94A3B8]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isPlaying ? 'bg-[#EF4444]' : 'bg-[#94A3B8]'
                }`}
              />
              <span>{isPlaying ? 'EN VIVO' : 'STANDBY'}</span>
            </div>
          </div>

          {/* Derecha: Botón [Ecualizador 3B] + Botón [Modo Día] / [Modo Noche] */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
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

        {/* 2. Reproductor Principal Fijo */}
        <div className="max-w-7xl mx-auto px-3 py-2.5 sm:px-6 sm:py-3.5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-4 items-center">
            {/* Izquierda: Avatar Dinámico (#01-#20) + Jerarquía Tipográfica Clara */}
            <div className="lg:col-span-4 flex items-center gap-3.5 min-w-0">
              <PresetAvatarSvg
                initials={activePreset.initials}
                color={activePreset.color}
                numberLabel={activePreset.numberLabel}
                size="lg"
                isActive
                isPlaying={isPlaying}
              />

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-[#475569] dark:text-[#94A3B8]">
                  <span className="font-mono font-bold text-[#3B82F6] dark:text-[#4DA8FF]">
                    CANAL #{activePreset.numberLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{statusDetail}</span>
                </div>

                <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] truncate mt-0.5">
                  {activePreset.name}
                </h1>

                <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8] truncate">
                  {activePreset.subtitle}
                </p>
              </div>
            </div>

            {/* Centro: Visualizador de Espectro Bicolor (#3B82F6 / #EF4444) a 60fps */}
            <div className="lg:col-span-4 bg-[#F4F6F9] dark:bg-[#16181C] border border-[#E2E8F0] dark:border-[#2A2D34] rounded-xl px-3.5 py-2 flex flex-col justify-center">
              <div className="flex items-center justify-between text-[11px] text-[#475569] dark:text-[#94A3B8] mb-1">
                <span className="font-mono">
                  {connectionMode === 'synth-backup'
                    ? `SYNTH ENGINE • ${activePreset.synthProfile.tempo} BPM`
                    : connectionMode === 'live-dsp'
                      ? 'AUDIOCAR DSP • 60FPS'
                      : isPlaying
                        ? 'STREAM DIRECTO • 60FPS'
                        : 'ESPECTRO EN REPOSO'}
                </span>
                <span className="font-mono font-semibold text-[#3B82F6] dark:text-[#4DA8FF]">
                  EQ: {eqSettings.presetName}
                </span>
              </div>
              <SpectrumVisualizer
                engine={engineRef.current}
                accentColor={activePreset.color}
                isPlaying={isPlaying}
                isDark={isDark}
                className="w-full h-9 sm:h-11"
                barCount={32}
              />
            </div>

            {/* Derecha: Controles Táctiles Principales (>= 48px) + Control de Volumen Maestro */}
            <div className="lg:col-span-4 flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-2.5 sm:gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrevPreset}
                  className="min-w-[46px] min-h-[46px] sm:min-w-[48px] sm:min-h-[48px] rounded-[10px] bg-[#FFFFFF] dark:bg-[#16181C] hover:bg-[#EFF6FF] dark:hover:bg-[#22252B] border border-[#E2E8F0] dark:border-[#2A2D34] text-[#0F172A] dark:text-[#F8FAFC] flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                  aria-label="Emisora Anterior"
                  title="Anterior (Flecha Izquierda)"
                >
                  <SkipBack className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="min-h-[46px] sm:min-h-[48px] px-5 rounded-[10px] font-bold text-sm bg-[#3B82F6] hover:bg-[#2563EB] text-white flex items-center justify-center gap-2 shadow-md active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  aria-label={isPlaying ? 'Pausar emisora' : 'Sintonizar emisora'}
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-5 h-5 fill-white" />
                      <span>Pausar</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-5 h-5 fill-white" />
                      <span>Sintonizar</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleNextPreset}
                  className="min-w-[46px] min-h-[46px] sm:min-w-[48px] sm:min-h-[48px] rounded-[10px] bg-[#FFFFFF] dark:bg-[#16181C] hover:bg-[#EFF6FF] dark:hover:bg-[#22252B] border border-[#E2E8F0] dark:border-[#2A2D34] text-[#0F172A] dark:text-[#F8FAFC] flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                  aria-label="Siguiente Emisora"
                  title="Siguiente (Flecha Derecha)"
                >
                  <SkipForward className="w-5 h-5" />
                </button>
              </div>

              {/* Control de Volumen Maestro */}
              <div className="flex items-center gap-2 bg-[#F4F6F9] dark:bg-[#16181C] border border-[#E2E8F0] dark:border-[#2A2D34] rounded-[10px] px-2.5 py-1.5 min-h-[46px] sm:min-h-[48px] flex-1 sm:flex-initial sm:w-44">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="w-8 h-8 rounded-lg hover:bg-[#E2E8F0]/60 dark:hover:bg-[#2A2D34] flex items-center justify-center text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] shrink-0 cursor-pointer"
                  aria-label={isMuted ? 'Activar audio' : 'Silenciar audio'}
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

                <span className="font-mono text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] w-9 text-right shrink-0">
                  {isMuted ? '0%' : `${volume}%`}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Cajón Desplegable del Ecualizador */}
        <EqualizerDrawer
          isOpen={isEqOpen}
          eqSettings={eqSettings}
          accentColor="#3B82F6"
          onChangeEQ={handleChangeEQ}
          onClose={() => setIsEqOpen(false)}
        />
      </header>

      {/* ==========================================================================
          ZONA B: ÁREA INFERIOR CON SCROLL INDEPENDIENTE (flex-1 min-h-0 overflow-y-auto)
          Contiene exclusivamente la parrilla fija de 20 botones (#01 a #20):
          - Móvil: 2 columnas
          - Tablet: 4 columnas
          - Escritorio / Pantalla Coche: 5 columnas (4 filas x 5 columnas = 20 botones)
      ========================================================================== */}
      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto custom-scrollbar px-3 py-3 sm:px-6 sm:py-5">
        <div className="max-w-7xl mx-auto flex flex-col gap-3.5">
          {/* Cabecera de la Rejilla: Título + Exportar/Importar JSON + Restaurar 20 originales */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-[#475569] dark:text-[#94A3B8]">
              <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                20 Canales Dedicados • Sin Publicidad
              </span>
              <span aria-hidden="true" className="hidden sm:inline">
                ·
              </span>
              <span className="hidden sm:inline">
                Pulsa un artista para sintonizar o ✎ para asignar otra emisora
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
                className="px-3 h-[34px] rounded-[10px] bg-[#FFFFFF] dark:bg-[#16181C] hover:border-[#93C5FD] dark:hover:border-[#4DA8FF] border border-[#E2E8F0] dark:border-[#2A2D34] text-xs font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Descargar copia de seguridad JSON de tus 20 botones"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar JSON</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 h-[34px] rounded-[10px] bg-[#FFFFFF] dark:bg-[#16181C] hover:border-[#93C5FD] dark:hover:border-[#4DA8FF] border border-[#E2E8F0] dark:border-[#2A2D34] text-xs font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Cargar copia de seguridad JSON de 20 botones"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importar JSON</span>
              </button>

              <button
                type="button"
                onClick={handleRestoreDefaults}
                className={`px-3 h-[34px] rounded-[10px] border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  confirmRestorePending
                    ? 'bg-[#EF4444] text-white font-bold border-[#EF4444]'
                    : 'bg-[#FFFFFF] dark:bg-[#16181C] hover:border-[#93C5FD] dark:hover:border-[#4DA8FF] border-[#E2E8F0] dark:border-[#2A2D34] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {confirmRestorePending
                    ? 'Confirmar restauración (20)'
                    : 'Restaurar 20 originales'}
                </span>
              </button>
            </div>
          </div>

          {/* Parrilla Fija de 20 Botones (#01 a #20): 2 cols Móvil, 4 Tablet, 5 Escritorio */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-3.5 pb-6">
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
                  className={`group relative rounded-2xl p-3.5 sm:p-4 transition-all duration-150 flex flex-col justify-between min-h-[118px] sm:min-h-[126px] cursor-pointer border ${
                    isSelected
                      ? 'bg-[#EFF6FF] dark:bg-[#1C1E22] border-[#93C5FD] dark:border-[#4DA8FF] shadow-md'
                      : 'bg-[#FFFFFF] dark:bg-[#16181C] hover:bg-[#EFF6FF]/50 dark:hover:bg-[#1C1E22] border-[#E2E8F0] dark:border-[#2A2D34] hover:border-[#93C5FD] dark:hover:border-[#4DA8FF]/60'
                  }`}
                  aria-label={`Botón ${preset.numberLabel}: ${preset.name}. ${preset.subtitle}`}
                >
                  {/* Top Row of Card: Dynamic SVG Avatar + Edit Pencil Button (✎) */}
                  <div className="flex items-start justify-between gap-2">
                    <PresetAvatarSvg
                      initials={preset.initials}
                      color={preset.color}
                      numberLabel={preset.numberLabel}
                      size="md"
                      isActive={isSelected}
                      isPlaying={isPresetPlaying}
                    />

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingPreset(preset);
                      }}
                      className="min-w-[36px] min-h-[36px] -mt-1 -mr-1 rounded-[10px] bg-[#F4F6F9] dark:bg-[#1C1E22] hover:bg-[#EFF6FF] dark:hover:bg-[#2A2D34] border border-[#E2E8F0] dark:border-[#2A2D34] text-[#475569] dark:text-[#94A3B8] hover:text-[#3B82F6] dark:hover:text-[#4DA8FF] flex items-center justify-center transition-colors cursor-pointer"
                      title={`Editar botón #${preset.numberLabel} (${preset.name})`}
                      aria-label={`Editar botón #${preset.numberLabel} ${preset.name}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Bottom Row of Card: Nombre del botón en grande + Emisora en pequeñito debajo */}
                  <div className="mt-3 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <h3 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                        {preset.name}
                      </h3>
                      {isPresetPlaying && (
                        <span className="font-mono text-[10px] font-bold uppercase shrink-0 text-[#3B82F6] dark:text-[#4DA8FF]">
                          ON AIR
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#475569] dark:text-[#94A3B8] truncate mt-0.5">
                      {preset.subtitle}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {/* Modal Editor por Botón con Buscador Global Radio Browser (+35.000 Emisoras) */}
      <PresetEditorModal
        preset={editingPreset}
        onClose={() => setEditingPreset(null)}
        onSave={handleSavePreset}
      />

      {/* Notificaciones Toast Flotantes No Intrusivas */}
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
