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
    <div className="border-t border-[#E2E8F0] dark:border-[#2A2D34] bg-[#FFFFFF] dark:bg-[#1C1E22] px-4 py-3 sm:px-6 transition-colors">
      <div className="max-w-7xl mx-auto flex flex-col gap-3">
        {/* Top Row: Title + Instant EQ Presets + Close button */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#3B82F6] dark:text-[#4DA8FF]" />
            <span className="text-xs font-semibold tracking-wide text-[#0F172A] dark:text-[#F8FAFC]">
              Ecualizador DSP 3 Bandas (3B)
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
                  className={`px-3 h-[34px] text-xs font-semibold rounded-[10px] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-[#EFF6FF] dark:bg-[#3B82F6]/20 text-[#3B82F6] dark:text-[#4DA8FF] border-[#93C5FD] dark:border-[#3B82F6]'
                      : 'bg-[#FFFFFF] dark:bg-[#16181C] text-[#475569] dark:text-[#94A3B8] border-[#E2E8F0] dark:border-[#2A2D34] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {preset}
                </button>
              );
            })}

            <button
              type="button"
              onClick={onClose}
              className="ml-1 px-3 h-[34px] text-xs font-semibold rounded-[10px] bg-[#FFFFFF] dark:bg-[#16181C] text-[#475569] dark:text-[#94A3B8] border border-[#E2E8F0] dark:border-[#2A2D34] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="Cerrar ecualizador"
            >
              <span>Cerrar</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 3 Band Sliders: Graves 100Hz, Medios 1kHz, Agudos 8kHz */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-5 pt-1">
          {/* Graves 100Hz */}
          <div className="bg-[#F4F6F9] dark:bg-[#16181C] border border-[#E2E8F0] dark:border-[#2A2D34] rounded-xl px-3.5 py-2.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                Graves <span className="font-mono text-[#475569] dark:text-[#94A3B8]">100Hz</span>
              </span>
              <span className="font-mono font-semibold text-[#3B82F6] dark:text-[#4DA8FF]">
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
              style={{ accentColor: '#3B82F6' }}
              aria-label="Ecualizador Graves 100Hz"
            />
          </div>

          {/* Medios 1kHz */}
          <div className="bg-[#F4F6F9] dark:bg-[#16181C] border border-[#E2E8F0] dark:border-[#2A2D34] rounded-xl px-3.5 py-2.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                Medios <span className="font-mono text-[#475569] dark:text-[#94A3B8]">1kHz</span>
              </span>
              <span className="font-mono font-semibold text-[#3B82F6] dark:text-[#4DA8FF]">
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
              style={{ accentColor: '#3B82F6' }}
              aria-label="Ecualizador Medios 1kHz"
            />
          </div>

          {/* Agudos 8kHz */}
          <div className="bg-[#F4F6F9] dark:bg-[#16181C] border border-[#E2E8F0] dark:border-[#2A2D34] rounded-xl px-3.5 py-2.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                Agudos <span className="font-mono text-[#475569] dark:text-[#94A3B8]">8kHz</span>
              </span>
              <span className="font-mono font-semibold text-[#3B82F6] dark:text-[#4DA8FF]">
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
              style={{ accentColor: '#3B82F6' }}
              aria-label="Ecualizador Agudos 8kHz"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
