import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  IdCard,
  Loader2,
  Lock,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { ALL_COUNTRIES } from '../data/countries';
import {
  getLiveLockReason,
  type ActiveActivityInfo,
} from '../data/activeActivity';
import {
  buildAlmamaterName,
  computeStudyProgress,
  EDUCATION_LEVELS,
  EDUCATION_MAJORS,
  formatLessonCooldown,
  formatStudyEta,
  generateLessonQuiz,
  getEducationBonusPct,
  getEducationCostLocal,
  getEducationMajorLabel,
  getNextEducationLevelDef,
  hasEducationAtLeast,
  STUDY_LEVEL_CONFIG,
  type EducationMajorId,
  type EducationState,
  type QuizQuestion,
  type StudyingLevel,
} from '../data/education';
import { formatWalletAmount, getCurrencyFactor, SMP_JOBS } from '../data/jobs';
import type { PlayerKtp } from '../utils/playerStorage';

interface BelajarSheetProps {
  isOpen: boolean;
  ktp: PlayerKtp | null;
  education: EducationState;
  walletAmount: number;
  walletCurrency: string;
  onClose: () => void;
  onEnroll: (level: StudyingLevel, major?: EducationMajorId) => Promise<void>;
  onSubmitLesson: (level: StudyingLevel, pointsEarned: number) => Promise<boolean>;
  onClaimDiploma: (level: StudyingLevel) => Promise<void>;
  onCancelStudy?: () => Promise<void>;
  onQuizActiveChange?: (active: boolean) => void;
  onRequestKtp: () => void;
  blockingActivity?: ActiveActivityInfo | null;
}

