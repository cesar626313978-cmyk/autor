import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Car,
  Download,
  Pause,
  Pencil,
  Play,
  Radio,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sliders,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CarModeOverlay } from './components/CarModeOverlay';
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
  PRESETS: 'monostream_presets_v1',
  ACTIVE_ID: 'monostream_active_id_v1',
  VOLUME: 'monostream_volume_v1',
  EQ: 'monostream_eq_v1',
};

export default function App() {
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
  const [isCarModeOpen, setIsCarModeOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState<PresetStation | null>(null);
  const [confirmRestorePending, setConfirmRestorePending] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const engineRef = useRef<MonoStreamAudioEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastKeyTimeRef = useRef<number>(0);

  const activePreset =
    presets.find((p) => p.id === activeId) || presets[0] || INITIAL_20_PRESETS[0];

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

  // Initialize Web Audio DSP Engine once
  useEffect(() => {
    const engine = new MonoStreamAudioEngine({
      onModeChange: (mode, detail) => {
        setConnectionMode(mode);
        setStatusDetail(detail);
      },
      onPlayStateChange: (playing) => {
        setIsPlaying(playing);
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

  //Playback Control Handlers
  const handleSelectPreset = useCallback(
    (preset: PresetStation) => {
      setActiveId(preset.id);
      if (engineRef.current) {
        if (activeId === preset.id && isPlaying) {
          engineRef.current.pause();
        } else {
          engineRef.current.playPreset(preset);
        }
      }
    },
    [activeId, isPlaying]
  );

  const handleTogglePlay = useCallback(() => {
    if (!engineRef.current) return;
    engineRef.current.togglePlay(activePreset);
  }, [activePreset]);

  const handlePrevPreset = useCallback(() => {
    const currentIndex = presets.findIndex((p) => p.id === activeId);
    const prevIndex = (currentIndex - 1 + presets.length) % presets.length;
    const prevPreset = presets[prevIndex];
    setActiveId(prevPreset.id);
    engineRef.current?.playPreset(prevPreset);
  }, [presets, activeId]);

  const handleNextPreset = useCallback(() => {
    const currentIndex = presets.findIndex((p) => p.id === activeId);
    const nextIndex = (currentIndex + 1) % presets.length;
    const nextPreset = presets[nextIndex];
    setActiveId(nextPreset.id);
    engineRef.current?.playPreset(nextPreset);
  }, [presets, activeId]);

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

  // Synchronize with Hardware & Vehicle Media Session API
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
        album: 'MonoStream Radio • 20 Presets',
        artwork: [
          {
            src: artworkUrl,
            sizes: '512x512',
            type: 'image/svg+xml',
          },
        ],
      });

      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

      navigator.mediaSession.setActionHandler('play', () => {
        engineRef.current?.playPreset(activePreset);
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        engineRef.current?.pause();
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        handlePrevPreset();
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        handleNextPreset();
      });
    } catch {
      // Ignore unsupported mediaSession actions
    }
  }, [activePreset, isPlaying, handlePrevPreset, handleNextPreset]);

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

    // If user edited the currently playing preset, tune into the new stream immediately
    if (updated.id === activeId && isPlaying) {
      engineRef.current?.playPreset(updated);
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
      engineRef.current?.playPreset(factoryActive);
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
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#07090e] text-slate-100 flex flex-col select-none">
      {/* Subtle Ambient Dynamic Artist Glow Backdrop */}
      <div
        className="pointer-events-none fixed inset-0 opacity-20 transition-colors duration-700"
        style={{
          background: `radial-gradient(circle at 20% 10%, ${activePreset.color}44 0%, transparent 55%), radial-gradient(circle at 80% 0%, ${activePreset.color}22 0%, transparent 50%)`,
        }}
        aria-hidden="true"
      />

      {/* ==========================================================================
          ZONA A: BLOQUE SUPERIOR COMPLETAMENTE FIJO (shrink-0)
          1. Barra de Marca Compacta
          2. Reproductor Principal Fijo
          3. Cajón Desplegable del Ecualizador (oculto por defecto)
      ========================================================================== */}
      <header className="relative z-20 shrink-0 bg-slate-950/80 backdrop-blur-2xl border-b border-white/10 shadow-xl">
        {/* 1. Barra de Marca Compacta */}
        <div className="max-w-7xl mx-auto px-4 py-2.5 sm:px-6 flex items-center justify-between gap-4 border-b border-white/[0.07]">
          {/* Logotipo e Identidad MonoStream */}
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-950 shadow-md shrink-0 transition-colors"
              style={{ backgroundColor: activePreset.color }}
            >
              <Radio className="w-4 h-4 stroke-[2.5]" />
            </div>
            <div className="flex items-baseline gap-2.5 truncate">
              <span className="text-base sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap">
                MonoStream
              </span>
              <span className="hidden sm:inline-block text-xs text-slate-400 font-medium whitespace-nowrap">
                20 Presets • Sin Anuncios
              </span>
            </div>
          </div>

          {/* Botones de Cabecera: Ecualizador y Modo Coche */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsEqOpen((prev) => !prev)}
              className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold border flex items-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                isEqOpen
                  ? 'text-slate-950 border-transparent shadow-md'
                  : 'bg-slate-900/90 text-slate-200 border-white/10 hover:bg-slate-800 hover:text-white'
              }`}
              style={
                isEqOpen
                  ? {
                      backgroundColor: activePreset.color,
                      borderColor: activePreset.color,
                    }
                  : undefined
              }
              aria-expanded={isEqOpen}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Ecualizador</span>
              {eqSettings.presetName !== 'Flat' && (
                <span className="font-mono text-[10px] opacity-80">
                  · {eqSettings.presetName}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsCarModeOpen(true)}
              className="px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold bg-slate-900/90 hover:bg-slate-800 text-white border border-white/15 flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Car className="w-4 h-4" style={{ color: activePreset.color }} />
              <span>Modo Coche</span>
            </button>
          </div>
        </div>

        {/* 2. Reproductor Principal Fijo */}
        <div className="max-w-7xl mx-auto px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-center">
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
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span
                    className="font-mono font-bold"
                    style={{ color: activePreset.color }}
                  >
                    PRESET #{activePreset.numberLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate text-slate-300">{statusDetail}</span>
                </div>

                {/* Título Principal Grande: Nombre personalizado del botón */}
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white truncate mt-0.5">
                  {activePreset.name}
                </h1>

                {/* Subtítulo Pequeño Debajo: Nombre real de la emisora y género/país */}
                <p className="text-xs sm:text-sm text-slate-400 truncate">
                  {activePreset.subtitle}
                </p>
              </div>
            </div>

            {/* Centro: Visualizador de Espectro Reactivo a 60fps (<canvas>) */}
            <div className="lg:col-span-4 bg-slate-900/65 border border-white/10 rounded-2xl px-3.5 py-2 flex flex-col justify-center">
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                <span className="font-mono">
                  {connectionMode === 'synth-backup'
                    ? `SYNTH ENGINE • ${activePreset.synthProfile.tempo} BPM`
                    : connectionMode === 'live-dsp'
                      ? 'DSP 3-BAND ANALYSER • 60FPS'
                      : isPlaying
                        ? 'LIVE STREAM SPECTRUM • 60FPS'
                        : 'STANDBY • CANAL LISTO'}
                </span>
                <span className="font-mono text-slate-300">
                  {eqSettings.presetName}
                </span>
              </div>
              <SpectrumVisualizer
                engine={engineRef.current}
                accentColor={activePreset.color}
                isPlaying={isPlaying}
                className="w-full h-10 sm:h-11"
                barCount={32}
              />
            </div>

            {/* Derecha: Controles Táctiles Principales (>= 48px-54px) + Control de Volumen Maestro */}
            <div className="lg:col-span-4 flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-3">
              {/* Transport Controls: Anterior, Sintonizar/Pausar, Siguiente */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrevPreset}
                  className="min-w-[48px] min-h-[48px] sm:min-w-[52px] sm:min-h-[52px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-slate-200 hover:text-white flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                  aria-label="Emisora Anterior"
                  title="Anterior (Flecha Izquierda)"
                >
                  <SkipBack className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="min-h-[48px] sm:min-h-[52px] px-5 rounded-xl font-bold text-sm text-slate-950 flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: activePreset.color,
                    boxShadow: isPlaying
                      ? `0 0 24px -2px ${activePreset.color}88`
                      : undefined,
                  }}
                  aria-label={isPlaying ? 'Pausar emisora' : 'Sintonizar emisora'}
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-5 h-5 fill-slate-950" />
                      <span>Pausar</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-5 h-5 fill-slate-950" />
                      <span>Sintonizar</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleNextPreset}
                  className="min-w-[48px] min-h-[48px] sm:min-w-[52px] sm:min-h-[52px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-slate-200 hover:text-white flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                  aria-label="Siguiente Emisora"
                  title="Siguiente (Flecha Derecha)"
                >
                  <SkipForward className="w-5 h-5" />
                </button>
              </div>

              {/* Control de Volumen Maestro: Mute + Deslizador 0% a 100% */}
              <div className="flex items-center gap-2 bg-slate-900/80 border border-white/10 rounded-xl px-2.5 py-1.5 min-h-[48px] flex-1 sm:flex-initial sm:w-44">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="w-8 h-8 rounded-lg hover:bg-slate-800 flex items-center justify-center text-slate-300 hover:text-white shrink-0 cursor-pointer"
                  aria-label={isMuted ? 'Activar audio' : 'Silenciar audio'}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-4 h-4 text-rose-400" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>

                <input
                  type="range"
                  min={0}
                  max={100}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => handleChangeVolume(Number(e.target.value))}
                  className="monostream-slider w-full h-5"
                  style={{ accentColor: activePreset.color }}
                  aria-label="Volumen maestro"
                />

                <span className="font-mono text-xs font-semibold text-slate-300 w-9 text-right shrink-0">
                  {isMuted ? '0%' : `${volume}%`}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Cajón Desplegable del Ecualizador (Integrado en la cabecera fija) */}
        <EqualizerDrawer
          isOpen={isEqOpen}
          eqSettings={eqSettings}
          accentColor={activePreset.color}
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
      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto custom-scrollbar px-4 py-4 sm:px-6 sm:py-5">
        <div className="max-w-7xl mx-auto flex flex-col gap-3.5">
          {/* Cabecera de la Rejilla: Título + Exportar/Importar JSON + Restaurar 20 originales */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="font-semibold text-slate-200">
                Consola de 20 Canales Programables
              </span>
              <span aria-hidden="true">·</span>
              <span>Pulsa cualquier tarjeta para sintonizar o ✎ para cambiar de emisora</span>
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
                className="px-3 py-1.5 min-h-[36px] rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-white/10 text-xs font-medium text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Descargar copia de seguridad JSON de tus 20 botones"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar JSON</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 min-h-[36px] rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-white/10 text-xs font-medium text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Cargar copia de seguridad JSON de 20 botones"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importar JSON</span>
              </button>

              <button
                type="button"
                onClick={handleRestoreDefaults}
                className={`px-3 py-1.5 min-h-[36px] rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  confirmRestorePending
                    ? 'bg-amber-500 text-slate-950 font-bold border-amber-400'
                    : 'bg-slate-900/80 hover:bg-slate-800 border-white/10 text-slate-300 hover:text-white'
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
                  className={`group relative rounded-2xl p-3.5 sm:p-4 transition-all duration-150 flex flex-col justify-between min-h-[118px] sm:min-h-[126px] cursor-pointer border backdrop-blur-xl ${
                    isSelected
                      ? 'bg-slate-900/95 text-white shadow-xl'
                      : 'bg-slate-900/55 hover:bg-slate-900/85 text-slate-100 border-white/10 hover:border-white/20'
                  }`}
                  style={
                    isSelected
                      ? {
                          borderColor: preset.color,
                          boxShadow: `0 8px 30px -6px ${preset.color}40`,
                        }
                      : undefined
                  }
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

                    {/* Botón de Lápiz (✎) en la esquina superior derecha sin iniciar reproducción */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingPreset(preset);
                      }}
                      className="min-w-[38px] min-h-[38px] -mt-1 -mr-1 rounded-xl bg-slate-950/60 hover:bg-slate-800 border border-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                      title={`Editar botón #${preset.numberLabel} (${preset.name})`}
                      aria-label={`Editar botón #${preset.numberLabel} ${preset.name}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Bottom Row of Card: Nombre del botón en grande + Emisora en pequeñito debajo */}
                  <div className="mt-3 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <h3 className="text-sm sm:text-base font-bold text-white truncate">
                        {preset.name}
                      </h3>
                      {isPresetPlaying && (
                        <span
                          className="font-mono text-[10px] font-bold uppercase shrink-0"
                          style={{ color: preset.color }}
                        >
                          ON AIR
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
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

      {/* Modo Coche a Pantalla Completa de Alto Contraste (Botones >= 92px) */}
      <CarModeOverlay
        isOpen={isCarModeOpen}
        presets={presets}
        activePreset={activePreset}
        isPlaying={isPlaying}
        connectionMode={connectionMode}
        statusDetail={statusDetail}
        volume={volume}
        isMuted={isMuted}
        engine={engineRef.current}
        onSelectPreset={handleSelectPreset}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrevPreset}
        onNext={handleNextPreset}
        onToggleMute={handleToggleMute}
        onChangeVolume={handleChangeVolume}
        onClose={() => setIsCarModeOpen(false)}
      />

      {/* Notificaciones Toast Flotantes No Intrusivas (Sin alert/confirm/prompt) */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto bg-slate-900/95 backdrop-blur-xl border border-white/15 rounded-2xl px-4 py-3 shadow-2xl flex flex-col gap-0.5"
            >
              <span className="text-xs font-bold text-white">{t.title}</span>
              {t.description && (
                <span className="text-xs text-slate-300">{t.description}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
