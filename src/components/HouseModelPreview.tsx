import { getHouseLevelDef } from '../data/houseLevels';

interface HouseModelPreviewProps {
  level: number;
  className?: string;
}

export function HouseModelPreview({ level, className = 'w-full h-36' }: HouseModelPreviewProps) {
  const def = getHouseLevelDef(level);
  const clamped = def.level;

  return (
    <svg
      viewBox="0 0 220 130"
      className={className}
      role="img"
      aria-label={`Model rumah level ${clamped}: ${def.name}`}
    >
      {/* Daylight sky backdrop */}
      <defs>
        <linearGradient id={`house-sky-${clamped}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={clamped >= 9 ? '#bae6fd' : '#d8f1ff'} />
          <stop offset="100%" stopColor={clamped >= 10 ? '#fef3c7' : '#f0fdf4'} />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="220" height="130" rx="16" fill={`url(#house-sky-${clamped})`} />

      {/* Soft clouds */}
      <g fill="#ffffff" opacity="0.82">
        <ellipse cx="44" cy="28" rx="18" ry="8" />
        <ellipse cx="56" cy="25" rx="12" ry="7" />
        <ellipse cx="176" cy="24" rx="16" ry="7" />
      </g>

      {/* Sun */}
      <circle cx="186" cy="28" r={clamped >= 10 ? 11 : 8} fill="#fde047" opacity="0.9" />

      {/* Ground / garden lawn */}
      <ellipse cx="110" cy="116" rx="115" ry="24" fill={clamped >= 6 ? '#86efac' : '#a7f3d0'} />
      <ellipse cx="110" cy="108" rx="68" ry="8" fill="#0f172a" opacity="0.1" />

      {/* Garden flowers / bushes for higher levels */}
      {clamped >= 5 && (
        <g>
          <circle cx="42" cy="103" r="8" fill="#4ade80" />
          <circle cx="178" cy="103" r="8" fill="#4ade80" />
          <circle cx="38" cy="101" r="2.2" fill="#f472b6" />
          <circle cx="46" cy="99" r="2.2" fill="#facc15" />
          <circle cx="174" cy="100" r="2.2" fill="#f472b6" />
          <circle cx="182" cy="102" r="2.2" fill="#38bdf8" />
        </g>
      )}

      {/* Level 1-2: Humble leaf / bamboo hut */}
      {clamped <= 2 && (
        <g>
          <rect x="78" y="68" width="64" height="38" rx="3" fill={def.wallColor} stroke={def.trimColor} strokeWidth="2" />
          {clamped === 2 && (
            <g stroke={def.trimColor} strokeWidth="1.2" opacity="0.45">
              <line x1="90" y1="68" x2="90" y2="106" />
              <line x1="102" y1="68" x2="102" y2="106" />
              <line x1="118" y1="68" x2="118" y2="106" />
              <line x1="130" y1="68" x2="130" y2="106" />
            </g>
          )}
          {/* Door */}
          <rect x="101" y="83" width="18" height="23" rx="3" fill={def.trimColor} />
          {/* Roof */}
          <polygon points="62,72 110,36 158,72" fill={def.roofColor} stroke={def.trimColor} strokeWidth="2" strokeLinejoin="round" />
          {clamped === 1 && (
            <path d="M74 63 Q110 70 146 63" fill="none" stroke={def.accentColor} strokeWidth="3" strokeLinecap="round" />
          )}
        </g>
      )}

      {/* Level 3-4: Stilt / teak house */}
      {clamped >= 3 && clamped <= 4 && (
        <g>
          {/* Stilts for level 3 */}
          {clamped === 3 && (
            <g fill={def.trimColor}>
              <rect x="76" y="88" width="6" height="20" />
              <rect x="138" y="88" width="6" height="20" />
              <rect x="107" y="92" width="6" height="16" />
              {/* Ladder */}
              <line x1="102" y1="90" x2="96" y2="108" stroke={def.trimColor} strokeWidth="2.5" />
              <line x1="118" y1="90" x2="124" y2="108" stroke={def.trimColor} strokeWidth="2.5" />
              <line x1="100" y1="96" x2="120" y2="96" stroke={def.trimColor} strokeWidth="2" />
              <line x1="98" y1="102" x2="122" y2="102" stroke={def.trimColor} strokeWidth="2" />
            </g>
          )}
          <rect x="68" y={clamped === 3 ? 56 : 60} width="84" height={clamped === 3 ? 34 : 46} rx="3" fill={def.wallColor} stroke={def.trimColor} strokeWidth="2" />
          {/* Windows */}
          <rect x="77" y={clamped === 3 ? 65 : 70} width="14" height="14" rx="2" fill={def.accentColor} stroke={def.trimColor} strokeWidth="1.6" />
          <rect x="129" y={clamped === 3 ? 65 : 70} width="14" height="14" rx="2" fill={def.accentColor} stroke={def.trimColor} strokeWidth="1.6" />
          {/* Door */}
          <rect x="100" y={clamped === 3 ? 67 : 80} width="20" height={clamped === 3 ? 23 : 26} rx="3" fill={def.trimColor} />
          {/* Wide roof */}
          <polygon points="52,62 110,28 168,62" fill={def.roofColor} stroke={def.trimColor} strokeWidth="2" strokeLinejoin="round" />
        </g>
      )}

      {/* Level 5-7: Family / Garden / Red Brick House */}
      {clamped >= 5 && clamped <= 7 && (
        <g>
          {/* Main body */}
          <rect x="56" y="56" width="108" height="50" rx="4" fill={def.wallColor} stroke={def.trimColor} strokeWidth="2" />
          {/* Side wing */}
          <rect x="44" y="72" width="22" height="34" rx="2" fill={def.wallColor} stroke={def.trimColor} strokeWidth="2" />
          <rect x="154" y="72" width="22" height="34" rx="2" fill={def.wallColor} stroke={def.trimColor} strokeWidth="2" />
          {/* Roofs */}
          <polygon points="48,58 110,24 172,58" fill={def.roofColor} stroke={def.trimColor} strokeWidth="1.8" strokeLinejoin="round" />
          <polygon points="40,73 62,60 66,73" fill={def.roofColor} />
          <polygon points="154,73 158,60 180,73" fill={def.roofColor} />
          {/* Windows row */}
          <rect x="68" y="68" width="16" height="14" rx="2" fill="#bae6fd" stroke={def.trimColor} strokeWidth="1.5" />
          <rect x="136" y="68" width="16" height="14" rx="2" fill="#bae6fd" stroke={def.trimColor} strokeWidth="1.5" />
          <rect x="98" y="42" width="24" height="12" rx="6" fill="#fef08a" stroke={def.trimColor} strokeWidth="1.4" />
          {/* Door */}
          <rect x="98" y="80" width="24" height="26" rx="3" fill={def.trimColor} />
          <circle cx="117" cy="94" r="2" fill="#fde047" />
        </g>
      )}

      {/* Level 8-9: Two-Story Villa / Grand Mansion */}
      {clamped >= 8 && clamped <= 9 && (
        <g>
          {/* Second floor */}
          <rect x="60" y="34" width="100" height="32" rx="3" fill={def.wallColor} stroke={def.trimColor} strokeWidth="2" />
          <polygon points="48,36 110,12 172,36" fill={def.roofColor} stroke={def.trimColor} strokeWidth="1.8" strokeLinejoin="round" />
          {/* First floor */}
          <rect x="44" y="64" width="132" height="44" rx="4" fill={def.wallColor} stroke={def.trimColor} strokeWidth="2" />
          {/* Balcony rail */}
          <rect x="62" y="58" width="96" height="6" rx="1" fill={def.trimColor} opacity="0.85" />
          {/* Upper windows */}
          <rect x="70" y="41" width="18" height="15" rx="2" fill={def.accentColor} />
          <rect x="101" y="41" width="18" height="15" rx="2" fill={def.accentColor} />
          <rect x="132" y="41" width="18" height="15" rx="2" fill={def.accentColor} />
          {/* Lower windows & grand entrance */}
          <rect x="56" y="74" width="20" height="18" rx="2" fill={def.accentColor} />
          <rect x="144" y="74" width="20" height="18" rx="2" fill={def.accentColor} />
          <path d="M96 108 L96 80 A14 14 0 0 1 124 80 L124 108 Z" fill={def.roofColor} />
          <circle cx="118" cy="94" r="2.2" fill="#fde047" />
        </g>
      )}

      {/* Level 10: Istana Terranoova */}
      {clamped === 10 && (
        <g>
          {/* Side towers */}
          <rect x="34" y="46" width="26" height="62" fill={def.wallColor} stroke={def.trimColor} strokeWidth="2" />
          <polygon points="30,48 47,20 64,48" fill={def.roofColor} stroke="#ca8a04" strokeWidth="1.5" />
          <rect x="160" y="46" width="26" height="62" fill={def.wallColor} stroke={def.trimColor} strokeWidth="2" />
          <polygon points="156,48 173,20 190,48" fill={def.roofColor} stroke="#ca8a04" strokeWidth="1.5" />
          {/* Central palace body */}
          <rect x="58" y="48" width="104" height="60" fill={def.wallColor} stroke={def.trimColor} strokeWidth="2" />
          {/* Central golden dome & spire */}
          <path d="M84 48 A26 26 0 0 1 136 48 Z" fill={def.roofColor} stroke="#ca8a04" strokeWidth="1.8" />
          <line x1="110" y1="22" x2="110" y2="8" stroke="#ca8a04" strokeWidth="2.5" />
          <polygon points="110,9 124,14 110,19" fill={def.trimColor} />
          {/* Arches & grand golden gate */}
          <rect x="68" y="58" width="16" height="18" rx="8" fill={def.accentColor} />
          <rect x="136" y="58" width="16" height="18" rx="8" fill={def.accentColor} />
          <rect x="102" y="56" width="16" height="18" rx="8" fill={def.accentColor} />
          <path d="M94 108 L94 84 A16 16 0 0 1 126 84 L126 108 Z" fill={def.trimColor} stroke={def.roofColor} strokeWidth="2.5" />
          <circle cx="110" cy="70" r="3" fill="#fde047" />
        </g>
      )}
    </svg>
  );
}
