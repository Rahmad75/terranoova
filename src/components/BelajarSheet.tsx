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
  X,
} from 'lucide-react';
import { ALL_COUNTRIES } from '../data/countries';
import {
  computeStudyProgress,
  EDUCATION_LEVELS,
  formatLessonCooldown,
  formatStudyEta,
  generateLessonQuiz,
  getEducationBonusPct,
  hasEducationAtLeast,
  STUDY_LEVEL_CONFIG,
  type EducationLevel,
  type EducationState,
  type QuizQuestion,
  type StudyingLevel,
} from '../data/education';
import { SMP_JOBS } from '../data/jobs';
import type { PlayerKtp } from '../utils/playerStorage';

interface BelajarSheetProps {
  isOpen: boolean;
  ktp: PlayerKtp | null;
  education: EducationState;
  onClose: () => void;
  onEnroll: (level: StudyingLevel) => Promise<void>;
  onSubmitLesson: (level: StudyingLevel, pointsEarned: number) => Promise<boolean>;
  onClaimDiploma: (level: StudyingLevel) => Promise<void>;
  onRequestKtp: () => void;
}

export function BelajarSheet({
  isOpen,
  ktp,
  education,
  onClose,
  onEnroll,
  onSubmitLesson,
  onClaimDiploma,
  onRequestKtp,
}: BelajarSheetProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyLevel, setBusyLevel] = useState<StudyingLevel | null>(null);
  const [claimingDiploma, setClaimingDiploma] = useState(false);
  const claimingRef = useRef(false);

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
    if (!isOpen || !education.studyingLevel) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, education.studyingLevel, education.studyStartedAt, education.lastLessonAt]);

  const citizenCountry = useMemo(() => {
    if (!ktp) return null;
    return ALL_COUNTRIES.find((c) => c.code === ktp.countryCode.toUpperCase()) ?? null;
  }, [ktp]);

  const studyProgress = useMemo(() => {
    return computeStudyProgress(education, nowMs);
  }, [education, nowMs]);

  if (!isOpen) return null;

  const currentBonusPct = getEducationBonusPct(education.educationLevel);

  const handleEnrollClick = async (level: StudyingLevel) => {
    if (busyLevel || education.studyingLevel) return;
    setBusyLevel(level);
    try {
      await onEnroll(level);
    } finally {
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
    if (!studyProgress || studyProgress.cooldownRemainingMs > 0 || studyProgress.canGraduate) {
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

    // Finish quiz & persist points to Firestore (correctCount already includes last question)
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

      <div className="relative w-full max-w-lg max-h-[88dvh] md:mb-4 bg-white rounded-t-3xl md:rounded-3xl shadow-[0_-10px_40px_rgba(15,23,42,0.16)] flex flex-col overflow-hidden animate-sheet-up">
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
            <div className="px-4 pb-3 shrink-0">
              <div className="rounded-2xl bg-gradient-to-br from-sky-50 via-teal-50 to-emerald-50 border border-sky-200/80 p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                    <GraduationCap className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14px] font-black text-slate-900 truncate">
                      Ijazahmu: {education.educationLevel}
                    </p>
                    <p className="text-[11px] font-semibold text-teal-700 truncate">
                      Bonus gaji pendidikan saat ini: +{currentBonusPct}%
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-xl bg-white/90 border border-sky-200/80 text-[12px] font-black text-emerald-700 tabular-nums shrink-0">
                  +{currentBonusPct}%
                </span>
              </div>
            </div>

            <div className="h-px bg-slate-100 shrink-0" />

            {/* Education cards */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 space-y-2.5 pb-safe">
              {EDUCATION_LEVELS.map((lvl) => {
                const isComingSoon = Boolean(lvl.comingSoon);
                const levelId = lvl.id as EducationLevel;
                const isCompleted =
                  !isComingSoon && hasEducationAtLeast(education.educationLevel, levelId);
                const isStudying = !isComingSoon && education.studyingLevel === levelId;
                const canEnroll =
                  !isComingSoon &&
                  !isCompleted &&
                  !education.studyingLevel &&
                  lvl.prerequisite === education.educationLevel &&
                  (levelId === 'SMP' || levelId === 'SMA');

                let badgeText = 'Terkunci';
                let badgeClass = 'bg-slate-100 text-slate-500 border-slate-200';
                if (isComingSoon) {
                  badgeText = 'Segera hadir';
                  badgeClass = 'bg-slate-100 text-slate-500 border-slate-200';
                } else if (isCompleted) {
                  badgeText = 'Selesai';
                  badgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-200';
                } else if (isStudying) {
                  badgeText = 'Sedang ditempuh';
                  badgeClass = 'bg-sky-100 text-sky-800 border-sky-200';
                } else if (canEnroll) {
                  badgeText = 'Daftar gratis';
                  badgeClass = 'bg-teal-100 text-teal-800 border-teal-200';
                }

                const isDisabledCard = isComingSoon || (!isCompleted && !isStudying && !canEnroll);

                return (
                  <article
                    key={lvl.id}
                    className={`rounded-2xl border p-3.5 transition-colors ${
                      isStudying
                        ? 'bg-sky-50/50 border-sky-300 shadow-[0_4px_14px_rgba(14,165,233,0.10)]'
                        : isCompleted
                          ? 'bg-emerald-50/35 border-emerald-200'
                          : isDisabledCard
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
                                : isDisabledCard
                                  ? 'bg-slate-200 text-slate-500'
                                  : 'bg-teal-600 text-white'
                          }`}
                        >
                          {isCompleted ? (
                            <CheckCircle2 className="w-5 h-5" />
                          ) : isDisabledCard ? (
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
                            {lvl.bonusPct !== null
                              ? `Bonus gaji +${lvl.bonusPct}%`
                              : 'Bonus gaji menyusul'}
                            {lvl.targetPoints > 0
                              ? ` · ${lvl.targetPoints} poin (${lvl.durationHours} jam)`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`px-2 py-1 rounded-lg border text-[10.5px] font-extrabold whitespace-nowrap shrink-0 ${badgeClass}`}
                      >
                        {badgeText}
                      </span>
                    </div>

                    <p className="mt-2 text-[11.5px] leading-relaxed text-slate-600 font-medium">
                      {lvl.unlockSummary}
                    </p>

                    {lvl.id === 'SMP' && (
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
                            Progres belajar: {studyProgress.totalPoints}/{studyProgress.targetPoints} poin
                          </span>
                          <span className="text-slate-500">
                            {studyProgress.remainingPoints > 0
                              ? `Sisa ${studyProgress.remainingPoints} poin`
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
                            Waktu +{studyProgress.timePoints} · Pelajaran +{studyProgress.lessonPoints}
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
                            onClick={() => handleClaimClick(levelId as StudyingLevel)}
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
                          <button
                            type="button"
                            disabled={studyProgress.cooldownRemainingMs > 0}
                            onClick={() => handleStartQuiz(levelId as StudyingLevel)}
                            className={`w-full h-10 rounded-xl text-[12.5px] font-extrabold inline-flex items-center justify-center gap-2 transition-all ${
                              studyProgress.cooldownRemainingMs > 0
                                ? 'bg-slate-100 text-slate-500 border border-slate-200 cursor-not-allowed'
                                : 'bg-sky-600 hover:bg-sky-700 text-white shadow-sm cursor-pointer'
                            }`}
                          >
                            {studyProgress.cooldownRemainingMs > 0 ? (
                              <>
                                <Clock className="w-3.5 h-3.5" />
                                Jeda kuis {formatLessonCooldown(studyProgress.cooldownRemainingMs)}
                              </>
                            ) : (
                              <>
                                <BookOpen className="w-3.5 h-3.5" />
                                Ikut Pelajaran (+{lvl.lessonPointsPerCorrect} poin/benar)
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}

                    {/* Enroll button */}
                    {canEnroll && (
                      <button
                        type="button"
                        disabled={busyLevel !== null}
                        onClick={() => handleEnrollClick(levelId as StudyingLevel)}
                        className="mt-3 w-full h-10 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[12.5px] font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {busyLevel === levelId ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Mendaftar…
                          </>
                        ) : (
                          <>
                            <GraduationCap className="w-4 h-4" />
                            Daftar {lvl.label} Gratis
                          </>
                        )}
                      </button>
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
