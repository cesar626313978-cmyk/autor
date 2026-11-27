import React from 'react';

interface PresetAvatarSvgProps {
  initials: string;
  color: string;
  numberLabel: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  isActive?: boolean;
  isPlaying?: boolean;
}

export const PresetAvatarSvg: React.FC<PresetAvatarSvgProps> = ({
  initials,
  color,
  numberLabel,
  size = 'md',
  isActive = false,
  isPlaying = false,
}) => {
  const dimensions = {
    sm: 'w-10 h-10',
    md: 'w-12 h-12',
    lg: 'w-16 h-16 sm:w-20 sm:h-20',
    xl: 'w-20 h-20 sm:w-24 sm:h-24',
  }[size];

  const badgeTextSize = {
    sm: 'text-[9px] px-1 py-0.2',
    md: 'text-[10px] px-1.5 py-0.5',
    lg: 'text-xs px-2 py-0.5',
    xl: 'text-sm px-2.5 py-0.5',
  }[size];

  const gradId = `grad-${numberLabel}-${initials.replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <div className={`relative shrink-0 ${dimensions}`}>
      <svg
        viewBox="0 0 80 80"
        className="w-full h-full rounded-2xl overflow-hidden shadow-md"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={color} stopOpacity="0.95" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0.98" />
          </linearGradient>
        </defs>
        <rect width="80" height="80" rx="18" fill={`url(#${gradId})`} />
        <circle
          cx="40"
          cy="40"
          r="30"
          fill="none"
          stroke="#ffffff"
          strokeOpacity={isActive ? '0.28' : '0.12'}
          strokeWidth="1.5"
        />
        {isPlaying && (
          <circle
            cx="40"
            cy="40"
            r="35"
            fill="none"
            stroke={color}
            strokeOpacity="0.7"
            strokeWidth="2"
            strokeDasharray="8 6"
          />
        )}
        <text
          x="50%"
          y="53%"
          dominantBaseline="middle"
          textAnchor="middle"
          fill="#ffffff"
          fontFamily="Inter, sans-serif"
          fontWeight="800"
          fontSize="26"
          letterSpacing="-0.5"
        >
          {initials.slice(0, 3).toUpperCase()}
        </text>
      </svg>

      {/* Preset Numeric Badge (#01 - #20) */}
      <span
        className={`absolute -bottom-1 -right-1 font-mono font-bold rounded-md border border-white/15 bg-slate-950/90 text-white shadow ${badgeTextSize}`}
        style={{
          borderColor: isActive ? color : 'rgba(255,255,255,0.16)',
          color: isActive ? color : '#e2e8f0',
        }}
      >
        #{numberLabel}
      </span>
    </div>
  );
};

/**
 * Generates an SVG Data URI for navigator.mediaSession artwork
 * so vehicle dashboards, Bluetooth head units, and mobile lock screens display the artist cover.
 */
export function createMediaSessionArtworkDataUrl(
  initials: string,
  color: string,
  numberLabel: string,
  artistName: string
): string {
  const safeInitials = initials.slice(0, 3).toUpperCase();
  const safeArtist = artistName.replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <defs>
      <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${color}" />
        <stop offset="100%" stop-color="#07090e" />
      </linearGradient>
    </defs>
    <rect width="512" height="512" rx="64" fill="url(#g)" />
    <circle cx="256" cy="230" r="145" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="6" />
    <text x="256" y="255" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-weight="800" font-size="136">${safeInitials}</text>
    <text x="256" y="425" text-anchor="middle" fill="rgba(255,255,255,0.85)" font-family="monospace" font-weight="700" font-size="34">MONOSTREAM #${numberLabel}</text>
    <text x="256" y="468" text-anchor="middle" fill="rgba(255,255,255,0.65)" font-family="sans-serif" font-weight="600" font-size="26">${safeArtist}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
