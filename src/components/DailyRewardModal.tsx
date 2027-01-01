import { useEffect, useState } from 'react';
import { Check, Clock, Gift, Loader2, Sparkles, Wallet, X } from 'lucide-react';
import {
  DAILY_REWARD_DAYS,
  formatTimeUntilNextDay,
  getDailyRewardLocalAmount,
  getDailyRewardStatus,
  type DailyRewardState,
} from '../data/dailyReward';
import { formatWalletAmount } from '../data/jobs';

interface DailyRewardModalProps {
  isOpen: boolean;
  dailyReward: DailyRewardState;
  walletCurrency: string;
  walletAmount: number;
  lastClaimInfo?: { day: number; amount: number; currency: string } | null;
  onClaim: () => Promise<boolean>;
  onClose: () => void;
}

export function DailyRewardModal({
  isOpen,
  dailyReward,
  walletCurrency,
  walletAmount,
  lastClaimInfo = null,
  onClaim,
  onClose,
}: DailyRewardModalProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isClaiming, setIsClaiming] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.clearInterval(timer);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const status = getDailyRewardStatus(dailyReward, nowMs);
  const currency = walletCurrency || 'USD';
  const activeDayAmount = getDailyRewardLocalAmount(status.nextClaimDay, currency);
  const firstSixDays = DAILY_REWARD_DAYS.slice(0, 6);
  const daySeven = DAILY_REWARD_DAYS[6];
  const daySevenAmount = getDailyRewardLocalAmount(daySeven.day, currency);
  const daySevenCompleted = daySeven.day <= status.completedDaysCount;
  const daySevenActive = status.canClaimToday && daySeven.day === status.nextClaimDay;

  const handleClaimClick = async () => {
    if (isClaiming || !status.canClaimToday) return;
    setIsClaiming(true);
    try {
      await onClaim();
      setNowMs(Date.now());
    } finally {
      setIsClaiming(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[58] flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-reward-title"
    >
      <div
        className="w-full max-w-[380px] rounded-3xl bg-white/98 border border-amber-200/80 shadow-[0_18px_48px_rgba(15,23,42,0.18)] overflow-hidden text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 pt-4 pb-3 bg-gradient-to-br from-amber-50 via-white to-emerald-50/70 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Gift className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="daily-reward-title"
                className="text-[16px] font-black tracking-tight text-slate-900 leading-tight"
              >
                Hadiah Login Harian
              </h2>
              <p className="text-[11px] font-semibold text-slate-600 mt-0.5 flex items-center gap-1 truncate">
                <Wallet className="w-3 h-3 text-emerald-600 shrink-0" />
                Masuk Dompet ({currency}), bukan Gold/Diamond
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup papan hadiah harian"
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3">
          {/* Saldo saat ini */}
          <div className="flex items-center justify-between px-3 py-2 rounded-2xl bg-emerald-50/70 border border-emerald-200/70 text-[11.5px]">
            <span className="font-bold text-emerald-900">Saldo Dompet</span>
            <span className="font-black text-emerald-800 tabular-nums">
              {formatWalletAmount(walletAmount, currency)}
            </span>
          </div>

          {/* Grid Hari 1–6 */}
          <div className="grid grid-cols-3 gap-2">
            {firstSixDays.map((item) => {
              const amount = getDailyRewardLocalAmount(item.day, currency);
              const isCompleted = item.day <= status.completedDaysCount;
              const isActiveToday = status.canClaimToday && item.day === status.nextClaimDay;

              return (
                <div
                  key={item.day}
                  className={`relative rounded-2xl border p-2.5 flex flex-col items-center text-center transition-all ${
                    isCompleted
                      ? 'bg-emerald-50 border-emerald-300/90 text-emerald-900'
                      : isActiveToday
                        ? 'bg-gradient-to-b from-amber-50 to-orange-50/70 border-amber-400 ring-2 ring-amber-300/70 shadow-sm text-slate-900'
                        : 'bg-slate-50 border-slate-200/80 text-slate-500 opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-1 text-[10.5px] font-extrabold">
                    <span>{item.label}</span>
                  </div>
                  <div
                    className={`my-1.5 w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-black ${
                      isCompleted
                        ? 'bg-emerald-600 text-white'
                        : isActiveToday
                          ? 'bg-amber-500 text-white shadow-sm'
                          : 'bg-slate-200/90 text-slate-500'
                    }`}
                  >
                    {isCompleted ? <Check className="w-4 h-4 stroke-[3]" /> : item.day}
                  </div>
                  <span
                    className={`text-[11px] font-black tabular-nums leading-tight ${
                      isCompleted
                        ? 'text-emerald-800'
                        : isActiveToday
                          ? 'text-amber-900'
                          : 'text-slate-600'
                    }`}
                  >
                    {formatWalletAmount(amount, currency)}
                  </span>
                  <span
                    className={`mt-1 text-[9.5px] font-bold ${
                      isCompleted
                        ? 'text-emerald-700'
                        : isActiveToday
                          ? 'text-amber-700'
                          : 'text-slate-400'
                    }`}
                  >
                    {isCompleted ? 'Diambil' : isActiveToday ? 'Hari Ini' : 'Pratinjau'}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Hari 7 — Hadiah Besar */}
          <div
            className={`rounded-2xl border px-3.5 py-3 flex items-center justify-between gap-3 transition-all ${
              daySevenCompleted
                ? 'bg-emerald-50 border-emerald-300/90 text-emerald-900'
                : daySevenActive
                  ? 'bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 border-amber-400 ring-2 ring-amber-300/70 shadow-sm text-slate-900'
                  : 'bg-slate-50 border-slate-200/80 text-slate-500 opacity-65'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  daySevenCompleted
                    ? 'bg-emerald-600 text-white'
                    : daySevenActive
                      ? 'bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-sm'
                      : 'bg-slate-200/90 text-slate-500'
                }`}
              >
                {daySevenCompleted ? (
                  <Check className="w-5 h-5 stroke-[3]" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[12.5px] font-black leading-tight">
                  Hari 7 · Bonus Siklus
                </p>
                <p
                  className={`text-[10.5px] font-bold mt-0.5 ${
                    daySevenCompleted
                      ? 'text-emerald-700'
                      : daySevenActive
                        ? 'text-amber-700'
                        : 'text-slate-400'
                  }`}
                >
                  {daySevenCompleted
                    ? 'Sudah diambil · Besok ulang Hari 1'
                    : daySevenActive
                      ? 'Siap diambil hari ini!'
                      : 'Pratinjau hadiah puncak'}
                </p>
              </div>
            </div>
            <span
              className={`text-[13px] font-black tabular-nums shrink-0 ${
                daySevenCompleted
                  ? 'text-emerald-800'
                  : daySevenActive
                    ? 'text-amber-900'
                    : 'text-slate-600'
              }`}
            >
              {formatWalletAmount(daySevenAmount, currency)}
            </span>
          </div>

          {/* Info pasca klaim / status hari ini */}
          {!status.canClaimToday ? (
            <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200 px-3 py-2.5 text-[11.5px] space-y-1">
              {lastClaimInfo ? (
                <p className="font-extrabold text-emerald-900">
                  Hari {lastClaimInfo.day} berhasil! +
                  {formatWalletAmount(lastClaimInfo.amount, lastClaimInfo.currency)} masuk Dompet.
                </p>
              ) : (
                <p className="font-extrabold text-emerald-900">
                  Hadiah hari ini sudah diambil.
                </p>
              )}
              {status.cycleCompletedToday && (
                <p className="font-bold text-amber-800">
                  Siklus 7 hari selesai! Besok mulai lagi dari Hari 1.
                </p>
              )}
              <p className="font-semibold text-emerald-800 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Hadiah berikutnya tersedia besok pukul 00:00 (dalam{' '}
                  {formatTimeUntilNextDay(status.remainingUntilNextMs)}).
                </span>
              </p>
            </div>
          ) : (
            <p className="text-[10.5px] font-semibold text-slate-500 text-center leading-snug">
              Bolos tidak menghanguskan siklus — progres tetap lanjut dari hari berikutnya yang belum diambil.
            </p>
          )}

          {/* Action Buttons */}
          {status.canClaimToday ? (
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={onClose}
                className="h-11 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[12.5px] font-extrabold transition-colors cursor-pointer"
              >
                Nanti
              </button>
              <button
                type="button"
                disabled={isClaiming}
                onClick={handleClaimClick}
                className="flex-1 h-11 px-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 disabled:opacity-60 text-white text-[13px] font-black shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.99]"
              >
                {isClaiming ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Mengambil…</span>
                  </>
                ) : (
                  <>
                    <Gift className="w-4 h-4" />
                    <span className="truncate">
                      Ambil · {formatWalletAmount(activeDayAmount, currency)}
                    </span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full h-11 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-[13px] font-extrabold transition-colors cursor-pointer"
            >
              Tutup
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
