import React, { useEffect, useRef, useState } from 'react';
import { Check, Globe, Loader2, Pause, Play, Radio, Search, Trash2, X } from 'lucide-react';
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
  isAdd?: boolean;
  onClose: () => void;
  onSave: (updated: PresetStation, isNew: boolean) => void;
  onDelete?: (id: number) => void;
  onPreviewStart?: () => void;
}

export const PresetEditorModal: React.FC<PresetEditorModalProps> = ({
  preset,
  isAdd = false,
  onClose,
  onSave,
  onDelete,
  onPreviewStart,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState<RadioBrowserStation[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [initials, setInitials] = useState('');
  const [streamUrl, setStreamUrl] = useState('');
  const [color, setColor] = useState('#3B82F6');
  const [confirmDeletePending, setConfirmDeletePending] = useState(false);

  // Station preview audio state
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [previewingUuid, setPreviewingUuid] = useState<string | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState<boolean>(false);

  const stopPreview = () => {
    if (previewAudioRef.current) {
      try {
        previewAudioRef.current.pause();
        previewAudioRef.current.removeAttribute('src');
        previewAudioRef.current.load();
      } catch {
        // ignore
      }
      previewAudioRef.current = null;
    }
    setPreviewingUuid(null);
    setIsPreviewLoading(false);
  };

  useEffect(() => {
    return () => {
      stopPreview();
    };
  }, []);

  useEffect(() => {
    if (preset) {
      setName(preset.name);
      setSubtitle(preset.subtitle);
      setInitials(preset.initials);
      setStreamUrl(preset.streamUrl);
      setColor(preset.color);
      setSearchQuery(preset.name);
      stopPreview();
      if (!isAdd) {
        performSearch(preset.name);
      } else {
        performSearch('Queen');
      }
    }
  }, [preset, isAdd]);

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

  const handleTogglePreview = (station: RadioBrowserStation) => {
    const uuid = station.stationuuid || station.name;
    if (previewingUuid === uuid) {
      stopPreview();
      return;
    }

    stopPreview();
    onPreviewStart?.(); // pause main app audio if playing

    const url = station.url_resolved || station.url;
    if (!url) return;

    setPreviewingUuid(uuid);
    setIsPreviewLoading(true);

    const audio = new Audio();
    audio.preload = 'auto';
    audio.src = url;
    previewAudioRef.current = audio;

    audio.addEventListener('playing', () => {
      setIsPreviewLoading(false);
    });

    audio.addEventListener('error', () => {
      setIsPreviewLoading(false);
      setPreviewingUuid(null);
    });

    audio.play().catch(() => {
      setIsPreviewLoading(false);
      setPreviewingUuid(null);
    });
  };

  const handleChooseStation = (station: RadioBrowserStation) => {
    stopPreview();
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
    stopPreview();
    const trimmedName = name.trim() || 'Nuevo Artista';
    const trimmedSubtitle = subtitle.trim() || 'Emisora Personalizada • Directo';
    const trimmedInitials =
      initials.trim().slice(0, 3).toUpperCase() || generateInitials(trimmedName);
    const trimmedUrl = streamUrl.trim() || preset.streamUrl;

    onSave(
      {
        ...preset,
        name: trimmedName,
        subtitle: trimmedSubtitle,
        initials: trimmedInitials,
        streamUrl: trimmedUrl,
        color,
        searchQuery: trimmedName,
      },
      isAdd
    );
  };

  const handleClose = () => {
    stopPreview();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-editor-title"
    >
      <div className="w-full max-w-4xl bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#E2E8F0] dark:border-[#2A2D34] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#2A2D34] flex items-center justify-between bg-[#F4F6F9] dark:bg-[#16181C] shrink-0">
          <div className="flex items-center gap-3">
            <PresetAvatarSvg
              initials={initials || 'FM'}
              color={color}
              numberLabel={preset.numberLabel}
              size="sm"
              isActive
            />
            <div>
              <h2
                id="modal-editor-title"
                className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                {isAdd ? 'Añadir Nuevo Canal' : `Configurar Botón #${preset.numberLabel}`}
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                Busca entre +35.000 emisoras globales, pruébalas antes de elegir o personaliza manualmente
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="min-w-[40px] min-h-[40px] rounded-[10px] bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#E2E8F0] dark:border-[#2A2D34] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Cerrar editor"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Paso 1: Buscador Global Radio Browser (+35.000 Emisoras) */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#3B82F6] dark:text-[#4DA8FF]" />
                1. Buscador en Tiempo Real (Radio Browser API)
              </span>
              <span className="text-xs font-mono text-[#475569] dark:text-[#94A3B8]">
                {results.length} resultados
              </span>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-[#475569] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar artista, grupo o emisora (ej. Queen, Julio Iglesias, Rock...)"
                className="w-full h-11 pl-10 pr-10 rounded-xl bg-[#F4F6F9] dark:bg-[#16181C] border border-[#E2E8F0] dark:border-[#2A2D34] text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#475569]/70 dark:placeholder:text-[#94A3B8]/70 focus:outline-none focus:border-[#3B82F6]"
              />
              {isSearching && (
                <Loader2 className="w-4 h-4 text-[#3B82F6] animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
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
                      ? 'bg-[#EFF6FF] dark:bg-[#3B82F6]/20 border-[#93C5FD] dark:border-[#3B82F6] text-[#3B82F6] dark:text-[#4DA8FF]'
                      : 'bg-[#F4F6F9] dark:bg-[#16181C] border-[#E2E8F0] dark:border-[#2A2D34] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Results List */}
            <div className="flex-1 min-h-[220px] max-h-[320px] overflow-y-auto custom-scrollbar rounded-xl border border-[#E2E8F0] dark:border-[#2A2D34] bg-[#F4F6F9] dark:bg-[#16181C] divide-y divide-[#E2E8F0] dark:divide-[#2A2D34]">
              {results.length === 0 && !isSearching ? (
                <div className="p-8 text-center text-xs text-[#475569] dark:text-[#94A3B8]">
                  No se encontraron emisoras para esa búsqueda. Prueba otro artista o género.
                </div>
              ) : (
                results.map((station) => {
                  const stationUuid = station.stationuuid || station.name;
                  const isCurrentUrl = (station.url_resolved || station.url) === streamUrl;
                  const isPreviewing = previewingUuid === stationUuid;

                  return (
                    <div
                      key={stationUuid}
                      className="p-3 flex items-center justify-between gap-3 hover:bg-[#FFFFFF] dark:hover:bg-[#1C1E22] transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <Radio className="w-3.5 h-3.5 text-[#3B82F6] dark:text-[#4DA8FF] shrink-0" />
                          <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                            {station.name}
                          </p>
                        </div>
                        <p className="text-xs text-[#475569] dark:text-[#94A3B8] truncate mt-0.5">
                          {station.country || 'Global'}
                          {station.bitrate ? ` · ${station.bitrate} kbps` : ''}
                          {station.codec ? ` · ${station.codec}` : ''}
                          {station.tags ? ` · ${station.tags.split(',').slice(0, 3).join(', ')}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleTogglePreview(station)}
                          className={`px-3 py-2 min-h-[36px] rounded-[10px] text-xs font-semibold border flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                            isPreviewing
                              ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                              : 'bg-[#FFFFFF] dark:bg-[#16181C] border-[#E2E8F0] dark:border-[#2A2D34] text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#3B82F6]'
                          }`}
                          title="Probar este canal antes de elegirlo"
                        >
                          {isPreviewLoading && isPreviewing ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : isPreviewing ? (
                            <Pause className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current text-[#3B82F6]" />
                          )}
                          <span>{isPreviewing ? 'Parar' : 'Probar'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleChooseStation(station)}
                          className={`px-3.5 py-2 min-h-[36px] rounded-[10px] text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                            isCurrentUrl
                              ? 'bg-emerald-500 text-white'
                              : 'bg-[#3B82F6] hover:bg-[#2563EB] text-white'
                          }`}
                        >
                          {isCurrentUrl ? 'Elegida ✓' : 'Elegir'}
                        </button>
                      </div>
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
            className="lg:col-span-5 flex flex-col gap-3.5 bg-[#F4F6F9] dark:bg-[#16181C] border border-[#E2E8F0] dark:border-[#2A2D34] rounded-xl p-4"
          >
            <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              2. Personalización del Canal #{preset.numberLabel}
            </span>

            <div>
              <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                Nombre del Canal (Título Principal Grande)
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
                placeholder="Ej. Queen"
                className="w-full h-10 px-3 rounded-lg bg-[#FFFFFF] dark:bg-[#16181C] border border-[#E2E8F0] dark:border-[#2A2D34] text-sm text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:border-[#3B82F6]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                Emisora / Subtítulo (Texto pequeño inferior)
              </label>
              <input
                type="text"
                required
                maxLength={54}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Ej. Queen • Reino Unido"
                className="w-full h-10 px-3 rounded-lg bg-[#FFFFFF] dark:bg-[#16181C] border border-[#E2E8F0] dark:border-[#2A2D34] text-sm text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:border-[#3B82F6]"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-1">
                <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                  Siglas (2-3)
                </label>
                <input
                  type="text"
                  required
                  maxLength={3}
                  value={initials}
                  onChange={(e) => setInitials(e.target.value.toUpperCase())}
                  className="w-full h-10 px-3 rounded-lg bg-[#FFFFFF] dark:bg-[#16181C] border border-[#E2E8F0] dark:border-[#2A2D34] text-sm font-mono font-bold text-center text-[#0F172A] dark:text-[#F8FAFC] uppercase focus:outline-none focus:border-[#3B82F6]"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                  Color Temático (7 Acentos)
                </label>
                <div className="flex items-center justify-between gap-1.5 h-10 px-2 rounded-lg bg-[#FFFFFF] dark:bg-[#16181C] border border-[#E2E8F0] dark:border-[#2A2D34]">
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
                          boxShadow: selected ? `0 0 0 2px #1C1E22, 0 0 0 4px ${c.hex}` : 'none',
                        }}
                        aria-label={`Color ${c.name}`}
                      >
                        {selected && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                URL del Stream de Audio (HTTPS MP3/AAC/OGG)
              </label>
              <input
                type="url"
                required
                value={streamUrl}
                onChange={(e) => setStreamUrl(e.target.value)}
                placeholder="https://..."
                className="w-full h-10 px-3 rounded-lg bg-[#FFFFFF] dark:bg-[#16181C] border border-[#E2E8F0] dark:border-[#2A2D34] text-xs font-mono text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:border-[#3B82F6]"
              />
            </div>

            {/* Live Card Preview */}
            <div className="mt-auto pt-2">
              <div className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#2A2D34] bg-[#FFFFFF] dark:bg-[#1C1E22] flex items-center gap-3">
                <PresetAvatarSvg
                  initials={initials || 'FM'}
                  color={color}
                  numberLabel={preset.numberLabel}
                  size="md"
                  isActive
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                    {name || `Canal #${preset.numberLabel}`}
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#94A3B8] truncate">
                    {subtitle || 'Subtítulo del canal'}
                  </p>
                </div>
              </div>
            </div>
          </form>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 border-t border-[#E2E8F0] dark:border-[#2A2D34] bg-[#F4F6F9] dark:bg-[#16181C] flex items-center justify-between gap-3 shrink-0">
          {/* Delete Button (only in edit mode) */}
          {!isAdd && onDelete ? (
            <button
              type="button"
              onClick={() => {
                if (!confirmDeletePending) {
                  setConfirmDeletePending(true);
                  window.setTimeout(() => setConfirmDeletePending(false), 4000);
                  return;
                }
                onDelete(preset.id);
              }}
              className={`px-3.5 h-[38px] rounded-[10px] text-xs font-semibold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                confirmDeletePending
                  ? 'bg-[#EF4444] text-white font-bold border-[#EF4444]'
                  : 'bg-[#FFFFFF] dark:bg-[#16181C] text-[#EF4444] border-[#EF4444]/40 hover:bg-[#EF4444]/10'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{confirmDeletePending ? '¿Confirmar eliminación?' : 'Eliminar Canal'}</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 h-[38px] rounded-[10px] bg-[#FFFFFF] dark:bg-[#16181C] border border-[#E2E8F0] dark:border-[#2A2D34] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="preset-editor-form"
              className="px-5 h-[38px] rounded-[10px] bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-bold shadow-md transition-transform active:scale-95 cursor-pointer"
            >
              {isAdd ? 'Añadir Canal' : `Guardar Botón #${preset.numberLabel}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
