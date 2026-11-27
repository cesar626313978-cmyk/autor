import React from 'react';
import { Sliders, X } from 'lucide-react';
import { EQ_PRESETS } from '../data/presets';
import { EQPresetName, EQSettings } from '../types/radio';

interface EqualizerDrawerProps {
  isOpen: boolean;
  eqSettings: EQSettings;
  accentColor: string;
  onChangeEQ: (next: EQSettings) => void;
  onClose: () => void;
}

const PRESET_NAMES: Exclude<EQPresetName, 'Custom'>[] = [
  'Flat',
  'Bass Boost',
  'Car Audio',
  'Vocal',
];

export const EqualizerDrawer: React.FC<EqualizerDrawerProps> = ({
  isOpen,
  eqSettings,
  accentColor,
  onChangeEQ,
  onClose,
}) => {
  if (!isOpen) return null;

  const handleBandChange = (band: 'low' | 'mid' | 'high', value: number) => {
    onChangeEQ({
      ...eqSettings,
      [band]: value,
      presetName: 'Custom',
    });
  };

  const handleSelectPreset = (name: Exclude<EQPresetName, 'Custom'>) => {
    const curve = EQ_PRESETS[name];
    onChangeEQ({
      low: curve.low,
      mid: curve.mid,
      high: curve.high,
      presetName: name,
    });
  };

  const formatDb = (val: number) => `${val > 0 ? `+${val}` : val} dB`;

  return (
    <div className="border-t border-white/10 bg-slate-950/90 backdrop-blur-xl px-4 py-3 sm:px-6 transition-all">
      <div className="max-w-7xl mx-auto flex flex-col gap-3">
        {/* Top Row: Title + Instant EQ Presets + Close button */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-slate-300" />
            <span className="text-xs font-semibold tracking-wide text-slate-200">
              Ecualizador DSP 3 Bandas
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {PRESET_NAMES.map((preset) => {
              const isSelected = eqSettings.presetName === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'text-slate-950 font-semibold border-transparent shadow-sm'
                      : 'bg-slate-900/90 text-slate-300 border-white/10 hover:bg-slate-800 hover:text-white'
                  }`}
                  style={
                    isSelected
                      ? { backgroundColor: accentColor, borderColor: accentColor }
                      : undefined
                  }
                >
                  {preset}
                </button>
              );
            })}

            <button
              type="button"
              onClick={onClose}
              className="ml-1 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg bg-slate-900/90 text-slate-300 border border-white/10 hover:bg-slate-800 hover:text-white flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="Cerrar ecualizador"
            >
              <span>Cerrar</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 3 Band Sliders: Graves 100Hz, Medios 1kHz, Agudos 8kHz */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-6 pt-1">
          {/* Graves 100Hz */}
          <div className="bg-slate-900/60 border border-white/10 rounded-xl px-3.5 py-2.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">
                Graves <span className="font-mono text-slate-400">100Hz</span>
              </span>
              <span className="font-mono font-semibold text-white">
                {formatDb(eqSettings.low)}
              </span>
            </div>
            <input
              type="range"
              min={-12}
              max={12}
              step={1}
              value={eqSettings.low}
              onChange={(e) => handleBandChange('low', Number(e.target.value))}
              className="monostream-slider w-full h-6"
              style={{
                accentColor,
              }}
              aria-label="Ecualizador Graves 100Hz"
            />
          </div>

          {/* Medios 1kHz */}
          <div className="bg-slate-900/60 border border-white/10 rounded-xl px-3.5 py-2.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">
                Medios <span className="font-mono text-slate-400">1kHz</span>
              </span>
              <span className="font-mono font-semibold text-white">
                {formatDb(eqSettings.mid)}
              </span>
            </div>
            <input
              type="range"
              min={-12}
              max={12}
              step={1}
              value={eqSettings.mid}
              onChange={(e) => handleBandChange('mid', Number(e.target.value))}
              className="monostream-slider w-full h-6"
              style={{
                accentColor,
              }}
              aria-label="Ecualizador Medios 1kHz"
            />
          </div>

          {/* Agudos 8kHz */}
          <div className="bg-slate-900/60 border border-white/10 rounded-xl px-3.5 py-2.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">
                Agudos <span className="font-mono text-slate-400">8kHz</span>
              </span>
              <span className="font-mono font-semibold text-white">
                {formatDb(eqSettings.high)}
              </span>
            </div>
            <input
              type="range"
              min={-12}
              max={12}
              step={1}
              value={eqSettings.high}
              onChange={(e) => handleBandChange('high', Number(e.target.value))}
              className="monostream-slider w-full h-6"
              style={{
                accentColor,
              }}
              aria-label="Ecualizador Agudos 8kHz"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
