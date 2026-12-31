export interface AvatarOption {
  id: string;
  label: string;
  bg: string;
  skin: string;
  hair: string;
  hairStyle: 'short' | 'bob' | 'curly' | 'bun' | 'hijab' | 'spiky' | 'long' | 'cap' | 'ponytail' | 'wave' | 'glasses' | 'beanie';
  shirt: string;
  accent: string;
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  { id: 'av-01', label: 'Raka', bg: '#dbeafe', skin: '#f1c29b', hair: '#2b2118', hairStyle: 'short', shirt: '#0d9488', accent: '#5eead4' },
  { id: 'av-02', label: 'Nadia', bg: '#fce7f3', skin: '#e8b48a', hair: '#3b2416', hairStyle: 'hijab', shirt: '#e11d48', accent: '#fda4af' },
  { id: 'av-03', label: 'Bima', bg: '#fef3c7', skin: '#d89b6e', hair: '#1e1b18', hairStyle: 'spiky', shirt: '#f59e0b', accent: '#fde68a' },
  { id: 'av-04', label: 'Sinta', bg: '#dcfce7', skin: '#f5cfa8', hair: '#291c15', hairStyle: 'bob', shirt: '#059669', accent: '#6ee7b7' },
  { id: 'av-05', label: 'Arif', bg: '#e0e7ff', skin: '#c68652', hair: '#18181b', hairStyle: 'curly', shirt: '#4f46e5', accent: '#a5b4fc' },
  { id: 'av-06', label: 'Laras', bg: '#ffedd5', skin: '#f3c69f', hair: '#4a2c1d', hairStyle: 'bun', shirt: '#ea580c', accent: '#fdba74' },
  { id: 'av-07', label: 'Dimas', bg: '#cffafe', skin: '#e3ac80', hair: '#241a14', hairStyle: 'cap', shirt: '#0284c7', accent: '#7dd3fc' },
  { id: 'av-08', label: 'Maya', bg: '#f3e8ff', skin: '#f6d2b0', hair: '#2e1d26', hairStyle: 'long', shirt: '#9333ea', accent: '#d8b4fe' },
  { id: 'av-09', label: 'Fajar', bg: '#e2e8f0', skin: '#cf9362', hair: '#1c1917', hairStyle: 'glasses', shirt: '#334155', accent: '#94a3b8' },
  { id: 'av-10', label: 'Tia', bg: '#fef9c3', skin: '#e8b084', hair: '#5c341f', hairStyle: 'ponytail', shirt: '#ca8a04', accent: '#fef08a' },
  { id: 'av-11', label: 'Zaki', bg: '#d1fae5', skin: '#a96f44', hair: '#181512', hairStyle: 'beanie', shirt: '#0f766e', accent: '#99f6e4' },
  { id: 'av-12', label: 'Kana', bg: '#ffe4e6', skin: '#f8d7bc', hair: '#312018', hairStyle: 'wave', shirt: '#be123c', accent: '#fecdd3' },
];

export function getAvatarById(id: string): AvatarOption {
  return AVATAR_OPTIONS.find((a) => a.id === id) ?? AVATAR_OPTIONS[0];
}

interface PlayerAvatarProps {
  avatarId: string;
  className?: string;
}

