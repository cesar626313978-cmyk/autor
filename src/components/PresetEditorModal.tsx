import React, { useEffect, useState } from 'react';
import { Check, Globe, Loader2, Radio, Search, X } from 'lucide-react';
import {
  EDITOR_THEME_COLORS,
  QUICK_SEARCH_CHIPS,
  detectColorByTags,
  generateInitials,
} from '../data/presets';
import { searchRadioBrowserStations } from '../services/radioBrowser';
import { PresetStation, RadioBrowserStation } from '../types/radio';
import { PresetAvatarSvg } from './PresetAvatarSvg';

interface PresetEditorModalProps {
  preset: PresetStation | null;
  onClose: () => void;
  onSave: (updated: PresetStation) => void;
}

export const PresetEditorModal: React.FC<PresetEditorModalProps> = ({
  preset,
  onClose,
  onSave,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState<RadioBrowserStation[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [initials, setInitials] = useState('');
  const [streamUrl, setStreamUrl] = useState('');
  const [color, setColor] = useState('#f59e0b');

  useEffect(() => {
    if (preset) {
      setName(preset.name);
      setSubtitle(preset.subtitle);
      setInitials(preset.initials);
      setStreamUrl(preset.streamUrl);
      setColor(preset.color);
      setSearchQuery(preset.name);
      performSearch(preset.name);
    }
  }, [preset]);

  const performSearch = async (query: string) => {
    setIsSearching(true);
    try {
      const stations = await searchRadioBrowserStations(query, 25);
      setResults(stations);
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    if (!preset) return;
    const timer = window.setTimeout(() => {
      if (searchQuery.trim().length >= 2) {
        performSearch(searchQuery);
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [searchQuery, preset]);

  if (!preset) return null;

  const handleChooseStation = (station: RadioBrowserStation) => {
    const cleanStationName = station.name.trim() || name;
    const countryLabel = station.country || station.countrycode || 'Internacional';
    const firstTag = station.tags
      ? station.tags
          .split(',')[0]
          ?.trim()
          .replace(/^\w/, (c) => c.toUpperCase())
      : '';

    const newButtonName =
      searchQuery.trim().length >= 2 &&
      !QUICK_SEARCH_CHIPS.every((c) => c.toLowerCase() !== searchQuery.trim().toLowerCase())
        ? searchQuery.trim()
        : cleanStationName.slice(0, 26);

    const subtitleParts = [cleanStationName];
    if (countryLabel) subtitleParts.push(countryLabel);
    else if (firstTag) subtitleParts.push(firstTag);

    const resolvedStream = station.url_resolved || station.url;
    const autoInitials = generateInitials(newButtonName);
    const autoColor = detectColorByTags(station.tags || cleanStationName);

    setName(newButtonName);
    setSubtitle(subtitleParts.join(' • '));
    setStreamUrl(resolvedStream);
    setInitials(autoInitials);
    setColor(autoColor);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim() || `Canal #${preset.numberLabel}`;
    const trimmedSubtitle = subtitle.trim() || 'Emisora Personalizada • Directo';
    const trimmedInitials =
      initials.trim().slice(0, 3).toUpperCase() || generateInitials(trimmedName);
    const trimmedUrl = streamUrl.trim() || preset.streamUrl;

    onSave({
      ...preset,
      name: trimmedName,
      subtitle: trimmedSubtitle,
      initials: trimmedInitials,
      streamUrl: trimmedUrl,
      color,
      searchQuery: trimmedName,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-editor-title"
    >
      <div className="w-full max-w-4xl bg-slate-900/95 border border-white/15 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-slate-950/60 shrink-0">
          <div className="flex items-center gap-3">
            <PresetAvatarSvg
              initials={initials || 'FM'}
              color={color}
              numberLabel={preset.numberLabel}
              size="sm"
              isActive
            />
            <div>
              <h2 id="modal-editor-title" className="text-base sm:text-lg font-bold text-white">
                Configurar Botón #{preset.numberLabel}
              </h2>
              <p className="text-xs text-slate-400">
                Busca entre +35.000 emisoras globales o personaliza manualmente el canal
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Cerrar editor"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body: Two Columns on Desktop (Step 1 Search + Step 2 Manual Form) */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Paso 1: Buscador Global Radio Browser (+35.000 Emisoras) */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-amber-400" />
                1. Buscador en Tiempo Real (Radio Browser API)
              </span>
              <span className="text-xs font-mono text-slate-400">
                {results.length} resultados
              </span>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar artista, grupo o emisora (ej. Queen, Julio Iglesias, Rock...)"
                className="w-full h-11 pl-10 pr-10 rounded-xl bg-slate-950/90 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
              />
              {isSearching && (
                <Loader2 className="w-4 h-4 text-amber-400 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
              )}
            </div>

            {/* Quick Search Artist Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_SEARCH_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    setSearchQuery(chip);
                    performSearch(chip);
                  }}
                  className={`px-2.5 py-1 min-h-[32px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    searchQuery.toLowerCase() === chip.toLowerCase()
                      ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                      : 'bg-slate-950/60 border-white/10 text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Results List */}
            <div className="flex-1 min-h-[220px] max-h-[320px] overflow-y-auto custom-scrollbar rounded-xl border border-white/10 bg-slate-950/70 divide-y divide-white/5">
              {results.length === 0 && !isSearching ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No se encontraron emisoras para esa búsqueda. Prueba otro artista o género.
                </div>
              ) : (
                results.map((station) => {
                  const isCurrentUrl =
                    (station.url_resolved || station.url) === streamUrl;
                  return (
                    <div
                      key={station.stationuuid || station.name}
                      className="p-3 flex items-center justify-between gap-3 hover:bg-white/[0.04] transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <Radio className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <p className="text-sm font-semibold text-white truncate">
                            {station.name}
                          </p>
                        </div>
                        <p className="text-xs text-slate-400 truncate mt-0.5">
                          {station.country || 'Global'}
                          {station.bitrate ? ` · ${station.bitrate} kbps` : ''}
                          {station.codec ? ` · ${station.codec}` : ''}
                          {station.tags ? ` · ${station.tags.split(',').slice(0, 3).join(', ')}` : ''}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleChooseStation(station)}
                        className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          isCurrentUrl
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-800 text-white hover:bg-amber-500 hover:text-slate-950'
                        }`}
                      >
                        {isCurrentUrl ? 'Elegida ✓' : 'Elegir'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Paso 2: Personalización Manual y Persistencia */}
          <form
            id="preset-editor-form"
            onSubmit={handleSubmit}
            className="lg:col-span-5 flex flex-col gap-3.5 bg-slate-950/50 border border-white/10 rounded-xl p-4"
          >
            <span className="text-xs font-semibold text-slate-300">
              2. Personalización del Botón #{preset.numberLabel}
            </span>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Nombre del Botón (Título Principal Grande)
              </label>
              <input
                type="text"
                required
                maxLength={32}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (initials === generateInitials(name)) {
                    setInitials(generateInitials(e.target.value));
                  }
                }}
                placeholder="Ej. Julio Iglesias"
                className="w-full h-10 px-3 rounded-lg bg-slate-900 border border-white/15 text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Emisora / Subtítulo (Texto pequeño inferior)
              </label>
              <input
                type="text"
                required
                maxLength={54}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Ej. Julio Eterno FM • España"
                className="w-full h-10 px-3 rounded-lg bg-slate-900 border border-white/15 text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-1">
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Siglas (2-3)
                </label>
                <input
                  type="text"
                  required
                  maxLength={3}
                  value={initials}
                  onChange={(e) => setInitials(e.target.value.toUpperCase())}
                  className="w-full h-10 px-3 rounded-lg bg-slate-900 border border-white/15 text-sm font-mono font-bold text-center text-white uppercase focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Color Temático (7 Acentos)
                </label>
                <div className="flex items-center justify-between gap-1.5 h-10 px-2 rounded-lg bg-slate-900 border border-white/15">
                  {EDITOR_THEME_COLORS.map((c) => {
                    const selected = color.toLowerCase() === c.hex.toLowerCase();
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => setColor(c.hex)}
                        title={c.name}
                        className="w-6 h-6 rounded-full flex items-center justify-center transition-transform hover:scale-110 cursor-pointer"
                        style={{
                          backgroundColor: c.hex,
                          boxShadow: selected ? `0 0 0 2px #0f172a, 0 0 0 4px ${c.hex}` : 'none',
                        }}
                        aria-label={`Color ${c.name}`}
                      >
                        {selected && <Check className="w-3.5 h-3.5 text-slate-950 stroke-[3]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                URL del Stream de Audio (HTTPS MP3/AAC/OGG)
              </label>
              <input
                type="url"
                required
                value={streamUrl}
                onChange={(e) => setStreamUrl(e.target.value)}
                placeholder="https://..."
                className="w-full h-10 px-3 rounded-lg bg-slate-900 border border-white/15 text-xs font-mono text-slate-200 focus:outline-none focus:border-amber-500"
              />
            </div>

            {/* Live Card Preview */}
            <div className="mt-auto pt-2">
              <div className="p-3 rounded-xl border border-white/10 bg-slate-900/90 flex items-center gap-3">
                <PresetAvatarSvg
                  initials={initials || 'FM'}
                  color={color}
                  numberLabel={preset.numberLabel}
                  size="md"
                  isActive
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white truncate">
                    {name || `Botón #${preset.numberLabel}`}
                  </p>
                  <p className="text-xs text-slate-400 truncate">
                    {subtitle || 'Subtítulo de la emisora'}
                  </p>
                </div>
              </div>
            </div>
          </form>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 border-t border-white/10 bg-slate-950/80 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 min-h-[44px] rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="preset-editor-form"
            className="px-5 py-2.5 min-h-[44px] rounded-xl text-slate-950 text-xs font-bold shadow-lg transition-transform active:scale-95 cursor-pointer"
            style={{ backgroundColor: color }}
          >
            Guardar en Botón #{preset.numberLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
