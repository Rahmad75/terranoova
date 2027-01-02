import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  CheckCircle2,
  Coins,
  Landmark,
  Languages,
  MessageCircle,
  Sparkles,
  Stamp,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { formatPopulation, getContinentById, type Country } from '../data/countries';
import { getCountryProsperityMeta } from '../data/countryEconomy';
import {
  formatStampDate,
  STAMP_GOLD_REWARD,
  STAMP_XP_REWARD,
} from '../utils/passportStorage';

interface CountryInfoPanelProps {
  country: Country | null;
  isOpen: boolean;
  visitedDateIso: string | null;
  onStamp: (country: Country) => { rewarded: boolean; leveledUp: boolean };
  onOpenChat: () => void;
  onClose: () => void;
}

export function CountryInfoPanel({
  country,
  isOpen,
  visitedDateIso,
  onStamp,
  onOpenChat,
  onClose,
}: CountryInfoPanelProps) {
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [justStampedKey, setJustStampedKey] = useState(0);
  const [showRewardBurst, setShowRewardBurst] = useState<{
    key: number;
    leveledUp: boolean;
  } | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const pointerIdRef = useRef<number | null>(null);

  // Reset drag & transient visual burst when country changes or closes
  useEffect(() => {
    setDragY(0);
    setIsDragging(false);
    setJustStampedKey(0);
    setShowRewardBurst(null);
    dragStartYRef.current = null;
    pointerIdRef.current = null;
  }, [country?.code, isOpen]);

  useEffect(() => {
    if (!showRewardBurst) return;
    const timer = window.setTimeout(() => setShowRewardBurst(null), 1700);
    return () => window.clearTimeout(timer);
  }, [showRewardBurst]);

  if (!isOpen || !country) return null;

  const continent = getContinentById(country.continent);
  const prosperity = getCountryProsperityMeta(country.code);
  const isVisited = Boolean(visitedDateIso);
  const formattedDate = visitedDateIso ? formatStampDate(visitedDateIso) : null;

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragStartYRef.current = e.clientY;
    pointerIdRef.current = e.pointerId;
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null || pointerIdRef.current !== e.pointerId) return;
    const delta = e.clientY - dragStartYRef.current;
    setDragY(delta > 0 ? delta : delta * 0.15);
  };

  const handlePointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null || pointerIdRef.current !== e.pointerId) return;
    const finalDelta = e.clientY - dragStartYRef.current;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if capture already released
    }
    dragStartYRef.current = null;
    pointerIdRef.current = null;
    setIsDragging(false);
    if (finalDelta >= 60) {
      setDragY(0);
      onClose();
    } else {
      setDragY(0);
    }
  };

  const handleStampClick = () => {
    if (isVisited) return;
    const res = onStamp(country);
    if (res.rewarded) {
      const nextKey = Date.now();
      setJustStampedKey(nextKey);
      setShowRewardBurst({ key: nextKey, leveledUp: res.leveledUp });
    }
  };

  return (
    <div
      className="fixed left-0 right-0 bottom-[calc(138px+env(safe-area-inset-bottom,0px))] z-[28] pointer-events-none px-3"
      role="region"
      aria-label={`Informasi ${country.name}`}
    >
      <div className="max-w-lg mx-auto relative">
        {/* Visual-only floating reward toast when freshly stamped */}
        {showRewardBurst && (
          <div
            key={showRewardBurst.key}
            className="animate-reward-float pointer-events-none absolute -top-9 right-4 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-600 text-white text-[12px] font-extrabold shadow-[0_8px_20px_rgba(5,150,105,0.35)]"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>
              +{STAMP_GOLD_REWARD} Gold · +{STAMP_XP_REWARD} XP
              {showRewardBurst.leveledUp ? ' · Naik Level!' : ''}
            </span>
          </div>
        )}

        <div
          className="pointer-events-auto relative rounded-3xl bg-white/95 backdrop-blur-md shadow-[0_12px_36px_rgba(15,23,42,0.18)] border border-white/90 overflow-hidden animate-sheet-up"
          style={{
            transform: dragY !== 0 ? `translate3d(0, ${dragY}px, 0)` : undefined,
            transition: isDragging ? 'none' : 'transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          {/* Tilted passport ink stamp graphic (appears on stamp with slam animation) */}
          {isVisited && (
            <div
              key={justStampedKey || country.code}
              className={`pointer-events-none absolute top-9 right-11 z-10 select-none ${
                justStampedKey > 0 ? 'animate-stamp-slam' : '-rotate-12 opacity-90'
              }`}
              aria-hidden="true"
            >
              {justStampedKey > 0 && (
                <span className="animate-stamp-ring absolute left-1/2 top-1/2 w-16 h-16 rounded-full border-2 border-emerald-500/70" />
              )}
              <div className="relative px-2.5 py-1 rounded-lg border-2 border-dashed border-emerald-600/85 bg-emerald-50/75 text-emerald-700 shadow-sm text-center leading-tight">
                <span className="block text-[9px] font-extrabold tracking-[0.14em] uppercase">
                  Terkunjungi
                </span>
                <span className="block text-[10px] font-black tracking-wider">
                  ✓ {country.code}
                </span>
              </div>
            </div>
          )}

          {/* Drag handle + header (swipe down to close) */}
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            className="touch-none cursor-grab active:cursor-grabbing select-none px-4 pt-2 pb-2.5"
          >
            <div className="flex justify-center mb-2">
              <div className="w-10 h-1 rounded-full bg-slate-200" />
            </div>

            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-50 to-teal-50 border border-slate-100 flex items-center justify-center text-[32px] leading-none shrink-0 shadow-inner">
                  {country.flag}
                </div>
                <div className="min-w-0">
                  <h2 className="text-[17px] font-extrabold text-slate-900 leading-tight truncate">
                    {country.name}
                  </h2>
                  <p className="text-[11.5px] font-semibold text-teal-700 truncate mt-0.5">
                    {continent.name} / {country.subregion}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup panel negara"
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Country facts grid (local static data) */}
          <div className="px-4 pb-3 grid grid-cols-2 gap-2">
            <div className="flex items-start gap-2 px-2.5 py-2 rounded-xl bg-slate-50/90 border border-slate-100 min-w-0">
              <Landmark className="w-3.5 h-3.5 text-teal-600 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
                  Ibukota
                </p>
                <p className="text-[12px] font-bold text-slate-800 truncate">
                  {country.capital}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2 px-2.5 py-2 rounded-xl bg-slate-50/90 border border-slate-100 min-w-0">
              <Users className="w-3.5 h-3.5 text-sky-600 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
                  Populasi
                </p>
                <p className="text-[12px] font-bold text-slate-800 tabular-nums truncate">
                  {formatPopulation(country.population)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2 px-2.5 py-2 rounded-xl bg-slate-50/90 border border-slate-100 min-w-0">
              <Coins className="w-3.5 h-3.5 text-amber-500 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
                  Mata Uang
                </p>
                <p className="text-[12px] font-bold text-slate-800 truncate">
                  {country.currencyCode} · {country.currencyName}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2 px-2.5 py-2 rounded-xl bg-slate-50/90 border border-slate-100 min-w-0">
              <Languages className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
                  Bahasa
                </p>
                <p className="text-[12px] font-bold text-slate-800 truncate">
                  {country.language}
                </p>
              </div>
            </div>
            <div className={`col-span-2 flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border ${prosperity.badgeBg} ${prosperity.badgeBorder}`}>
              <div className="flex items-center gap-2 min-w-0">
                <TrendingUp className={`w-3.5 h-3.5 shrink-0 ${prosperity.badgeText}`} />
                <div className="min-w-0 leading-tight">
                  <p className={`text-[11.5px] font-extrabold truncate ${prosperity.badgeText}`}>
                    Tingkat kemakmuran: {prosperity.label}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-600 truncate">
                    {prosperity.description}
                  </p>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded-lg bg-white/85 border text-[10px] font-black tabular-nums shrink-0 ${prosperity.badgeBorder} ${prosperity.badgeText}`}>
                T{prosperity.tier}
              </span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="px-4 pb-3.5 flex items-center gap-2">
            {isVisited ? (
              <div className="flex-1 min-h-[44px] px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center gap-2 text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <div className="leading-tight min-w-0 text-left">
                  <span className="block text-[12px] font-extrabold truncate">
                    Sudah Dikunjungi ✓
                  </span>
                  {formattedDate && (
                    <span className="block text-[10px] font-semibold text-emerald-700/80 tabular-nums">
                      {formattedDate}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleStampClick}
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 active:scale-[0.98] text-white text-[13px] font-extrabold shadow-[0_6px_16px_rgba(245,158,11,0.32)] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <Stamp className="w-4 h-4 shrink-0" strokeWidth={2.3} />
                <span className="whitespace-nowrap">Cap Paspor</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenChat}
              className="min-h-[44px] px-3.5 rounded-xl bg-teal-50 hover:bg-teal-100 active:scale-[0.98] border border-teal-200 text-teal-800 text-[12.5px] font-bold flex items-center justify-center gap-1.5 shrink-0 transition-all cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 text-teal-600 shrink-0" strokeWidth={2.2} />
              <span className="whitespace-nowrap">Chat Negara</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