export function PlayerAvatar({ avatarId, className = 'w-10 h-10' }: PlayerAvatarProps) {
  const a = getAvatarById(avatarId);

  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label={`Avatar ${a.label}`}
    >
      <circle cx="32" cy="32" r="32" fill={a.bg} />

      {/* Back hair for long/wave/ponytail/hijab */}
      {a.hairStyle === 'long' && (
        <path d="M16 30 C16 14 48 14 48 30 L50 52 C44 55 20 55 14 52 Z" fill={a.hair} />
      )}
      {a.hairStyle === 'wave' && (
        <path d="M15 29 C15 13 49 13 49 29 C51 39 48 48 45 50 L19 50 C16 48 13 39 15 29 Z" fill={a.hair} />
      )}
      {a.hairStyle === 'ponytail' && (
        <path d="M44 26 C55 24 57 38 50 47 C47 44 45 36 44 26 Z" fill={a.hair} />
      )}
      {a.hairStyle === 'hijab' && (
        <path d="M14 32 C14 14 50 14 50 32 L54 57 C42 63 22 63 10 57 Z" fill={a.shirt} />
      )}
      {a.hairStyle === 'bun' && (
        <circle cx="32" cy="14" r="8" fill={a.hair} />
      )}

      {/* Shoulders / shirt */}
      <path d="M10 64 C11 50 21 46 32 46 C43 46 53 50 54 64 Z" fill={a.shirt} />
      <path d="M26 46 Q32 52 38 46" fill="none" stroke={a.accent} strokeWidth="3" strokeLinecap="round" />

      {/* Neck */}
      <rect x="28" y="40" width="8" height="9" rx="4" fill={a.skin} />

      {/* Ears */}
      {a.hairStyle !== 'hijab' && (
        <>
          <circle cx="19" cy="32" r="3.4" fill={a.skin} />
          <circle cx="45" cy="32" r="3.4" fill={a.skin} />
        </>
      )}

      {/* Face */}
      <ellipse cx="32" cy="31" rx="13" ry="14" fill={a.skin} />

      {/* Rosy cheeks */}
      <ellipse cx="24.5" cy="35" rx="2.6" ry="1.6" fill="#fb7185" opacity="0.28" />
      <ellipse cx="39.5" cy="35" rx="2.6" ry="1.6" fill="#fb7185" opacity="0.28" />

      {/* Eyes */}
      <circle cx="27" cy="30.5" r="2.1" fill="#1e293b" />
      <circle cx="37" cy="30.5" r="2.1" fill="#1e293b" />
      <circle cx="27.7" cy="29.8" r="0.7" fill="#ffffff" />
      <circle cx="37.7" cy="29.8" r="0.7" fill="#ffffff" />

      {/* Glasses */}
      {a.hairStyle === 'glasses' && (
        <g fill="none" stroke="#1e293b" strokeWidth="1.6">
          <rect x="22.5" y="27" width="8.5" height="6.8" rx="2.2" />
          <rect x="33" y="27" width="8.5" height="6.8" rx="2.2" />
          <line x1="31" y1="30" x2="33" y2="30" />
        </g>
      )}

      {/* Smile */}
      <path d="M27.5 36.8 Q32 40.8 36.5 36.8" fill="none" stroke="#7c2d12" strokeWidth="1.9" strokeLinecap="round" />

      {/* Front Hair / Headwear */}
      {a.hairStyle === 'short' && (
        <path d="M19 29 C18 16 46 15 45 29 C41 22 33 21 26 24 C22 25 20 27 19 29 Z" fill={a.hair} />
      )}
      {a.hairStyle === 'spiky' && (
        <path d="M19 28 L19 20 L25 22 L28 13 L33 20 L38 14 L41 21 L46 19 L45 28 C41 22 24 22 19 28 Z" fill={a.hair} />
      )}
      {a.hairStyle === 'bob' && (
        <path d="M17 37 C16 14 48 14 47 37 L43 37 L43 26 C38 22 26 22 21 26 L21 37 Z" fill={a.hair} />
      )}
      {a.hairStyle === 'curly' && (
        <g fill={a.hair}>
          <circle cx="22" cy="21" r="6" />
          <circle cx="28" cy="17" r="6.5" />
          <circle cx="36" cy="17" r="6.5" />
          <circle cx="42" cy="21" r="6" />
          <circle cx="20" cy="26" r="4" />
          <circle cx="44" cy="26" r="4" />
        </g>
      )}
      {a.hairStyle === 'bun' && (
        <path d="M19 29 C18 15 46 15 45 29 C39 22 25 22 19 29 Z" fill={a.hair} />
      )}
      {a.hairStyle === 'hijab' && (
        <path d="M17 28 C17 17 47 17 47 28 C42 21 22 21 17 28 Z" fill={a.accent} opacity="0.65" />
      )}
      {a.hairStyle === 'long' && (
        <path d="M19 29 C19 16 45 16 45 29 C40 21 26 22 19 29 Z" fill={a.hair} />
      )}
      {a.hairStyle === 'wave' && (
        <path d="M18 30 C18 15 46 15 46 30 C41 21 28 20 18 30 Z" fill={a.hair} />
      )}
      {a.hairStyle === 'ponytail' && (
        <path d="M19 29 C19 15 45 15 45 29 C40 22 26 22 19 29 Z" fill={a.hair} />
      )}
      {a.hairStyle === 'glasses' && (
        <path d="M19 28 C19 15 45 15 45 28 C41 22 25 22 19 28 Z" fill={a.hair} />
      )}
      {a.hairStyle === 'cap' && (
        <g>
          <path d="M18 25 C18 14 46 14 46 25 Z" fill={a.shirt} />
          <path d="M17 24 Q32 21 50 25 L48 27 Q32 24 18 26 Z" fill={a.accent} />
        </g>
      )}
      {a.hairStyle === 'beanie' && (
        <g>
          <path d="M18 26 C18 13 46 13 46 26 Z" fill={a.shirt} />
          <rect x="17.5" y="23" width="29" height="4.8" rx="2.4" fill={a.accent} />
          <circle cx="32" cy="12" r="3.4" fill={a.accent} />
        </g>
      )}
    </svg>
  );
}
