import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Navigation,
  NavigationOff,
  Truck,
} from 'lucide-react';
import {
  formatDurationShort,
  getExpeditionProgressState,
  type ActiveExpedition,
} from '../data/expedition';

interface ExpeditionHudProps {
  trip: ActiveExpedition | null;
  isFollowing: boolean;
  onToggleFollow: () => void;
  onOpenSheet: () => void;
  onComplete: () => Promise<void>;
}

export function ExpeditionHud({
  trip,
  isFollowing,
  onToggleFollow,
  onOpenSheet,
  onComplete,
}: ExpeditionHudProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [completing, setCompleting] = useState(false);

  useEffect(() => {
    if (!trip) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [trip]);

  if (!trip) return null;

  const pos = getExpeditionProgressState(trip, nowMs);
  const percent = Math.min(100, Math.max(0, Math.round(pos.progress * 100)));

  const handleCompleteClick = async () => {
    if (!pos.isFinished || completing) return;
    setCompleting(true);
    try {
      await onComplete();
    } finally {
      setCompleting(false);
    }
  };

  return (
    <div className="fixed left-3 right-3 bottom-[84px] z-20 flex justify-center pointer-events-none">
      <div className="pointer-events-auto w-full max-w-lg rounded-2xl bg-white/95 backdrop-blur-md border border-orange-200/90 shadow-[0_6px_22px_rgba(15,23,42,0.14)] px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onOpenSheet}
            className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[12px] font-extrabold text-slate-900 truncate">
                {trip.cargo} → {trip.toCity}
              </p>
              <p className="text-[10.5px] font-semibold text-slate-600 tabular-nums truncate">
                {pos.isFinished
                  ? 'Sudah tiba di tujuan!'
                  : `Sisa ${pos.remainingKm.toFixed(1)} km · tiba ${formatDurationShort(pos.remainingMs / 1000)}`}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            {pos.isFinished ? (
              <button
                type="button"
                disabled={completing}
                onClick={handleCompleteClick}
                className="h-8 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1 shadow-sm cursor-pointer disabled:opacity-60"
              >
                {completing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                Selesaikan Order
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleFollow}
                className={`h-8 px-2.5 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1 border transition-colors cursor-pointer ${
                  isFollowing
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-orange-50 hover:bg-orange-100 text-orange-800 border-orange-200'
                }`}
              >
                {isFollowing ? (
                  <>
                    <NavigationOff className="w-3.5 h-3.5" />
                    Lepas Kamera
                  </>
                ) : (
                  <>
                    <Navigation className="w-3.5 h-3.5" />
                    Ikuti Truk
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        <div className="mt-2 h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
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
  );
}
