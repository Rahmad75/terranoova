import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ChevronRight,
  Clock,
  GraduationCap,
  Home,
  IdCard,
  Loader2,
  Lock,
  Sparkles,
  TrendingUp,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { ALL_COUNTRIES } from '../data/countries';
import {
  getLiveLockReason,
  type ActiveActivityInfo,
} from '../data/activeActivity';
import { formatLessonCooldown, getEducationBonusPct, type EducationLevel, type StudyingLevel } from '../data/education';
import {
  formatShiftCountdown,
  formatWalletAmount,
  getGlobalShiftStage,
  getSortedJobOffers,
  getTotalCompletedShifts,
  HOUSE_BONUS_CAP_PCT,
  JOB_BY_ID,
  SHIFT_XP_REWARD,
  type ActiveShift,
  type CalculatedJobOffer,
  type JobId,
  type JobSkillsMap,
} from '../data/jobs';
import type { PlayerHouse, PlayerKtp } from '../utils/playerStorage';

interface JobsSheetProps {
  isOpen: boolean;
  ktp: PlayerKtp | null;
  house: PlayerHouse | null;
  educationLevel: EducationLevel;
  walletCurrency: string;
  walletAmount: number;
  activeShift: ActiveShift | null;
  jobSkills: JobSkillsMap;
  playerStatus?: { energy: number; mood: number };
  onClose: () => void;
  onStartShift: (offer: CalculatedJobOffer) => Promise<void>;
  onClaimShift: (shiftId: string) => Promise<void>;
  onCancelShift?: () => Promise<void>;
  onRequestKtp: () => void;
  onOpenExpedition?: () => void;
  hasActiveExpedition?: boolean;
  blockingActivity?: ActiveActivityInfo | null;
  studyCooldown?: { level: StudyingLevel; cooldownEndsAt: number } | null;
}

