import React, { useState } from 'react';
import {
  Car,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { MonoStreamAudioEngine } from '../services/audioEngine';
import { PresetStation, StreamConnectionMode } from '../types/radio';
import { PresetAvatarSvg } from './PresetAvatarSvg';
import { SpectrumVisualizer } from './SpectrumVisualizer';

interface CarModeOverlayProps {
  isOpen: boolean;
  presets: PresetStation[];
  activePreset: PresetStation;
  isPlaying: boolean;
  connectionMode: StreamConnectionMode;
  statusDetail: string;
  volume: number;
  isMuted: boolean;
  engine: MonoStreamAudioEngine | null;
  onSelectPreset: (preset: PresetStation) => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleMute: () => void;
  onChangeVolume: (val: number) => void;
  onClose: () => void;
}

export const CarModeOverlay: React.FC<CarModeOverlayProps> = ({
  isOpen,
  presets,
  activePreset,
  isPlaying,
  statusDetail,
  volume,
  isMuted,
  engine,
  onSelectPreset,
  onTogglePlay,
  onPrev,
  onNext,
  onToggleMute,
  onChangeVolume,
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<'all20' | 'page1' | 'page2'>('all20');

  if (!isOpen) return null;

  const displayedPresets =
    viewMode === 'page1'
      ? presets.slice(0, 10)
      : viewMode === 'page2'
        ? presets.slice(10, 20)
        : presets;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#05070b] text-white flex flex-col h-[100dvh] w-screen overflow-hidden select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Modo Coche de Alto Contraste"
    >
      {/* Top High-Contrast Vehicle Control Deck (Fixed) */}
      <div className="shrink-0 bg-slate-950/95 border-b border-white/15 px-4 py-3 sm:px-6 sm:py-4 flex flex-col gap-3">
        {/* Row 1: Car Mode Header + Page Switcher + Giant Exit Button */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-950 font-bold"
              style={{ backgroundColor: activePreset.color }}
            >
              <Car className="w-6 h-6" />
            </div>
            <div>
              <span className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                MonoStream • Modo Coche
              </span>
              <p className="text-xs text-slate-300 font-mono">
                {statusDetail}
              </p>
            </div>
          </div>

          {/* Quick View Filter: All 20 Scroll vs 2x5 Giant Pages */}
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-slate-900 border border-white/15 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setViewMode('all20')}
                className={`px-3.5 py-2 min-h-[44px] rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'all20'
                    ? 'bg-white text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                20 Emisoras (4×5)
              </button>
              <button
                type="button"
                onClick={() => setViewMode('page1')}
                className={`px-3.5 py-2 min-h-[44px] rounded-lg text-xs sm:text-sm font-bold font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'page1'
                    ? 'bg-white text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                #01–#10 (2×5)
              </button>
              <button
                type="button"
                onClick={() => setViewMode('page2')}
                className={`px-3.5 py-2 min-h-[44px] rounded-lg text-xs sm:text-sm font-bold font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'page2'
                    ? 'bg-white text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                #11–#20 (2×5)
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[52px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/20 text-white font-bold text-sm flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Salir</span>
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Row 2: Active Artist Display + Giant Transport Controls (>= 92px width/height) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          {/* Active Preset Banner */}
          <div className="lg:col-span-5 flex items-center gap-4 bg-slate-900/90 border border-white/15 rounded-2xl p-3.5">
            <PresetAvatarSvg
              initials={activePreset.initials}
              color={activePreset.color}
              numberLabel={activePreset.numberLabel}
              size="lg"
              isActive
              isPlaying={isPlaying}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span
                  className="font-mono text-xs font-bold"
                  style={{ color: activePreset.color }}
                >
                  CANAL #{activePreset.numberLabel}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white truncate">
                {activePreset.name}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 truncate">
                {activePreset.subtitle}
              </p>
              <div className="mt-2">
                <SpectrumVisualizer
                  engine={engine}
                  accentColor={activePreset.color}
                  isPlaying={isPlaying}
                  className="w-full h-7"
                  barCount={28}
                />
              </div>
            </div>
          </div>

          {/* Giant Transport Buttons (>= 92px hitboxes for safe driving) */}
          <div className="lg:col-span-7 grid grid-cols-4 gap-3">
            <button
              type="button"
              onClick={onPrev}
              className="min-h-[92px] rounded-2xl bg-slate-900 hover:bg-slate-800 border-2 border-white/20 flex flex-col items-center justify-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
              aria-label="Emisora Anterior"
            >
              <SkipBack className="w-8 h-8 text-white" />
              <span className="text-xs font-bold tracking-wide text-slate-200">
                Anterior
              </span>
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              className="col-span-2 min-h-[92px] rounded-2xl border-2 flex items-center justify-center gap-3 text-slate-950 font-extrabold text-lg sm:text-xl shadow-xl active:scale-95 transition-transform cursor-pointer"
              style={{
                backgroundColor: activePreset.color,
                borderColor: '#ffffff',
              }}
              aria-label={isPlaying ? 'Pausar reproducción' : 'Sintonizar emisora'}
            >
              {isPlaying ? (
                <>
                  <Pause className="w-9 h-9 fill-slate-950" />
                  <span>Pausar</span>
                </>
              ) : (
                <>
                  <Play className="w-9 h-9 fill-slate-950" />
                  <span>Sintonizar</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              className="min-h-[92px] rounded-2xl bg-slate-900 hover:bg-slate-800 border-2 border-white/20 flex flex-col items-center justify-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
              aria-label="Siguiente Emisora"
            >
              <SkipForward className="w-8 h-8 text-white" />
              <span className="text-xs font-bold tracking-wide text-slate-200">
                Siguiente
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Scrollable Giant 20-Button Grid (Every button >= 92px tall) */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 sm:p-6">
        <div className="max-w-7xl mx-auto grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3.5">
          {displayedPresets.map((preset) => {
            const isSelected = preset.id === activePreset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className={`min-h-[96px] sm:min-h-[108px] rounded-2xl p-3.5 flex items-center gap-3 text-left transition-all active:scale-[0.98] border-2 cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 text-white shadow-xl'
                    : 'bg-slate-900/75 hover:bg-slate-800/90 text-slate-100 border-white/15'
                }`}
                style={
                  isSelected
                    ? {
                        borderColor: preset.color,
                        boxShadow: `0 0 28px -4px ${preset.color}66`,
                      }
                    : undefined
                }
              >
                <div
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl flex flex-col items-center justify-center shrink-0 font-mono font-extrabold text-slate-950"
                  style={{ backgroundColor: preset.color }}
                >
                  <span className="text-xs opacity-80">#{preset.numberLabel}</span>
                  <span className="text-sm sm:text-base leading-none">
                    {preset.initials}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-base sm:text-lg font-extrabold text-white truncate">
                    {preset.name}
                  </p>
                  <p className="text-xs text-slate-300 truncate mt-0.5">
                    {preset.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* High-Contrast Car Volume Strip at bottom of grid */}
        <div className="max-w-3xl mx-auto mt-5 bg-slate-900/90 border border-white/15 rounded-2xl p-3.5 flex items-center gap-4">
          <button
            type="button"
            onClick={onToggleMute}
            className="min-w-[54px] min-h-[54px] rounded-xl bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center cursor-pointer"
            aria-label={isMuted ? 'Activar sonido' : 'Silenciar'}
          >
            {isMuted || volume === 0 ? (
              <VolumeX className="w-6 h-6 text-rose-400" />
            ) : (
              <Volume2 className="w-6 h-6 text-white" />
            )}
          </button>

          <input
            type="range"
            min={0}
            max={100}
            value={isMuted ? 0 : volume}
            onChange={(e) => onChangeVolume(Number(e.target.value))}
            className="monostream-slider flex-1 h-8"
            style={{ accentColor: activePreset.color }}
            aria-label="Volumen maestro en modo coche"
          />

          <span className="font-mono text-base font-bold text-white w-14 text-right">
            {isMuted ? '0%' : `${volume}%`}
          </span>
        </div>
      </div>
    </div>
  );
};
