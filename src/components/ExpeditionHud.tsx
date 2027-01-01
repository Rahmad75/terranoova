import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Navigation,
  NavigationOff,
  Package,
  Truck,
  X,
} from 'lucide-react';
import {
  formatDurationShort,
  formatSignedWalletAmount,
  getExpeditionProgressState,
  type ActiveExpedition,
} from '../data/expedition';

interface ExpeditionHudProps {
  trip: ActiveExpedition | null;
  walletCurrency: string;
  availableOrderCount: number;
  isFollowing: boolean;
  speedMultiplier?: number;
  onCycleSpeed?: () => void;
  onOpenOrderBoard: () => void;
  onToggleFollow: () => void;
  onComplete: () => Promise<void>;
  onOpenFullDetails: () => void;
}

export function ExpeditionHud({
  trip,
  walletCurrency,
  availableOrderCount,
  isFollowing,
  speedMultiplier = 1,
  onCycleSpeed,
  onOpenOrderBoard,
  onToggleFollow,
  onComplete,
  onOpenFullDetails,
}: ExpeditionHudProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isExpanded, setIsExpanded] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [dismissedFinishKey, setDismissedFinishKey] = useState<string | null>(null);

  useEffect(() => {
    if (!trip) {
      setIsExpanded(false);
      return;
    }
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [trip]);

  const pos = trip ? getExpeditionProgressState(trip, nowMs) : null;
  const percent = pos ? Math.min(100, Math.max(0, Math.round(pos.progress * 100))) : 0;
  const finishKey = trip ? `${trip.orderId ?? trip.startedAt}-${trip.durationSec}` : null;
  const showFinishedNotice = Boolean(
    trip && pos?.isFinished && finishKey && dismissedFinishKey !== finishKey,
  );

  const handleCompleteClick = async () => {
    if (!pos?.isFinished || completing) return;
    setCompleting(true);
    try {
      await onComplete();
    } finally {
      setCompleting(false);
    }
  };

  return (
    <>
      {/* Map-side floating buttons (left side, opposite zoom/3D controls) */}
      <div className="fixed left-3 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-2">
        <button
          type="button"
          data-tutorial="expedition-order-btn"
          onClick={onOpenOrderBoard}
          aria-label={
            trip
              ? `Buka perjalanan Ekspedisi aktif (${trip.cargo} ke ${trip.toCity})`
              : `Buka papan Order Ekspedisi (${availableOrderCount} tersedia)`
          }
          className="relative w-11 h-11 rounded-2xl bg-white/95 hover:bg-orange-50 text-orange-700 border border-orange-200/90 shadow-[0_6px_20px_rgba(15,23,42,0.13)] flex flex-col items-center justify-center transition-colors cursor-pointer"
        >
          <Package className="w-4 h-4 shrink-0" strokeWidth={2.3} />
          <span className="text-[9px] font-extrabold leading-none mt-0.5">Order</span>
          {trip ? (
            <span
              aria-hidden="true"
              className="absolute -top-1.5 -right-1.5 w-[19px] h-[19px] rounded-full bg-red-600 text-white flex items-center justify-center border-2 border-white shadow-sm"
            >
              <Truck className="w-2.5 h-2.5" strokeWidth={2.6} />
            </span>
          ) : (
            availableOrderCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-600 text-white text-[10px] font-black leading-none flex items-center justify-center border-2 border-white shadow-sm tabular-nums">
                {availableOrderCount}
              </span>
            )
          )}
        </button>

        {trip && (
          <button
            type="button"
            onClick={onToggleFollow}
            title={isFollowing ? 'Lepas Kamera' : 'Ikuti Truk'}
            aria-label={isFollowing ? 'Lepas Kamera dari truk' : 'Ikuti Truk'}
            aria-pressed={isFollowing}
            className={`w-10 h-10 rounded-full border shadow-[0_6px_20px_rgba(15,23,42,0.14)] flex items-center justify-center transition-colors cursor-pointer ${
              isFollowing
                ? 'bg-orange-600 text-white border-orange-500'
                : 'bg-white/95 text-slate-700 border-white/90 hover:bg-orange-50 hover:text-orange-700'
            }`}
          >
            {isFollowing ? (
              <NavigationOff className="w-4 h-4" strokeWidth={2.3} />
            ) : (
              <Navigation className="w-4 h-4" strokeWidth={2.3} />
            )}
          </button>
        )}
      </div>

      {/* Small dismissible notice when order has arrived (above trip bar) */}
      {showFinishedNotice && trip && (
        <div className="fixed left-3 right-3 bottom-[calc(max(0.5rem,env(safe-area-inset-bottom))+202px)] z-[29] flex justify-center pointer-events-none">
          <div className="pointer-events-auto max-w-lg w-full rounded-2xl bg-emerald-50/97 backdrop-blur-md border border-emerald-300 shadow-[0_6px_20px_rgba(16,185,129,0.2)] px-3 py-2 flex items-center justify-between gap-2 animate-fade-in">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
              <div className="min-w-0">
                <p className="text-[11.5px] font-extrabold text-emerald-950 truncate">
                  Order selesai! Tiba di {trip.toCity}
                </p>
                <p className="text-[10.5px] font-semibold text-emerald-700 truncate tabular-nums">
                  {trip.cargo} · {formatSignedWalletAmount(trip.net, walletCurrency)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={completing}
                onClick={handleCompleteClick}
                className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-extrabold cursor-pointer disabled:opacity-60"
              >
                {completing ? '…' : 'Selesaikan'}
              </button>
              <button
                type="button"
                onClick={() => setDismissedFinishKey(finishKey)}
                aria-label="Tutup pemberitahuan"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-emerald-700 hover:bg-emerald-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slim bottom trip bar positioned strictly above Chat button & OpenFreeMap attribution */}
      {trip && pos && (
        <div className="fixed left-3 right-3 bottom-[calc(max(0.5rem,env(safe-area-inset-bottom))+130px)] z-[28] flex flex-col items-center pointer-events-none">
          <div className="pointer-events-auto w-full max-w-lg rounded-2xl bg-white/96 backdrop-blur-md border border-orange-200/90 shadow-[0_8px_24px_rgba(15,23,42,0.16)] overflow-hidden">
            {/* Expanded detail drawer (toggled on bar tap) */}
            {isExpanded && (
              <div className="px-3 pt-2.5 pb-2 border-b border-slate-100 bg-orange-50/40 space-y-2 animate-fade-in">
                <div className="flex items-center justify-between text-[11px] gap-2">
                  <span className="font-semibold text-slate-700 truncate">
                    {trip.cargo} · {trip.fromCity} → {trip.toCity} ({trip.deliveryKm.toFixed(1)} km)
                  </span>
                  <span className="font-bold text-orange-800 tabular-nums shrink-0">
                    {pos.isFinished ? 'Tiba' : `ETA ${formatDurationShort(pos.remainingMs / 1000)}`}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span
                    className={`font-extrabold tabular-nums ${
                      trip.net < 0 ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    Untung {formatSignedWalletAmount(trip.net, walletCurrency)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {pos.isFinished && (
                      <button
                        type="button"
                        disabled={completing}
                        onClick={handleCompleteClick}
                        className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        {completing ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3" />
                        )}
                        Selesaikan Order
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onOpenFullDetails}
                      className="h-7 px-2.5 rounded-lg bg-white border border-orange-200 text-orange-800 hover:bg-orange-100/70 text-[10.5px] font-bold cursor-pointer"
                    >
                      Panel Ekspedisi
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Always-compact bar (max 64px): tujuan, sisa jarak, sisa waktu, tombol kecepatan */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setIsExpanded((prev) => !prev)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setIsExpanded((prev) => !prev);
                }
              }}
              aria-expanded={isExpanded}
              aria-label={isExpanded ? 'Perkecil bilah perjalanan' : 'Perluas detail perjalanan'}
              className="w-full h-[60px] max-h-[64px] px-2.5 flex flex-col justify-center gap-1.5 text-left hover:bg-slate-50/60 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <div className="w-7 h-7 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0">
                    <Truck className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0 flex flex-col leading-tight">
                    <span className="text-[12px] font-extrabold text-slate-900 truncate">
                      {trip.toCity}
                    </span>
                    <span className="text-[10.5px] font-semibold text-slate-600 truncate tabular-nums">
                      {pos.isFinished
                        ? 'Tiba di tujuan · 0.0 km'
                        : `${pos.remainingKm.toFixed(1)} km · ${formatDurationShort(pos.remainingMs / 1000)}`}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {onCycleSpeed && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCycleSpeed();
                      }}
                      title="Ubah kecepatan tampilan truk"
                      aria-label={`Kecepatan tampilan ${speedMultiplier}x`}
                      className={`h-7 min-w-[36px] px-2 rounded-lg text-[10.5px] font-extrabold tabular-nums border transition-colors cursor-pointer ${
                        speedMultiplier > 1
                          ? 'bg-orange-600 text-white border-orange-500'
                          : 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100'
                      }`}
                    >
                      {speedMultiplier}x
                    </button>
                  )}
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </div>
              </div>

              <div className="w-full h-1.5 rounded-full bg-slate-200/85 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    pos.isFinished
                      ? 'bg-emerald-500'
                      : 'bg-gradient-to-r from-orange-500 to-amber-400'
                  }`}
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
