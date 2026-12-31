import { useState } from 'react';
import { ChevronRight, Globe2, Wallet, X, Zap } from 'lucide-react';
import type { ContinentMeta, Country } from '../data/countries';
import { formatWalletAmount } from '../data/jobs';
import { LOW_ENERGY_THRESHOLD } from '../data/status';

import { PlayerAvatar } from './PlayerAvatar';

const AVATAR_SRC = '/src/assets/images/player_avatar_1798681331640.jpg';

interface TopBarProps {
  selectedCountry: Country | null;
  selectedContinent: ContinentMeta | null;
  username?: string;
  avatarId?: string | null;
  gold?: number;
  diamond?: number;
  level?: number;
  walletAmount?: number;
  walletCurrency?: string | null;
  energy?: number;
  onResetWorld: () => void;
  onOpenWorldSheet: () => void;
  onOpenContinentSheet: (continentId: ContinentMeta['id']) => void;
  onOpenStatus?: () => void;
}

function GoldCoinIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#f59e0b" />
      <circle cx="12" cy="12" r="7.5" fill="#fbbf24" stroke="#d97706" strokeWidth="1" />
      <circle cx="12" cy="12" r="3" fill="#fef3c7" />
    </svg>
  );
}

function DiamondGemIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <polygon points="12,2.5 21,9 12,21.5 3,9" fill="#0ea5e9" />
      <polygon points="12,2.5 16.5,9 12,21.5 7.5,9" fill="#38bdf8" />
      <polygon points="12,2.5 21,9 16.5,9" fill="#7dd3fc" />
      <polygon points="12,2.5 3,9 7.5,9" fill="#bae6fd" />
    </svg>
  );
}

export function TopBar({
  selectedCountry,
  selectedContinent,
  username = 'Player',
  avatarId = null,
  gold = 0,
  diamond = 0,
  level = 1,
  walletAmount = 0,
  walletCurrency = null,
  energy,
  onResetWorld,
  onOpenWorldSheet,
  onOpenContinentSheet,
  onOpenStatus,
}: TopBarProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);

  return (
    <div className="fixed top-0 left-0 right-0 z-30 pointer-events-none px-3 pt-safe">
      <div className="max-w-lg mx-auto mt-2 flex flex-col gap-2">
        {/* Main floating top bar */}
        <header className="pointer-events-auto flex flex-col gap-1.5 px-2.5 py-2 rounded-2xl bg-white/92 backdrop-blur-md shadow-[0_6px_24px_rgba(15,23,42,0.11)] border border-white/85">
          <div className="flex items-center justify-between gap-2">
            {/* Left: Round Avatar + Player + Level */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-full overflow-hidden shrink-0 ring-2 ring-teal-500/35 bg-gradient-to-br from-sky-200 to-teal-200 flex items-center justify-center">
                {avatarId ? (
                  <PlayerAvatar avatarId={avatarId} className="w-full h-full" />
                ) : avatarFailed ? (
                  <span className="text-sm font-extrabold text-teal-800">P</span>
                ) : (
                  <img
                    src={AVATAR_SRC}
                    alt="Avatar Player"
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
              <div className="flex flex-col leading-tight min-w-0">
                <span className="text-[14px] font-bold text-slate-900 truncate whitespace-nowrap">
                  {username}
                </span>
                <span className="text-[11px] font-semibold text-teal-700 tabular-nums whitespace-nowrap">
                  Level {level}
                </span>
              </div>
            </div>

            {/* Right: Gold & Diamond */}
            <div className="flex items-center gap-2.5 shrink-0 pr-1">
              <div className="flex items-center gap-1.5 whitespace-nowrap" aria-label={`${gold} Gold`}>
                <GoldCoinIcon />
                <div className="flex items-baseline gap-1">
                  <span className="text-[13px] font-bold text-slate-900 tabular-nums">{gold}</span>
                  <span className="text-[11px] font-semibold text-amber-700">Gold</span>
                </div>
              </div>

              <div className="w-px h-5 bg-slate-200" aria-hidden="true" />

              <div className="flex items-center gap-1.5 whitespace-nowrap" aria-label={`${diamond} Diamond`}>
                <DiamondGemIcon />
                <div className="flex items-baseline gap-1">
                  <span className="text-[13px] font-bold text-slate-900 tabular-nums">{diamond}</span>
                  <span className="text-[11px] font-semibold text-sky-700">Diamond</span>
                </div>
              </div>
            </div>
          </div>

          {(walletCurrency || typeof energy === 'number') && (
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100/90 px-0.5">
              {typeof energy === 'number' ? (() => {
                const roundedEnergy = Math.max(0, Math.min(100, Math.round(energy)));
                const isLow = roundedEnergy < LOW_ENERGY_THRESHOLD;
                const isMid = roundedEnergy >= LOW_ENERGY_THRESHOLD && roundedEnergy <= 50;
                const toneClasses = isLow
                  ? 'bg-rose-50 border-rose-200/80 text-rose-700 hover:bg-rose-100/80'
                  : isMid
                    ? 'bg-amber-50 border-amber-200/80 text-amber-800 hover:bg-amber-100/80'
                    : 'bg-emerald-50 border-emerald-200/70 text-emerald-700 hover:bg-emerald-100/80';
                return (
                  <button
                    type="button"
                    onClick={onOpenStatus}
                    aria-label={`Energi ${roundedEnergy}. Buka Status di panel Diri.`}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border whitespace-nowrap transition-colors cursor-pointer ${toneClasses}`}
                  >
                    <Zap className="w-3.5 h-3.5 shrink-0 fill-current" aria-hidden="true" />
                    <span className="text-[11.5px] font-extrabold tabular-nums">
                      {roundedEnergy}
                    </span>
                  </button>
                );
              })() : (
                <span />
              )}

              {walletCurrency && (
                <div
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200/70 whitespace-nowrap"
                  aria-label={`Dompet ${formatWalletAmount(walletAmount, walletCurrency)}`}
                >
                  <Wallet className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span className="text-[10.5px] font-bold text-emerald-700">Dompet</span>
                  <span className="text-[11.5px] font-extrabold text-emerald-950 tabular-nums">
                    {formatWalletAmount(walletAmount, walletCurrency)}
                  </span>
                </div>
              )}
            </div>
          )}
        </header>

        {/* Breadcrumb strip shown beneath top bar when a country is selected */}
        {selectedCountry && selectedContinent && (
          <nav
            aria-label="Lokasi peta"
            className="pointer-events-auto animate-fade-in self-start max-w-full flex items-center gap-1 pl-2.5 pr-1.5 py-1.5 rounded-xl bg-white/92 backdrop-blur-md shadow-[0_4px_16px_rgba(15,23,42,0.10)] border border-white/85"
          >
            <button
              type="button"
              onClick={onOpenWorldSheet}
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe2 className="w-3.5 h-3.5" />
              Dunia
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <button
              type="button"
              onClick={() => onOpenContinentSheet(selectedContinent.id)}
              className="text-[12px] font-semibold text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {selectedContinent.name}
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span className="inline-flex items-center gap-1 text-[12px] font-bold text-slate-900 min-w-0 truncate">
              <span className="leading-none shrink-0">{selectedCountry.flag}</span>
              <span className="truncate">{selectedCountry.name}</span>
            </span>
            <button
              type="button"
              onClick={onResetWorld}
              aria-label="Kembali ke tampilan dunia"
              className="ml-1 w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}