export function BelajarSheet({
  isOpen,
  ktp,
  education,
  walletAmount,
  walletCurrency,
  onClose,
  onEnroll,
  onSubmitLesson,
  onClaimDiploma,
  onCancelStudy,
  onQuizActiveChange,
  onRequestKtp,
  blockingActivity = null,
}: BelajarSheetProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyLevel, setBusyLevel] = useState<StudyingLevel | null>(null);
  const enrollingRef = useRef(false);
  const [claimingDiploma, setClaimingDiploma] = useState(false);
  const claimingRef = useRef(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [selectedMajor, setSelectedMajor] = useState<EducationMajorId | null>(null);

  // Quiz state
  const [quizLevel, setQuizLevel] = useState<StudyingLevel | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const [quizSavedPoints, setQuizSavedPoints] = useState<number | null>(null);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setQuizLevel(null);
      setQuizQuestions([]);
      setQuizFinished(false);
      setQuizSavedPoints(null);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    const active = Boolean(isOpen && quizLevel && !quizFinished);
    onQuizActiveChange?.(active);
    return () => {
      if (active) onQuizActiveChange?.(false);
    };
  }, [isOpen, quizLevel, quizFinished, onQuizActiveChange]);

  useEffect(() => {
    if (!isOpen) {
      setConfirmCancel(false);
      return;
    }
    if (!education.studyingLevel && !blockingActivity) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, education.studyingLevel, education.studyStartedAt, education.lastLessonAt, blockingActivity?.kind, blockingActivity?.endsAt]);

  const citizenCountry = useMemo(() => {
    if (!ktp) return null;
    return ALL_COUNTRIES.find((c) => c.code === ktp.countryCode.toUpperCase()) ?? null;
  }, [ktp]);

  const effectiveCurrency = (walletCurrency || citizenCountry?.currencyCode || 'USD').toUpperCase();
  const currencyFactor = useMemo(
    () => getCurrencyFactor(effectiveCurrency),
    [effectiveCurrency],
  );

  const studyProgress = useMemo(() => {
    return computeStudyProgress(education, nowMs);
  }, [education, nowMs]);

  const almamaterPreview = useMemo(
    () => buildAlmamaterName(citizenCountry),
    [citizenCountry],
  );

  if (!isOpen) return null;

  const currentBonusPct = getEducationBonusPct(education.educationLevel);
  const nextLevelDef = getNextEducationLevelDef(education.educationLevel);
  const currentMajorLabel = getEducationMajorLabel(education.educationMajor);

  const summaryParts: string[] = [education.educationLevel];
  if (currentMajorLabel) summaryParts.push(currentMajorLabel);
  if (education.almamater) summaryParts.push(`alumni ${education.almamater}`);

  const handleEnrollClick = async (level: StudyingLevel, costLocal: number) => {
    if (enrollingRef.current || busyLevel || education.studyingLevel) return;
    if (walletAmount < costLocal) return;
    if (level === 'S1' && !education.educationMajor && !selectedMajor) return;

    enrollingRef.current = true;
    setBusyLevel(level);
    try {
      await onEnroll(level, level === 'S1' ? (education.educationMajor ?? selectedMajor ?? undefined) : undefined);
    } finally {
      enrollingRef.current = false;
      setBusyLevel(null);
    }
  };

  const handleClaimClick = async (level: StudyingLevel) => {
    if (claimingRef.current || claimingDiploma) return;
    claimingRef.current = true;
    setClaimingDiploma(true);
    try {
      await onClaimDiploma(level);
    } finally {
      claimingRef.current = false;
      setClaimingDiploma(false);
    }
  };

  const handleStartQuiz = (level: StudyingLevel) => {
    if (
      !studyProgress ||
      studyProgress.cooldownRemainingMs > 0 ||
      studyProgress.canGraduate ||
      blockingActivity
    ) {
      return;
    }
    setQuizLevel(level);
    setQuizQuestions(generateLessonQuiz(citizenCountry));
    setQuizIndex(0);
    setSelectedOption(null);
    setCorrectCount(0);
    setQuizFinished(false);
    setQuizSavedPoints(null);
  };

  const handleSelectAnswer = (optionIdx: number) => {
    if (selectedOption !== null || quizFinished) return;
    const currentQ = quizQuestions[quizIndex];
    if (!currentQ) return;
    setSelectedOption(optionIdx);
    if (optionIdx === currentQ.correctIndex) {
      setCorrectCount((c) => c + 1);
    }
  };

  const handleNextQuestion = async () => {
    if (selectedOption === null || !quizLevel) return;
    const isLast = quizIndex >= quizQuestions.length - 1;
    if (!isLast) {
      setQuizIndex((idx) => idx + 1);
      setSelectedOption(null);
      return;
    }

    const pointsPerCorrect = STUDY_LEVEL_CONFIG[quizLevel].lessonPointsPerCorrect;
    const earnedPoints = correctCount * pointsPerCorrect;

    setSubmittingQuiz(true);
    try {
      const ok = await onSubmitLesson(quizLevel, earnedPoints);
      setQuizSavedPoints(ok ? earnedPoints : 0);
      setQuizFinished(true);
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const currentQuestion = quizQuestions[quizIndex] ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Halaman Belajar"
    >
      <div
        className="absolute inset-0 bg-slate-900/28 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
      />

      <div
        data-tutorial="belajar-panel"
        className="relative w-full max-w-lg max-h-[88dvh] md:mb-4 bg-white rounded-t-3xl md:rounded-3xl shadow-[0_-10px_40px_rgba(15,23,42,0.16)] flex flex-col overflow-hidden animate-sheet-up"
      >
        <div className="flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-200" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 pt-1 pb-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <GraduationCap className="w-5.5 h-5.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[18px] font-extrabold tracking-tight text-slate-900 truncate">
                Belajar
              </h2>
              <p className="text-[11.5px] font-semibold text-slate-500 truncate">
                Sekolah lebih tinggi, pekerjaan lebih baik, gaji lebih besar
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup halaman Belajar"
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
              Kamu perlu memiliki KTP Terranoova sebelum bisa mendaftar sekolah dan mengikuti pelajaran.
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
        ) : quizLevel ? (
          /* In-sheet Lesson Quiz View */
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-5 pb-safe">
            {quizFinished ? (
              <div className="rounded-2xl bg-gradient-to-br from-emerald-50 via-teal-50 to-sky-50 border border-emerald-200 p-5 text-center mt-1">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-600 text-white flex items-center justify-center mb-3 shadow-sm">
                  <Award className="w-7 h-7" />
                </div>
                <h3 className="text-[17px] font-extrabold text-emerald-950">
                  Pelajaran Selesai!
                </h3>
                <p className="mt-1 text-[13px] font-bold text-emerald-800 tabular-nums">
                  Skor: {correctCount}/{quizQuestions.length} benar
                </p>
                <div className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border border-emerald-200 text-emerald-700 text-[13.5px] font-black tabular-nums">
                  <Sparkles className="w-4 h-4" />
                  +{quizSavedPoints ?? 0} poin belajar
                </div>
                <p className="mt-3 text-[11.5px] font-medium text-slate-600">
                  Kuis berikutnya bisa diikuti lagi setelah jeda 30 menit.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuizLevel(null);
                    setQuizFinished(false);
                  }}
                  className="mt-5 w-full h-11 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[13px] font-extrabold transition-colors cursor-pointer"
                >
                  Kembali ke Belajar
                </button>
              </div>
            ) : currentQuestion ? (
              <div className="space-y-3 mt-1">
                <div className="flex items-center justify-between text-[11.5px] font-bold text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-sky-600" />
                    Pelajaran {quizLevel} · {currentQuestion.category}
                  </span>
                  <span className="tabular-nums">
                    Soal {quizIndex + 1}/{quizQuestions.length}
                  </span>
                </div>

                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 flex items-center gap-1.5 text-amber-900">
                  <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <p className="text-[11px] font-bold leading-snug">
                    Kuis berjalan — kegiatan lain terkunci sampai kuis selesai.
                  </p>
                </div>

                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-500 to-teal-500 transition-all duration-300"
                    style={{
                      width: `${((quizIndex + 1) / quizQuestions.length) * 100}%`,
                    }}
                  />
                </div>

                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4">
                  <p className="text-[15px] font-extrabold text-slate-900 leading-snug">
                    {currentQuestion.prompt}
                  </p>
                </div>

                <div className="space-y-2">
                  {currentQuestion.options.map((opt, idx) => {
                    const isAnswered = selectedOption !== null;
                    const isPicked = selectedOption === idx;
                    const isCorrect = idx === currentQuestion.correctIndex;

                    let styleClass =
                      'bg-white hover:bg-sky-50 border-slate-200 text-slate-800 cursor-pointer';
                    if (isAnswered) {
                      if (isCorrect) {
                        styleClass = 'bg-emerald-50 border-emerald-400 text-emerald-900';
                      } else if (isPicked) {
                        styleClass = 'bg-rose-50 border-rose-300 text-rose-800';
                      } else {
                        styleClass = 'bg-slate-50 border-slate-200 text-slate-400';
                      }
                    }

                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={isAnswered}
                        onClick={() => handleSelectAnswer(idx)}
                        className={`w-full rounded-xl border px-3.5 py-3 text-left text-[13px] font-bold transition-all flex items-center justify-between gap-2 ${styleClass}`}
                      >
                        <span>{opt}</span>
                        {isAnswered && isCorrect && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setQuizLevel(null)}
                    className="h-11 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[12.5px] font-bold transition-colors cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={selectedOption === null || submittingQuiz}
                    onClick={handleNextQuestion}
                    className={`flex-1 h-11 rounded-xl text-[13px] font-extrabold inline-flex items-center justify-center gap-2 transition-all ${
                      selectedOption !== null && !submittingQuiz
                        ? 'bg-teal-600 hover:bg-teal-700 text-white cursor-pointer'
                        : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {submittingQuiz ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Menyimpan…
                      </>
                    ) : quizIndex >= quizQuestions.length - 1 ? (
                      'Lihat Hasil'
                    ) : (
                      'Soal Berikutnya'
                    )}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          /* Main Education Ladder View */
          <>
            {/* Status bar */}
            <div className="px-4 pb-3 shrink-0 space-y-2">
              <div className="rounded-2xl bg-gradient-to-br from-sky-50 via-teal-50 to-emerald-50 border border-sky-200/80 p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                    <GraduationCap className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14px] font-black text-slate-900 truncate">
                      Ijazahmu: {education.educationLevel}
                    </p>
                    <p className="text-[11px] font-semibold text-teal-700 truncate tabular-nums">
                      Bonus saat ini: +{currentBonusPct}%
                      {nextLevelDef
                        ? ` · ${nextLevelDef.label}: +${nextLevelDef.bonusPct}%`
                        : ' (maksimal)'}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-xl bg-white/90 border border-sky-200/80 text-[12px] font-black text-emerald-700 tabular-nums shrink-0">
                  +{currentBonusPct}%
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 px-1 text-[11px] font-bold text-slate-600 tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-emerald-700">
                  <Wallet className="w-3.5 h-3.5" />
                  Dompet: {formatWalletAmount(walletAmount, effectiveCurrency)}
                </span>
                {currentMajorLabel && (
                  <span className="truncate text-sky-700">
                    Jurusan: {currentMajorLabel}
                  </span>
                )}
              </div>

              {blockingActivity && !education.studyingLevel && (
                <div className="mt-2 rounded-2xl bg-amber-50 border border-amber-300 px-3 py-2.5 flex items-start gap-2 text-amber-900">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-[11.5px] font-bold leading-snug">
                    Belajar terkunci. {getLiveLockReason(blockingActivity, nowMs, 'study')}
                  </p>
                </div>
              )}
            </div>

            <div className="h-px bg-slate-100 shrink-0" />

            {/* Education cards */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 space-y-2.5 pb-safe">
              {EDUCATION_LEVELS.map((lvl) => {
                const isCompleted = hasEducationAtLeast(education.educationLevel, lvl.id);
                const isStudying = education.studyingLevel === lvl.id;
                const isNextEligible =
                  !isCompleted &&
                  !education.studyingLevel &&
                  lvl.prerequisite === education.educationLevel &&
                  lvl.id !== 'SD';
                const isFutureLocked = !isCompleted && !isStudying && !isNextEligible;

                const costLocal = getEducationCostLocal(
                  lvl.costBnd,
                  currencyFactor,
                  ktp?.countryCode,
                );
                const isFree = costLocal === 0;
                const shortfall = Math.max(0, costLocal - walletAmount);
                const hasEnoughFunds = walletAmount >= costLocal;
                const needsMajorChoice = lvl.id === 'S1' && !education.educationMajor;
                const isBlockedByOther = Boolean(blockingActivity) && !education.studyingLevel;
                const liveBlockReason =
                  isBlockedByOther && blockingActivity
                    ? getLiveLockReason(blockingActivity, nowMs, 'study')
                    : null;
                const canClickEnroll =
                  isNextEligible &&
                  !isBlockedByOther &&
                  hasEnoughFunds &&
                  (!needsMajorChoice || Boolean(selectedMajor));

                let badgeText = 'Terkunci';
                let badgeClass = 'bg-slate-100 text-slate-500 border-slate-200';
                if (isCompleted) {
                  badgeText = 'Lulus';
                  badgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-200';
                } else if (isStudying) {
                  badgeText = 'Sedang ditempuh';
                  badgeClass = 'bg-sky-100 text-sky-800 border-sky-200';
                } else if (isNextEligible) {
                  badgeText = isFree ? 'Gratis' : formatWalletAmount(costLocal, effectiveCurrency);
                  badgeClass = hasEnoughFunds
                    ? 'bg-teal-100 text-teal-800 border-teal-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200';
                }

                return (
                  <article
                    key={lvl.id}
                    className={`rounded-2xl border p-3.5 transition-colors ${
                      isStudying
                        ? 'bg-sky-50/50 border-sky-300 shadow-[0_4px_14px_rgba(14,165,233,0.10)]'
                        : isCompleted
                          ? 'bg-emerald-50/35 border-emerald-200'
                          : isFutureLocked
                            ? 'bg-slate-50/80 border-slate-200/80 opacity-80'
                            : 'bg-white border-teal-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            isCompleted
                              ? 'bg-emerald-600 text-white'
                              : isStudying
                                ? 'bg-sky-600 text-white'
                                : isFutureLocked
                                  ? 'bg-slate-200 text-slate-500'
                                  : 'bg-teal-600 text-white'
                          }`}
                        >
                          {isCompleted ? (
                            <CheckCircle2 className="w-5 h-5" />
                          ) : isFutureLocked ? (
                            <Lock className="w-4.5 h-4.5" />
                          ) : (
                            <GraduationCap className="w-5 h-5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-[15px] font-extrabold text-slate-900 leading-tight">
                            {lvl.label}
                          </h3>
                          <p className="text-[11.5px] font-bold text-slate-600 mt-0.5 tabular-nums">
                            {lvl.bonusPct > 0
                              ? `Bonus upah +${lvl.bonusPct}%`
                              : 'Bonus upah 0%'}
                            {` · ${lvl.targetPoints.toLocaleString('id-ID')} poin`}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-extrabold whitespace-nowrap shrink-0 tabular-nums ${badgeClass}`}
                      >
                        {isCompleted && <CheckCircle2 className="w-3 h-3" />}
                        {badgeText}
                      </span>
                    </div>

                    <p className="mt-2 text-[11.5px] leading-relaxed text-slate-600 font-medium">
                      {isFutureLocked ? 'Selesaikan tingkat sebelumnya dulu.' : lvl.unlockSummary}
                    </p>

                    {!isFutureLocked && (lvl.id === 'S1' || lvl.id === 'S2' || lvl.id === 'S3') && education.educationMajor && (
                      <p className="mt-1.5 text-[11px] font-bold text-sky-800">
                        Jurusan: {getEducationMajorLabel(education.educationMajor)}
                        {education.almamater ? ` · ${education.almamater}` : ''}
                      </p>
                    )}

                    {lvl.id === 'SMP' && !isFutureLocked && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {SMP_JOBS.map((job) => (
                          <span
                            key={job.id}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${
                              isCompleted
                                ? 'bg-white border-emerald-200 text-emerald-800'
                                : 'bg-white/80 border-slate-200 text-slate-600'
                            }`}
                          >
                            <span>{job.emoji}</span>
                            <span>{job.name}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Active studying controls */}
                    {isStudying && studyProgress && (
                      <div className="mt-3 rounded-xl bg-white border border-sky-200/90 p-3 space-y-2.5">
                        <div className="flex items-center justify-between text-[11.5px] font-bold tabular-nums">
                          <span className="text-sky-900">
                            Progres belajar: {studyProgress.totalPoints.toLocaleString('id-ID')}/{studyProgress.targetPoints.toLocaleString('id-ID')} poin
                          </span>
                          <span className="text-slate-500">
                            {studyProgress.remainingPoints > 0
                              ? `Sisa ${studyProgress.remainingPoints.toLocaleString('id-ID')} poin`
                              : 'Siap lulus!'}
                          </span>
                        </div>

                        <div className="h-2.5 rounded-full bg-slate-100 border border-slate-200/70 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              studyProgress.canGraduate
                                ? 'bg-emerald-500'
                                : 'bg-gradient-to-r from-sky-500 to-teal-500'
                            }`}
                            style={{ width: `${studyProgress.progressPct}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-[10.5px] font-semibold text-slate-500 tabular-nums">
                          <span>
                            Waktu +{studyProgress.timePoints.toLocaleString('id-ID')} · Pelajaran +{studyProgress.lessonPoints.toLocaleString('id-ID')}
                          </span>
                          <span>
                            {studyProgress.canGraduate
                              ? 'Target tercapai!'
                              : `Selesai ${formatStudyEta(studyProgress.estimatedRemainingMs)}`}
                          </span>
                        </div>

                        {studyProgress.canGraduate ? (
                          <button
                            type="button"
                            disabled={claimingDiploma}
                            onClick={() => handleClaimClick(lvl.id as StudyingLevel)}
                            className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[13px] font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                          >
                            {claimingDiploma ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Mengambil ijazah…
                              </>
                            ) : (
                              <>
                                <Award className="w-4 h-4" />
                                Ambil Ijazah {lvl.label}
                              </>
                            )}
                          </button>
                        ) : (
                          <div className="space-y-1.5">
                            {studyProgress.cooldownRemainingMs > 0 ? (
                              <p className="text-[10.5px] font-semibold text-sky-700 bg-sky-50 border border-sky-200/80 rounded-lg px-2.5 py-1.5">
                                Jeda kuis — kamu bebas bekerja, mengambil order Ekspedisi, atau istirahat. Progres waktu tetap berjalan.
                              </p>
                            ) : blockingActivity ? (
                              <p className="text-[10.5px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                                Kuis {lvl.label} siap dan menunggu (tidak hangus). Selesaikan kegiatan aktif dulu: {getLiveLockReason(blockingActivity, nowMs, 'study')}
                              </p>
                            ) : (
                              <p className="text-[10.5px] font-semibold text-amber-900 bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-1.5">
                                Kuis {lvl.label} siap — kerjakan dulu sebelum memulai Kerja, Ekspedisi, atau Istirahat.
                              </p>
                            )}

                            <button
                              type="button"
                              disabled={
                                studyProgress.cooldownRemainingMs > 0 ||
                                Boolean(blockingActivity)
                              }
                              onClick={() => handleStartQuiz(lvl.id as StudyingLevel)}
                              className={`w-full h-10 rounded-xl text-[12.5px] font-extrabold inline-flex items-center justify-center gap-2 transition-all ${
                                studyProgress.cooldownRemainingMs > 0 || Boolean(blockingActivity)
                                  ? 'bg-slate-100 text-slate-500 border border-slate-200 cursor-not-allowed'
                                  : 'bg-sky-600 hover:bg-sky-700 text-white shadow-sm cursor-pointer'
                              }`}
                            >
                              {studyProgress.cooldownRemainingMs > 0 ? (
                                <>
                                  <Clock className="w-3.5 h-3.5" />
                                  Jeda kuis {formatLessonCooldown(studyProgress.cooldownRemainingMs)}
                                </>
                              ) : blockingActivity ? (
                                <>
                                  <Clock className="w-3.5 h-3.5" />
                                  Menunggu kegiatan selesai
                                </>
                              ) : (
                                <>
                                  <BookOpen className="w-3.5 h-3.5" />
                                  Ikut Pelajaran (+{lvl.lessonPointsPerCorrect} poin/benar)
                                </>
                              )}
                            </button>
                          </div>
                        )}

                        {onCancelStudy && !studyProgress.canGraduate && (
                          <div className="pt-0.5">
                            {!confirmCancel ? (
                              <button
                                type="button"
                                onClick={() => setConfirmCancel(true)}
                                className="w-full h-9 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11.5px] font-bold cursor-pointer"
                              >
                                Batalkan Belajar
                              </button>
                            ) : (
                              <div className="rounded-xl bg-rose-50 border border-rose-300 p-2.5 flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-rose-800 leading-tight">
                                  Yakin batal? Kemajuan sesi hilang & biaya yang sudah dibayar tidak kembali.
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
                                    onClick={async () => {
                                      setIsCancelling(true);
                                      try {
                                        await onCancelStudy();
                                        setConfirmCancel(false);
                                      } finally {
                                        setIsCancelling(false);
                                      }
                                    }}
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
                    )}

                    {/* Enroll section for next eligible level */}
                    {isNextEligible && (
                      <div className="mt-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11.5px] tabular-nums">
                          <span className="font-semibold text-slate-600">Biaya pendaftaran</span>
                          <span
                            className={`font-extrabold ${
                              isFree
                                ? 'text-teal-700'
                                : hasEnoughFunds
                                  ? 'text-slate-900'
                                  : 'text-rose-700'
                            }`}
                          >
                            {isFree ? 'Gratis' : formatWalletAmount(costLocal, effectiveCurrency)}
                          </span>
                        </div>

                        {/* S1 mandatory major selector */}
                        {needsMajorChoice && (
                          <div className="rounded-xl bg-sky-50/70 border border-sky-200/80 p-2.5 space-y-2">
                            <div>
                              <p className="text-[12px] font-extrabold text-sky-950">
                                Pilih Rumpun Jurusan (permanen untuk S1–S3)
                              </p>
                              <p className="text-[10.5px] font-semibold text-sky-700">
                                Almamater: {almamaterPreview}
                              </p>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              {EDUCATION_MAJORS.map((major) => {
                                const isSelected = selectedMajor === major.id;
                                return (
                                  <button
                                    key={major.id}
                                    type="button"
                                    onClick={() => setSelectedMajor(major.id)}
                                    className={`rounded-xl border p-2 text-left transition-all cursor-pointer ${
                                      isSelected
                                        ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                                        : 'bg-white hover:bg-sky-50 text-slate-800 border-slate-200'
                                    }`}
                                  >
                                    <p className="text-[12px] font-extrabold flex items-center gap-1 leading-tight">
                                      <span>{major.emoji}</span>
                                      <span className="truncate">{major.label}</span>
                                    </p>
                                    <p
                                      className={`mt-0.5 text-[9.5px] font-medium leading-snug ${
                                        isSelected ? 'text-teal-50' : 'text-slate-500'
                                      }`}
                                    >
                                      {major.trait}
                                    </p>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {!hasEnoughFunds && (
                          <p className="text-[11px] font-bold text-rose-700 px-1 tabular-nums">
                            Saldo dompet kurang {formatWalletAmount(shortfall, effectiveCurrency)}.
                          </p>
                        )}

                        {hasEnoughFunds && needsMajorChoice && !selectedMajor && (
                          <p className="text-[11px] font-bold text-amber-700 px-1">
                            Pilih satu jurusan dulu sebelum mendaftar S1.
                          </p>
                        )}

                        {liveBlockReason && (
                          <p className="text-[11px] font-bold text-amber-700 px-1 flex items-start gap-1">
                            <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{liveBlockReason}</span>
                          </p>
                        )}

                        <button
                          type="button"
                          disabled={!canClickEnroll || busyLevel !== null}
                          onClick={() => handleEnrollClick(lvl.id as StudyingLevel, costLocal)}
                          className={`w-full h-10 rounded-xl text-[12.5px] font-extrabold inline-flex items-center justify-center gap-2 transition-colors ${
                            canClickEnroll && busyLevel === null
                              ? 'bg-teal-600 hover:bg-teal-700 text-white shadow-sm cursor-pointer'
                              : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {busyLevel === lvl.id ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              Mendaftar…
                            </>
                          ) : liveBlockReason ? (
                            <>
                              <Lock className="w-4 h-4" />
                              Terkunci
                            </>
                          ) : (
                            <>
                              <GraduationCap className="w-4 h-4" />
                              {isFree
                                ? `Daftar ${lvl.label} Gratis`
                                : `Daftar ${lvl.label} (${formatWalletAmount(costLocal, effectiveCurrency)})`}
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}

              {/* Summary at bottom */}
              <div className="rounded-2xl bg-gradient-to-br from-slate-50 via-white to-sky-50/70 border border-slate-200/90 p-3.5 text-center space-y-1">
                <p className="text-[12.5px] font-extrabold text-slate-800">
                  Pendidikan terakhir: {summaryParts.join(' · ')}
                </p>
                {education.educationLevel === 'S3' && (
                  <p className="text-[12px] font-bold text-emerald-700">
                    Kamu sudah mencapai pendidikan tertinggi: Doktor.
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
