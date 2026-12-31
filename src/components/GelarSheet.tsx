import { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Crown,
  Eye,
  EyeOff,
  GraduationCap,
  IdCard,
  Landmark,
  Loader2,
  Lock,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { ALL_COUNTRIES } from '../data/countries';
import {
  computeStudyProgress,
  type EducationState,
} from '../data/education';
import { type JobSkillsMap } from '../data/jobs';
import {
  CAREER_TITLE_NAMES,
  EDUCATION_TITLE_STEPS,
  formatNumberId,
  getEducationTitleInfo,
  getHighestJobTitleInfo,
  getOfficeTitleInfo,
  getWealthTitleInfo,
  OFFICE_TITLE_STEPS,
  TITLE_VISIBILITY_CHIPS,
  WEALTH_TITLE_STEPS,
  type TitleVisibility,
  type TitleVisibilityKey,
} from '../data/titles';
import type { PlayerHouse, PlayerKtp } from '../utils/playerStorage';

interface GelarSheetProps {
  isOpen: boolean;
  ktp: PlayerKtp | null;
  house: PlayerHouse | null;
  gold: number;
  walletAmount: number;
  walletCurrency: string;
  jobSkills: JobSkillsMap;
  education: EducationState;
  titleVisibility: TitleVisibility;
  onClose: () => void;
  onToggleVisibility: (key: TitleVisibilityKey) => Promise<void>;
  onOpenBelajar: () => void;
  onOpenJobs: () => void;
  onRequestKtp: () => void;
}

export function GelarSheet({
  isOpen,
  ktp,
  house,
  gold,
  walletAmount,
  walletCurrency,
  jobSkills,
  education,
  titleVisibility,
  onClose,
  onToggleVisibility,
  onOpenBelajar,
  onOpenJobs,
  onRequestKtp,
}: GelarSheetProps) {
  const [expandedOffice, setExpandedOffice] = useState(false);
  const [expandedJob, setExpandedJob] = useState(false);
  const [expandedEducation, setExpandedEducation] = useState(false);
  const [expandedWealth, setExpandedWealth] = useState(false);
  const [savingKey, setSavingKey] = useState<TitleVisibilityKey | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const citizenCountry = useMemo(() => {
    if (!ktp) return null;
    return ALL_COUNTRIES.find((c) => c.code === ktp.countryCode.toUpperCase()) ?? null;
  }, [ktp]);

  const officeInfo = useMemo(() => getOfficeTitleInfo(), []);

  const jobTitleInfo = useMemo(() => getHighestJobTitleInfo(jobSkills), [jobSkills]);

  const educationTitleInfo = useMemo(
    () => getEducationTitleInfo(education.educationLevel),
    [education.educationLevel],
  );

  const studyProgress = useMemo(
    () => computeStudyProgress(education, Date.now()),
    [education, isOpen],
  );

  const wealthInfo = useMemo(
    () =>
      getWealthTitleInfo({
        walletAmount,
        walletCurrency,
        house,
        gold,
      }),
    [walletAmount, walletCurrency, house, gold],
  );

  if (!isOpen) return null;

  const countryName = citizenCountry?.name ?? ktp?.countryCode ?? 'negaramu';
  const hasFreeNextEducation =
    !education.studyingLevel &&
    (education.educationLevel === 'SD' || education.educationLevel === 'SMP');
  const nextFreeEducationLabel =
    education.educationLevel === 'SD'
      ? 'SMP'
      : education.educationLevel === 'SMP'
        ? 'SMA'
        : null;

  const handleChipTap = async (key: TitleVisibilityKey) => {
    if (savingKey) return;
    setSavingKey(key);
    try {
      await onToggleVisibility(key);
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Halaman Gelar"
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
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Trophy className="w-5.5 h-5.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[18px] font-extrabold tracking-tight text-slate-900 truncate">
                Gelarmu
              </h2>
              <p className="text-[12px] font-semibold text-slate-500 truncate">
                Empat tangga di {countryName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup halaman Gelar"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="h-px bg-slate-100 shrink-0" />

        {!ktp ? (
          <div className="flex-1 overflow-y-auto px-6 py-12 text-center flex flex-col items-center justify-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
              <IdCard className="w-7 h-7" />
            </div>
            <p className="text-[15px] font-extrabold text-slate-900">
              Buat KTP dulu untuk melihat gelarmu
            </p>
            <p className="text-[12.5px] font-medium text-slate-500 max-w-[280px] leading-relaxed">
              Setiap warga memiliki empat tangga gelar sesuai negaranya: jabatan, pekerjaan, pendidikan, dan kekayaan.
            </p>
            <button
              type="button"
              onClick={onRequestKtp}
              className="mt-2 h-11 px-5 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white text-[13px] font-extrabold transition-colors cursor-pointer"
            >
              Buat KTP Sekarang
            </button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3.5 pb-safe space-y-3">
            {/* 1. TANGGA JABATAN */}
            <section className="rounded-2xl bg-gradient-to-br from-amber-50/75 via-white to-orange-50/40 border border-amber-200/80 p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <Crown className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                      Tangga Jabatan
                    </p>
                    <p className="text-[15.5px] font-black text-slate-900 truncate">
                      {officeInfo.name}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 px-2.5 py-1 rounded-full bg-white border border-amber-200 text-[11px] font-extrabold text-amber-800 tabular-nums">
                  {officeInfo.step}/{officeInfo.totalSteps}
                </span>
              </div>

              <p className="text-[12px] font-medium text-slate-600 leading-relaxed">
                Jabatan diraih lewat suara atau diberikan oleh yang terpilih. Uang tidak pernah membelinya. Pemilu belum dibuka.
              </p>

              <button
                type="button"
                onClick={() => setExpandedOffice((v) => !v)}
                className="w-full h-9 rounded-xl bg-white hover:bg-amber-50 border border-amber-200/80 text-amber-900 text-[12px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>{expandedOffice ? 'Sembunyikan 7 langkah' : 'Lihat semua 7 langkah'}</span>
                {expandedOffice ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {expandedOffice && (
                <ul className="pt-1 space-y-1.5 animate-fade-in">
                  {OFFICE_TITLE_STEPS.map((item) => {
                    const achieved = item.step <= officeInfo.step;
                    const isCurrent = item.step === officeInfo.step;
                    return (
                      <li
                        key={item.step}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-[12.5px] ${
                          isCurrent
                            ? 'bg-amber-100/80 border-amber-300 text-amber-950 font-extrabold'
                            : achieved
                              ? 'bg-white border-amber-200/70 text-slate-800 font-bold'
                              : 'bg-slate-50 border-slate-200/70 text-slate-400 font-semibold'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="tabular-nums text-[11px] font-black w-5 text-center shrink-0">
                            {item.step}.
                          </span>
                          <span className="truncate">{item.name}</span>
                        </div>
                        {achieved ? (
                          <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* 2. TANGGA PEKERJAAN */}
            <section className="rounded-2xl bg-gradient-to-br from-teal-50/75 via-white to-emerald-50/40 border border-teal-200/80 p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                    <Briefcase className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                      Tangga Pekerjaan
                    </p>
                    <p className="text-[15.5px] font-black text-slate-900 truncate">
                      {jobTitleInfo.hasJob && jobTitleInfo.titleLabel
                        ? `${jobTitleInfo.job?.emoji ?? ''} ${jobTitleInfo.titleLabel}`.trim()
                        : 'Belum punya profesi'}
                    </p>
                  </div>
                </div>
                {jobTitleInfo.hasJob && (
                  <span className="shrink-0 px-2.5 py-1 rounded-full bg-white border border-teal-200 text-[11px] font-extrabold text-teal-800 tabular-nums">
                    Lv.{jobTitleInfo.careerLevel}/10
                  </span>
                )}
              </div>

              {jobTitleInfo.hasJob ? (
                <div className="space-y-1">
                  <p className="text-[12.5px] font-bold text-slate-700 tabular-nums">
                    Level karier {jobTitleInfo.careerLevel} dari 10
                  </p>
                  <p className="text-[12px] font-medium text-slate-600 tabular-nums">
                    {jobTitleInfo.isMaxLevel
                      ? 'Level tertinggi'
                      : `${formatNumberId(jobTitleInfo.shiftsToNextLevel ?? 0)} shift lagi untuk jadi ${jobTitleInfo.nextRankName}`}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-[12px] font-medium text-slate-600 leading-relaxed">
                    Mulai shift pertamamu di halaman Kerja untuk meraih gelar profesi dan menaiki level karier.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenJobs}
                    className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[12px] font-extrabold transition-colors cursor-pointer"
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    Mulai Shift Pertama
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setExpandedJob((v) => !v)}
                className="w-full h-9 rounded-xl bg-white hover:bg-teal-50 border border-teal-200/80 text-teal-900 text-[12px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>{expandedJob ? 'Sembunyikan 10 langkah' : 'Lihat semua 10 langkah'}</span>
                {expandedJob ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {expandedJob && (
                <ul className="pt-1 grid grid-cols-2 gap-1.5 animate-fade-in">
                  {CAREER_TITLE_NAMES.map((item) => {
                    const achieved = jobTitleInfo.hasJob && item.level <= jobTitleInfo.careerLevel;
                    const isCurrent = jobTitleInfo.hasJob && item.level === jobTitleInfo.careerLevel;
                    return (
                      <li
                        key={item.level}
                        className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border text-[12px] ${
                          isCurrent
                            ? 'bg-teal-100/80 border-teal-300 text-teal-950 font-extrabold'
                            : achieved
                              ? 'bg-white border-teal-200/70 text-slate-800 font-bold'
                              : 'bg-slate-50 border-slate-200/70 text-slate-400 font-semibold'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="tabular-nums text-[10.5px] font-black shrink-0">
                            Lv.{item.level}
                          </span>
                          <span className="truncate">{item.name}</span>
                        </div>
                        {achieved && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* 3. TANGGA PENDIDIKAN */}
            <section className="rounded-2xl bg-gradient-to-br from-sky-50/80 via-white to-indigo-50/35 border border-sky-200/80 p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                    <GraduationCap className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                      Tangga Pendidikan
                    </p>
                    <p className="text-[15.5px] font-black text-slate-900 truncate">
                      {educationTitleInfo.name}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 px-2.5 py-1 rounded-full bg-white border border-sky-200 text-[11px] font-extrabold text-sky-800 tabular-nums">
                  {educationTitleInfo.step}/{educationTitleInfo.totalSteps}
                </span>
              </div>

              <p className="text-[12px] font-semibold text-slate-600 tabular-nums">
                Langkah {educationTitleInfo.step} dari {educationTitleInfo.totalSteps}
              </p>

              {education.studyingLevel && studyProgress ? (
                <div className="rounded-xl bg-white/90 border border-sky-200/70 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11.5px] font-bold">
                    <span className="text-sky-900">
                      Sedang menempuh {education.studyingLevel}
                    </span>
                    <span className="text-sky-700 tabular-nums">
                      {studyProgress.totalPoints}/{studyProgress.targetPoints} poin
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200/80 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-500 to-teal-500 transition-all duration-300"
                      style={{ width: `${studyProgress.progressPct}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={onOpenBelajar}
                    className="w-full h-8.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-[12px] font-extrabold transition-colors cursor-pointer"
                  >
                    {studyProgress.canGraduate ? 'Ambil Ijazah di Belajar' : 'Buka Halaman Belajar'}
                  </button>
                </div>
              ) : hasFreeNextEducation && nextFreeEducationLabel ? (
                <div className="flex items-center justify-between gap-2.5 rounded-xl bg-white/90 border border-sky-200/70 p-2.5">
                  <p className="text-[12px] font-semibold text-slate-700 leading-snug">
                    Tingkat {nextFreeEducationLabel} tersedia gratis.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenBelajar}
                    className="shrink-0 h-8.5 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-[12px] font-extrabold transition-colors cursor-pointer"
                  >
                    Daftar gratis
                  </button>
                </div>
              ) : (
                <p className="text-[12px] font-medium text-slate-500">
                  Jenjang pendidikan di atas SMA akan segera hadir.
                </p>
              )}

              <button
                type="button"
                onClick={() => setExpandedEducation((v) => !v)}
                className="w-full h-9 rounded-xl bg-white hover:bg-sky-50 border border-sky-200/80 text-sky-900 text-[12px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>
                  {expandedEducation ? 'Sembunyikan 8 langkah' : 'Lihat semua 8 langkah'}
                </span>
                {expandedEducation ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {expandedEducation && (
                <ul className="pt-1 grid grid-cols-2 gap-1.5 animate-fade-in">
                  {EDUCATION_TITLE_STEPS.map((item) => {
                    const achieved = item.step <= educationTitleInfo.step;
                    const isCurrent = item.step === educationTitleInfo.step;
                    return (
                      <li
                        key={item.step}
                        className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border text-[12px] ${
                          isCurrent
                            ? 'bg-sky-100/80 border-sky-300 text-sky-950 font-extrabold'
                            : achieved
                              ? 'bg-white border-sky-200/70 text-slate-800 font-bold'
                              : 'bg-slate-50 border-slate-200/70 text-slate-400 font-semibold'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="tabular-nums text-[10.5px] font-black shrink-0">
                            {item.step}.
                          </span>
                          <span className="truncate">{item.name}</span>
                        </div>
                        {achieved ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        ) : (
                          <Lock className="w-3 h-3 text-slate-300 shrink-0" />
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* 4. TANGGA KEKAYAAN */}
            <section className="rounded-2xl bg-gradient-to-br from-emerald-50/75 via-white to-lime-50/40 border border-emerald-200/80 p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Coins className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                      Tangga Kekayaan
                    </p>
                    <p className="text-[15.5px] font-black text-slate-900 truncate">
                      {wealthInfo.name}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 px-2.5 py-1 rounded-full bg-white border border-emerald-200 text-[11px] font-extrabold text-emerald-800 tabular-nums">
                  {wealthInfo.step}/{wealthInfo.totalSteps}
                </span>
              </div>

              <p className="text-[12.5px] font-semibold text-slate-700 leading-relaxed tabular-nums">
                {wealthInfo.nextStep
                  ? `Kekayaanmu bernilai ${formatNumberId(wealthInfo.totalValue)}. ${wealthInfo.nextStep.name} mulai dari ${formatNumberId(wealthInfo.nextStep.minValue)}.`
                  : `Kekayaanmu bernilai ${formatNumberId(wealthInfo.totalValue)}. Kamu berada di langkah tertinggi!`}
              </p>

              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-xl bg-white/90 border border-emerald-100 py-1.5 px-1">
                  <p className="text-[10px] font-semibold text-slate-500">Dompet (BND)</p>
                  <p className="text-[11.5px] font-extrabold text-slate-800 tabular-nums">
                    {formatNumberId(wealthInfo.walletBndValue)}
                  </p>
                </div>
                <div className="rounded-xl bg-white/90 border border-emerald-100 py-1.5 px-1">
                  <p className="text-[10px] font-semibold text-slate-500">Rumah</p>
                  <p className="text-[11.5px] font-extrabold text-slate-800 tabular-nums">
                    {formatNumberId(wealthInfo.houseValue)}
                  </p>
                </div>
                <div className="rounded-xl bg-white/90 border border-emerald-100 py-1.5 px-1">
                  <p className="text-[10px] font-semibold text-slate-500">Gold × 10</p>
                  <p className="text-[11.5px] font-extrabold text-slate-800 tabular-nums">
                    {formatNumberId(wealthInfo.goldValue)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setExpandedWealth((v) => !v)}
                className="w-full h-9 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-200/80 text-emerald-900 text-[12px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>{expandedWealth ? 'Sembunyikan 10 langkah' : 'Lihat semua 10 langkah'}</span>
                {expandedWealth ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {expandedWealth && (
                <ul className="pt-1 space-y-1.5 animate-fade-in">
                  {WEALTH_TITLE_STEPS.map((item) => {
                    const achieved = item.step <= wealthInfo.step;
                    const isCurrent = item.step === wealthInfo.step;
                    return (
                      <li
                        key={item.step}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-[12px] ${
                          isCurrent
                            ? 'bg-emerald-100/80 border-emerald-300 text-emerald-950 font-extrabold'
                            : achieved
                              ? 'bg-white border-emerald-200/70 text-slate-800 font-bold'
                              : 'bg-slate-50 border-slate-200/70 text-slate-400 font-semibold'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="tabular-nums text-[11px] font-black w-5 text-center shrink-0">
                            {item.step}.
                          </span>
                          <span className="truncate">{item.name}</span>
                        </div>
                        <span className="shrink-0 text-[11px] font-bold tabular-nums">
                          {item.step === 1 ? '< 100' : `≥ ${formatNumberId(item.minValue)}`}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* 5. GELAR LANDMARK */}
            <section className="rounded-2xl bg-slate-50 border border-slate-200/90 p-3.5 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-slate-200/75 text-slate-500 flex items-center justify-center shrink-0">
                <Landmark className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-extrabold text-slate-800">
                    Gelar Landmark
                  </p>
                  <span className="shrink-0 px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10.5px] font-bold text-slate-500">
                    Belum ada
                  </span>
                </div>
                <p className="mt-1 text-[12px] font-medium text-slate-500 leading-relaxed">
                  Sewa landmark untuk membawa gelar khususnya di chat.
                </p>
              </div>
            </section>

            {/* 6. YANG DILIHAT ORANG LAIN */}
            <section className="rounded-2xl bg-white border border-slate-200/90 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-teal-600 shrink-0" />
                <h3 className="text-[13.5px] font-extrabold text-slate-900">
                  Yang Dilihat Orang Lain
                </h3>
              </div>

              <div className="flex flex-wrap gap-2">
                {TITLE_VISIBILITY_CHIPS.map((chip) => {
                  const isVisible = titleVisibility[chip.key];
                  const isSaving = savingKey === chip.key;
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => void handleChipTap(chip.key)}
                      disabled={isSaving}
                      aria-pressed={isVisible}
                      className={`inline-flex items-center gap-1.5 h-8.5 px-3 rounded-full border text-[12px] font-bold transition-all cursor-pointer disabled:opacity-70 ${
                        isVisible
                          ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                          : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {isSaving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : isVisible ? (
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{chip.label}</span>
                    </button>
                  );
                })}
              </div>

              <p className="text-[11.5px] font-medium text-slate-500 leading-relaxed">
                Ketuk untuk tampil atau sembunyi. Gelar yang disembunyikan tetap milikmu.
              </p>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