export function JobsSheet({
  isOpen,
  ktp,
  house,
  educationLevel,
  walletCurrency,
  walletAmount,
  activeShift,
  jobSkills,
  playerStatus,
  onClose,
  onStartShift,
  onClaimShift,
  onCancelShift,
  onRequestKtp,
  onOpenExpedition,
  hasActiveExpedition = false,
  blockingActivity = null,
  studyCooldown = null,
}: JobsSheetProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [startingJobId, setStartingJobId] = useState<JobId | null>(null);
  const [isClaiming, setIsClaiming] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const claimingRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) {
      setConfirmCancel(false);
      return;
    }
    if (!activeShift && !blockingActivity && !studyCooldown) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [
    isOpen,
    activeShift?.shiftId,
    activeShift?.endsAt,
    blockingActivity?.kind,
    blockingActivity?.endsAt,
    blockingActivity?.studyPhase,
    studyCooldown?.cooldownEndsAt,
  ]);

  const citizenCountry = useMemo(() => {
    if (!ktp) return null;
    return ALL_COUNTRIES.find((c) => c.code === ktp.countryCode.toUpperCase()) ?? null;
  }, [ktp]);

  const effectiveCurrency = (walletCurrency || citizenCountry?.currencyCode || 'USD').toUpperCase();
  const educationBonusPct = getEducationBonusPct(educationLevel);

  const shiftStage = useMemo(() => {
    return getGlobalShiftStage(getTotalCompletedShifts(jobSkills));
  }, [jobSkills]);

  const sortedOffers = useMemo(() => {
    return getSortedJobOffers({
      countryCode: ktp?.countryCode ?? '',
      currencyCode: effectiveCurrency,
      jobSkills,
      house,
      educationLevel,
      playerStatus,
    });
  }, [
    ktp?.countryCode,
    effectiveCurrency,
    jobSkills,
    house,
    educationLevel,
    playerStatus?.energy,
    playerStatus?.mood,
  ]);

  if (!isOpen) return null;

  const activeJob = activeShift ? JOB_BY_ID[activeShift.jobId] : null;
  const remainingMs = activeShift ? Math.max(0, activeShift.endsAt - nowMs) : 0;
  const totalMs = activeShift
    ? Math.max(1000, activeShift.endsAt - activeShift.startedAt)
    : 1000;
  const progressPct = activeShift
    ? Math.min(100, Math.max(0, ((totalMs - remainingMs) / totalMs) * 100))
    : 0;
  const shiftFinished = Boolean(activeShift && nowMs >= activeShift.endsAt);

  const handleStart = async (offer: CalculatedJobOffer) => {
    if (!ktp || activeShift || blockingActivity || startingJobId) return;
    setStartingJobId(offer.job.id);
    try {
      await onStartShift(offer);
    } finally {
      setStartingJobId(null);
    }
  };

  const handleCancelShift = async () => {
    if (!activeShift || !onCancelShift || isCancelling) return;
    setIsCancelling(true);
    try {
      await onCancelShift();
      setConfirmCancel(false);
    } finally {
      setIsCancelling(false);
    }
  };

  const liveBlockingReason =
    blockingActivity && !activeShift
      ? getLiveLockReason(blockingActivity, nowMs, 'work')
      : null;
  const studyCooldownRemainingMs =
    studyCooldown ? Math.max(0, studyCooldown.cooldownEndsAt - nowMs) : 0;

  const handleClaim = async () => {
    if (!activeShift || !shiftFinished || claimingRef.current || isClaiming) return;
    claimingRef.current = true;
    setIsClaiming(true);
    try {
      await onClaimShift(activeShift.shiftId);
    } finally {
      claimingRef.current = false;
      setIsClaiming(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Halaman Kerja"
    >
      <div
        className="absolute inset-0 bg-slate-900/28 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
      />

      <div className="relative w-full max-w-lg max-h-[88dvh] md:mb-4 bg-white rounded-t-3xl md:rounded-3xl shadow-[0_-10px_40px_rgba(15,23,42,0.16)] flex flex-col overflow-hidden animate-sheet-up">
        <div className="flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-200" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 pt-1 pb-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Briefcase className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[18px] font-extrabold tracking-tight text-slate-900 truncate">
                Kerja
              </h2>
              <p className="text-[11.5px] font-semibold text-slate-500 truncate">
                Pendidikan {educationLevel} (+{educationBonusPct}%) · +{SHIFT_XP_REWARD} XP per shift
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup halaman kerja"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!ktp ? (
          <div className="px-5 py-10 text-center pb-safe">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mb-3">
              <IdCard className="w-7 h-7" />
            </div>
            <h3 className="text-[16px] font-extrabold text-slate-900">
              Buat KTP Terlebih Dahulu
            </h3>
            <p className="mt-1.5 text-[12.5px] text-slate-600 leading-relaxed max-w-[290px] mx-auto">
              Kamu perlu memiliki KTP Terranoova supaya dompet mata uang negara dan daftar pekerjaan unggulan negaramu aktif.
            </p>
            <button
              type="button"
              onClick={onRequestKtp}
              className="mt-5 inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[13px] font-bold shadow-sm transition-colors cursor-pointer"
            >
              <IdCard className="w-4 h-4" />
              Urus KTP Sekarang
            </button>
          </div>
        ) : (
          <>
            {/* Wallet & citizenship summary */}
            <div className="px-4 pb-3 shrink-0">
              <div className="rounded-2xl bg-gradient-to-br from-emerald-50 via-teal-50 to-sky-50 border border-emerald-200/75 p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Wallet className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-bold uppercase tracking-wide text-emerald-700">
                      Dompet {citizenCountry?.name ?? ktp.countryCode}
                    </p>
                    <p className="text-[16px] font-black text-emerald-950 tabular-nums truncate">
                      {formatWalletAmount(walletAmount, effectiveCurrency)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/90 border border-emerald-200/80 text-[10.5px] font-bold text-slate-700">
                    <GraduationCap className="w-3 h-3 text-teal-600" />
                    {educationLevel} +{educationBonusPct}%
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500">
                    Terpisah dari Gold
                  </span>
                </div>
              </div>

              <p className="mt-2 px-1 text-[11px] font-semibold text-slate-600 flex items-center gap-1.5 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span>
                  Shift ke-{shiftStage.nextShiftNumber} · tahap {shiftStage.durationMin} menit
                  {shiftStage.nextStageAtShift !== null && shiftStage.nextDurationMin !== null
                    ? ` · naik ke ${shiftStage.nextDurationMin} menit di shift ke-${shiftStage.nextStageAtShift}`
                    : ''}
                </span>
              </p>

              {onOpenExpedition && (
                <button
                  type="button"
                  onClick={onOpenExpedition}
                  className="mt-2.5 w-full rounded-2xl bg-gradient-to-r from-orange-50 to-amber-50 hover:from-orange-100/90 hover:to-amber-100/90 border border-orange-200/90 px-3 py-2.5 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-red-600 text-white flex items-center justify-center shrink-0">
                      <Truck className="w-4.5 h-4.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[13px] font-extrabold text-slate-900 flex items-center gap-1.5">
                        <span>Ekspedisi</span>
                        {hasActiveExpedition && (
                          <span className="px-1.5 py-0.5 rounded-md bg-orange-600 text-white text-[9.5px] font-bold leading-none">
                            Aktif
                          </span>
                        )}
                      </p>
                      <p className="text-[10.5px] font-semibold text-orange-800/90 truncate">
                        Profesi khusus · order logistik peta asli
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4.5 h-4.5 text-orange-600 shrink-0" />
                </button>
              )}
              {liveBlockingReason ? (
                <div className="mt-2.5 rounded-2xl bg-amber-50 border border-amber-300 px-3 py-2.5 flex items-start gap-2 text-amber-900">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-[11.5px] font-bold leading-snug">
                    {blockingActivity?.kind === 'study' &&
                    (blockingActivity.studyPhase === 'quiz_ready' ||
                      blockingActivity.studyPhase === 'quiz_active')
                      ? liveBlockingReason
                      : `Shift Kerja terkunci. ${liveBlockingReason}`}
                  </p>
                </div>
              ) : studyCooldown && studyCooldownRemainingMs > 0 && !activeShift ? (
                <div className="mt-2.5 rounded-2xl bg-sky-50 border border-sky-200 px-3 py-2 flex items-start gap-2 text-sky-900">
                  <Clock className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                  <p className="text-[11px] font-semibold leading-snug tabular-nums">
                    Sedang jeda kuis {studyCooldown.level} ({formatLessonCooldown(studyCooldownRemainingMs)}) — tidak terkunci, kamu bebas memulai shift Kerja.
                  </p>
                </div>
              ) : null}
            </div>

            {/* Active Shift Card */}
            {activeShift && activeJob && (
              <div className="px-4 pb-3 shrink-0">
                <div
                  className={`rounded-2xl border p-3.5 transition-colors ${
                    shiftFinished
                      ? 'bg-emerald-50 border-emerald-300 shadow-[0_6px_20px_rgba(16,185,129,0.14)]'
                      : 'bg-amber-50/80 border-amber-200/90'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center text-[22px] shrink-0">
                        {activeJob.emoji}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-extrabold uppercase tracking-wide text-slate-600">
                          {shiftFinished ? 'Shift Selesai!' : 'Sedang Bekerja'}
                        </p>
                        <p className="text-[14.5px] font-extrabold text-slate-900 truncate">
                          {activeJob.name}
                        </p>
                        <p className="text-[11.5px] font-bold text-emerald-700 tabular-nums">
                          Gaji: {formatWalletAmount(activeShift.expectedPay, effectiveCurrency)} · +{SHIFT_XP_REWARD} XP
                        </p>
                      </div>
                    </div>

                    <div
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[13px] font-black tabular-nums shrink-0 ${
                        shiftFinished
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white border border-amber-300 text-amber-800'
                      }`}
                    >
                      {shiftFinished ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      {shiftFinished ? '00:00' : formatShiftCountdown(remainingMs)}
                    </div>
                  </div>

                  <div className="mt-2.5 h-2 rounded-full bg-white/90 border border-slate-200/70 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        shiftFinished
                          ? 'bg-emerald-500'
                          : 'bg-gradient-to-r from-amber-400 to-teal-500'
                      }`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleClaim}
                    disabled={!shiftFinished || isClaiming}
                    className={`mt-3 w-full h-11 rounded-xl text-[13px] font-extrabold inline-flex items-center justify-center gap-2 transition-all ${
                      shiftFinished && !isClaiming
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm cursor-pointer active:scale-[0.99]'
                        : 'bg-slate-200/80 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {isClaiming ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Mengambil gaji…
                      </>
                    ) : shiftFinished ? (
                      <>
                        <Sparkles className="w-4 h-4" />
                        Ambil Gaji ({formatWalletAmount(activeShift.expectedPay, effectiveCurrency)})
                      </>
                    ) : (
                      <>
                        <Clock className="w-4 h-4" />
                        Ambil Gaji ({formatShiftCountdown(remainingMs)})
                      </>
                    )}
                  </button>

                  {onCancelShift && !shiftFinished && (
                    <div className="mt-2">
                      {!confirmCancel ? (
                        <button
                          type="button"
                          onClick={() => setConfirmCancel(true)}
                          className="w-full h-9 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11.5px] font-bold cursor-pointer"
                        >
                          Batalkan Shift
                        </button>
                      ) : (
                        <div className="rounded-xl bg-rose-50 border border-rose-300 p-2.5 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-rose-800 leading-tight">
                            Yakin batal? Tidak dapat gaji, XP, dan energi yang terpakai tidak kembali.
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmCancel(false)}
                              className="h-8 px-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                            >
                              Tidak
                            </button>
                            <button
                              type="button"
                              disabled={isCancelling}
                              onClick={handleCancelShift}
                              className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                            >
                              {isCancelling ? '…' : 'Batalkan'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="h-px bg-slate-100 shrink-0" />

            {/* Sort hint */}
            <div className="px-4 py-2 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                <TrendingUp className="w-3.5 h-3.5 text-teal-600" />
                Diurutkan dari gaji per menit terbesar
              </span>
              <span className="text-[10.5px] font-semibold text-slate-500">
                {sortedOffers.length} pekerjaan
              </span>
            </div>

            {/* Job cards list */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 space-y-2.5 pb-safe">
              {sortedOffers.map((offer, offerIdx) => {
                const isStartingThis = startingJobId === offer.job.id;
                const isLocked = offer.isLocked;
                const isBlockedByOther = Boolean(liveBlockingReason) && !activeShift;
                const isDisabled =
                  isLocked || Boolean(activeShift) || isBlockedByOther || startingJobId !== null;
                const isActiveThis = activeShift?.jobId === offer.job.id;

                return (
                  <article
                    key={offer.job.id}
                    className={`rounded-2xl border p-3 transition-colors ${
                      isLocked
                        ? 'bg-slate-50/90 border-slate-200/80 opacity-75'
                        : offer.isFeaturedCountryJob
                          ? 'bg-emerald-50/40 border-emerald-200'
                          : 'bg-white border-slate-200/90'
                    }`}
                  >
                    {/* Card top row */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`w-11 h-11 rounded-xl border flex items-center justify-center text-[24px] shrink-0 ${
                            isLocked
                              ? 'bg-slate-100 border-slate-200 grayscale'
                              : 'bg-slate-50 border-slate-200/80'
                          }`}
                        >
                          {offer.job.emoji}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3
                              className={`text-[14px] font-extrabold leading-tight ${
                                isLocked ? 'text-slate-500' : 'text-slate-900'
                              }`}
                            >
                              {offer.job.name}
                            </h3>
                            {isLocked ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-200 text-slate-600 text-[9.5px] font-bold leading-none">
                                <Lock className="w-2.5 h-2.5" />
                                Butuh ijazah {offer.job.requiredEducation}
                              </span>
                            ) : (
                              offer.isFeaturedCountryJob && (
                                <span className="px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-[9.5px] font-bold leading-none">
                                  Unggulan {ktp.countryCode}
                                </span>
                              )
                            )}
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 flex-wrap text-[10.5px] font-bold">
                            <span
                              className={`px-1.5 py-0.5 rounded-md border tabular-nums ${
                                isLocked
                                  ? 'bg-slate-100 border-slate-200 text-slate-500'
                                  : 'bg-sky-50 border-sky-200/80 text-sky-800'
                              }`}
                            >
                              Karier Lv.{offer.careerLevel}
                            </span>
                            <span className="text-slate-500 tabular-nums">
                              {offer.totalShift} shift
                              {offer.nextLevelAt !== null
                                ? ` · Lv.${offer.careerLevel + 1} di ${offer.nextLevelAt}`
                                : ' · Maks'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-extrabold tabular-nums shrink-0">
                        <Clock className="w-3 h-3 text-slate-500" />
                        {offer.durationMin} mnt
                      </div>
                    </div>

                    {/* Multipliers breakdown */}
                    <div className="mt-2.5 rounded-xl bg-slate-50/90 border border-slate-100 p-2.5">
                      <div className="flex items-center justify-between text-[11px] mb-1.5">
                        <span className="font-semibold text-slate-500">Upah dasar</span>
                        <span className="font-bold text-slate-800 tabular-nums">
                          {formatWalletAmount(offer.basePay, offer.currencyCode)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px]">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Skill Lv.{offer.careerLevel}</span>
                          <span
                            className={`font-bold tabular-nums ${
                              offer.skillPct > 0 ? 'text-sky-700' : 'text-slate-500'
                            }`}
                          >
                            +{offer.skillPct}%
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Bonus pendidikan {educationLevel}</span>
                          <span
                            className={`font-bold tabular-nums ${
                              offer.educationPct > 0 ? 'text-teal-700' : 'text-slate-500'
                            }`}
                          >
                            +{offer.educationPct}%
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Negara</span>
                          <span
                            className={`font-bold tabular-nums ${
                              offer.countryBonusPct > 0 ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            +{offer.countryBonusPct}%
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-slate-500 inline-flex items-center gap-0.5 truncate">
                            <Home className="w-2.5 h-2.5 shrink-0" />
                            Rumah
                          </span>
                          <span
                            className={`font-bold tabular-nums ${
                              offer.houseBonusPct > 0 ? 'text-amber-700' : 'text-slate-500'
                            }`}
                            title={`Maksimal +${HOUSE_BONUS_CAP_PCT}% untuk gaji kerja`}
                          >
                            +{offer.houseBonusPct}%
                          </span>
                        </div>
                      </div>

                      {(offer.moodBonusPct > 0 || offer.lowEnergyPenaltyApplied) && (
                        <div className="mt-1.5 pt-1.5 border-t border-slate-200/70 space-y-1 text-[10.5px]">
                          {offer.moodBonusPct > 0 && (
                            <div className="flex items-center justify-between text-emerald-700 font-bold">
                              <span>Mood Semangat +{offer.moodBonusPct}%</span>
                              <span className="tabular-nums">+{offer.moodBonusPct}%</span>
                            </div>
                          )}
                          {offer.lowEnergyPenaltyApplied && (
                            <div className="flex items-center justify-between text-rose-700 font-bold">
                              <span>Energi rendah: upah separuh</span>
                              <span className="tabular-nums">×0,5</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Pay & Start button */}
                    <div className="mt-2.5 flex items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          Perkiraan gaji (+{offer.totalBonusPct}%)
                        </p>
                        <p
                          className={`text-[15px] font-black tabular-nums leading-tight truncate ${
                            isLocked ? 'text-slate-500' : 'text-emerald-700'
                          }`}
                        >
                          {formatWalletAmount(offer.finalPay, offer.currencyCode)}
                        </p>
                        <p className="text-[10.5px] font-bold text-slate-500 tabular-nums">
                          {formatWalletAmount(offer.payPerMinute, offer.currencyCode)}/menit
                        </p>
                      </div>

                      <button
                        type="button"
                        data-tutorial={offerIdx === 0 && !isLocked ? 'job-start-btn' : undefined}
                        onClick={() => handleStart(offer)}
                        disabled={isDisabled}
                        className={`h-10 px-3.5 rounded-xl text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 transition-all ${
                          isLocked || isBlockedByOther
                            ? 'bg-slate-200/90 text-slate-500 cursor-not-allowed'
                            : isActiveThis
                              ? 'bg-amber-100 text-amber-800 border border-amber-300 cursor-not-allowed'
                              : isDisabled
                                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                : 'bg-teal-600 hover:bg-teal-700 text-white shadow-sm cursor-pointer active:scale-[0.98]'
                        }`}
                      >
                        {isLocked || isBlockedByOther ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            Terkunci
                          </>
                        ) : isStartingThis ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Mulai…
                          </>
                        ) : isActiveThis ? (
                          'Berjalan'
                        ) : (
                          'Mulai Shift'
                        )}
                      </button>
                    </div>
                    {isBlockedByOther && !isLocked && (
                      <p className="mt-1.5 text-[10.5px] font-bold text-amber-700">
                        {liveBlockingReason}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
