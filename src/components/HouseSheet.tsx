import { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Clock,
  Crown,
  Diamond,
  Home,
  MapPin,
  Navigation,
  Ruler,
  Sparkles,
  X,
} from 'lucide-react';
import {
  formatRemainingTime,
  getHouseLevelDef,
  getInstantFinishDiamondCost,
  HOUSE_LEVELS,
} from '../data/houseLevels';
import { getHouseTier, type PlayerHouse } from '../utils/playerStorage';
import { formatAreaM2 } from '../utils/polygonArea';
import { HouseModelPreview } from './HouseModelPreview';

interface HouseSheetProps {
  isOpen: boolean;
  house: PlayerHouse | null;
  citizenshipName: string;
  gold: number;
  diamond: number;
  onClose: () => void;
  onFlyToHouse: () => void;
  onStartUpgrade: () => void;
  onInstantFinish: () => void;
}

export function HouseSheet({
  isOpen,
  house,
  citizenshipName,
  gold,
  diamond,
  onClose,
  onFlyToHouse,
  onStartUpgrade,
  onInstantFinish,
}: HouseSheetProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !house || house.buildEndsAt === null) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isOpen, house?.buildEndsAt]);

  if (!isOpen) return null;

  const isBuilding =
    house !== null &&
    house.pendingLevel !== null &&
    house.buildEndsAt !== null &&
    house.buildEndsAt > nowMs;

  const currentDef = house ? getHouseLevelDef(house.level) : null;
  const nextDef = house && house.level < 10 ? HOUSE_LEVELS[house.level] : null;
  const pendingDef =
    isBuilding && house?.pendingLevel ? getHouseLevelDef(house.pendingLevel) : null;

  const remainingMs = isBuilding && house?.buildEndsAt ? Math.max(0, house.buildEndsAt - nowMs) : 0;
  const totalBuildMs =
    isBuilding && house?.buildStartedAt !== null && house?.buildEndsAt !== null
      ? Math.max(1000, house.buildEndsAt - house.buildStartedAt)
      : 1000;
  const buildProgressPct = isBuilding
    ? Math.min(100, Math.max(0, ((totalBuildMs - remainingMs) / totalBuildMs) * 100))
    : 0;
  const diamondCost = isBuilding ? getInstantFinishDiamondCost(remainingMs) : 0;
  const canAffordGold = nextDef ? gold >= nextDef.costGold : false;
  const canAffordDiamond = diamond >= diamondCost;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Rumah Saya"
    >
      <div
        className="absolute inset-0 bg-slate-900/28 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
      />

      <div className="relative w-full max-w-lg max-h-[84dvh] md:mb-4 bg-white rounded-t-3xl md:rounded-3xl shadow-[0_-10px_40px_rgba(15,23,42,0.16)] flex flex-col overflow-hidden animate-sheet-up">
        <div className="flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-200" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 pt-1 pb-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <Home className="w-5 h-5" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <h2 className="text-[18px] font-extrabold tracking-tight text-slate-900 truncate">
                Rumah Saya
              </h2>
              <p className="text-[12px] font-medium text-slate-500 truncate">
                {currentDef
                  ? `Level ${house?.level} dari 10 · ${currentDef.name}`
                  : 'Belum memiliki rumah'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup menu rumah"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="h-px bg-slate-100 shrink-0" />

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4 pb-safe">
          {!house || !currentDef ? (
            /* Empty state — NO cheat hints or finder button! */
            <div className="py-8 px-4 text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                <Home className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-[15.5px] font-extrabold text-slate-900">
                  Kamu belum punya rumah pertama
                </h3>
                <p className="mt-1.5 text-[12.5px] text-slate-500 leading-relaxed max-w-[280px] mx-auto">
                  Zoom peta di negara kewarganegaraanmu ({citizenshipName}), lalu ketuk bangunan yang termasuk 25% terkecil di area sekitar untuk mengklaim rumah pertamamu gratis.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 inline-flex items-center justify-center h-11 px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[13px] font-bold transition-colors cursor-pointer"
              >
                Kembali ke Peta
              </button>
            </div>
          ) : (
            <>
              {/* Model preview matching current level */}
              {(() => {
                const derivedTier = getHouseTier(house.baseAreaM2);
                const tierId = house.tier ?? derivedTier.id;
                const tierLabel = house.tierLabel ?? derivedTier.label;
                const bonusPct =
                  typeof house.incomeBonusPct === 'number'
                    ? house.incomeBonusPct
                    : derivedTier.incomeBonusPct;
                return (
                  <div className="relative rounded-2xl overflow-hidden border border-slate-100 shadow-sm">
                    <HouseModelPreview level={house.level} className="w-full h-40 block" />
                    <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/92 backdrop-blur-sm border border-white text-[11px] font-extrabold text-slate-800 shadow-sm">
                      <span>Level {house.level} dari 10</span>
                    </div>
                    <div
                      className={`absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-black shadow-sm ${
                        tierId === 'sangat_langka'
                          ? 'bg-gradient-to-r from-amber-400 to-yellow-400 text-amber-950'
                          : tierId === 'kecil'
                            ? 'bg-sky-100/95 text-sky-900 border border-sky-200'
                            : 'bg-white/92 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {tierId === 'sangat_langka' && <Sparkles className="w-3 h-3" />}
                      <span>
                        {tierLabel} · +{bonusPct}%
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Name & facts */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[17px] font-extrabold text-slate-900">
                    {currentDef.name}
                  </h3>
                  <button
                    type="button"
                    onClick={onFlyToHouse}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-[12px] font-bold shrink-0 transition-colors cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5 text-teal-600" />
                    Terbang ke Rumah
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                    <MapPin className="w-4 h-4 text-teal-600 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Lokasi
                      </p>
                      <p className="text-[12px] font-bold text-slate-800 truncate">
                        {house.countryName} · {house.cityName}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                    <Ruler className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Luas Dasar & Bonus
                      </p>
                      <p className="text-[12px] font-bold text-slate-800 tabular-nums truncate">
                        {formatAreaM2(house.baseAreaM2)} · +
                        {typeof house.incomeBonusPct === 'number'
                          ? house.incomeBonusPct
                          : getHouseTier(house.baseAreaM2).incomeBonusPct}
                        %
                      </p>
                      {typeof house.percentile === 'number' && (
                        <p className="text-[10px] font-semibold text-teal-700 tabular-nums truncate">
                          {house.percentile}% terkecil di area
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Construction / Upgrade Section */}
              {isBuilding && pendingDef ? (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-extrabold text-amber-950 truncate">
                        Membangun: Lv.{pendingDef.level} {pendingDef.name}
                      </p>
                      <p className="text-[11px] font-semibold text-amber-700 inline-flex items-center gap-1 mt-0.5 tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        Sisa waktu: {formatRemainingTime(remainingMs)}
                      </p>
                    </div>
                    <span className="text-[12px] font-black text-amber-800 tabular-nums shrink-0">
                      {Math.round(buildProgressPct)}%
                    </span>
                  </div>

                  <div className="h-2.5 rounded-full bg-white/90 border border-amber-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-500"
                      style={{ width: `${buildProgressPct}%` }}
                    />
                  </div>

                  <button
                    type="button"
                    disabled={!canAffordDiamond}
                    onClick={onInstantFinish}
                    className={`w-full h-11 rounded-xl text-[13px] font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                      canAffordDiamond
                        ? 'bg-sky-600 hover:bg-sky-700 active:scale-[0.98] text-white shadow-sm cursor-pointer'
                        : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Diamond className="w-4 h-4 shrink-0" />
                    <span>
                      Selesaikan Sekarang ({diamondCost} Diamond)
                    </span>
                  </button>
                  {!canAffordDiamond && (
                    <p className="text-[11px] font-semibold text-amber-800 text-center">
                      Diamond belum cukup (butuh {diamondCost}, kamu punya {diamond}).
                    </p>
                  )}
                </div>
              ) : nextDef ? (
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                        Level Berikutnya
                      </p>
                      <p className="text-[14px] font-extrabold text-slate-900 truncate">
                        Lv.{nextDef.level} · {nextDef.name}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[12.5px] font-extrabold text-amber-700 tabular-nums">
                        {nextDef.costGold} Gold
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {nextDef.durationLabel}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!canAffordGold}
                    onClick={onStartUpgrade}
                    className={`w-full h-11 rounded-xl text-[13px] font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                      canAffordGold
                        ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 active:scale-[0.98] text-white shadow-[0_6px_16px_rgba(245,158,11,0.3)] cursor-pointer'
                        : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <ArrowUpCircle className="w-4 h-4 shrink-0" />
                    <span>
                      {canAffordGold
                        ? `Naik ke Level ${nextDef.level} (${nextDef.costGold} Gold)`
                        : `Kurang ${nextDef.costGold - gold} Gold`}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl bg-gradient-to-r from-amber-50 to-yellow-50 border border-amber-200 p-3.5 flex items-center justify-center gap-2 text-amber-900">
                  <Crown className="w-5 h-5 text-amber-500 shrink-0" />
                  <span className="text-[13px] font-extrabold">
                    Level Maksimal · Istana Terranoova
                  </span>
                </div>
              )}

              {/* Compact 10-level roadmap */}
              <div className="pt-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Daftar 10 Level Rumah
                </p>
                <div className="grid grid-cols-1 divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-white overflow-hidden">
                  {HOUSE_LEVELS.map((lvl) => {
                    const reached = house.level >= lvl.level;
                    const isCurrent = house.level === lvl.level;
                    return (
                      <div
                        key={lvl.level}
                        className={`flex items-center justify-between gap-2 px-3 py-2 text-[12px] ${
                          isCurrent ? 'bg-emerald-50/80' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center shrink-0 tabular-nums ${
                              reached
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {lvl.level}
                          </span>
                          <span
                            className={`truncate ${
                              isCurrent
                                ? 'font-extrabold text-emerald-900'
                                : reached
                                  ? 'font-semibold text-slate-800'
                                  : 'font-medium text-slate-500'
                            }`}
                          >
                            {lvl.name}
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                          {lvl.costGold === 0
                            ? 'Gratis'
                            : `${lvl.costGold} Gold · ${lvl.durationLabel}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
