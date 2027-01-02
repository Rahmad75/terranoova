import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BadgeCheck,
  Clock,
  GraduationCap,
  Home,
  IdCard,
  Landmark,
  ReceiptText,
  Sparkles,
  TrendingUp,
  Users,
  Utensils,
  Wrench,
  X,
} from 'lucide-react';
import { ALL_COUNTRIES } from '../data/countries';
import { type EducationLevel } from '../data/education';
import {
  formatWalletAmount,
  getGlobalShiftStage,
  getSortedJobOffers,
  getTotalCompletedShifts,
  HOUSE_BONUS_CAP_PCT,
  type JobId,
  type JobSkillsMap,
} from '../data/jobs';
import {
  getDailyEarningsSummary,
  type DailyEarningsState,
} from '../data/dailyEarnings';
import type { PlayerHouse, PlayerKtp } from '../utils/playerStorage';

interface GajikuSheetProps {
  isOpen: boolean;
  ktp: PlayerKtp | null;
  house: PlayerHouse | null;
  educationLevel: EducationLevel;
  walletCurrency: string;
  jobSkills: JobSkillsMap;
  dailyEarnings?: DailyEarningsState | null;
  onClose: () => void;
  onRequestKtp: () => void;
}

interface MultiplierRow {
  id: string;
  label: string;
  detail: string;
  pct: number;
  icon: typeof Award;
  alwaysPlaceholder?: boolean;
  hideNotAvailable?: boolean;
}

export function GajikuSheet({
  isOpen,
  ktp,
  house,
  educationLevel,
  walletCurrency,
  jobSkills,
  dailyEarnings = null,
  onClose,
  onRequestKtp,
}: GajikuSheetProps) {
  const [selectedJobId, setSelectedJobId] = useState<JobId | null>(null);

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

  const effectiveCurrency = (walletCurrency || citizenCountry?.currencyCode || 'USD').toUpperCase();

  const shiftStage = useMemo(() => {
    return getGlobalShiftStage(getTotalCompletedShifts(jobSkills));
  }, [jobSkills]);

  const dailySummary = useMemo(() => {
    return getDailyEarningsSummary(dailyEarnings);
  }, [dailyEarnings]);

  const unlockedOffers = useMemo(() => {
    return getSortedJobOffers({
      countryCode: ktp?.countryCode ?? '',
      currencyCode: effectiveCurrency,
      jobSkills,
      house,
      educationLevel,
      dailyMultiplier: dailySummary.nextMultiplier,
    }).filter((offer) => !offer.isLocked);
  }, [ktp?.countryCode, effectiveCurrency, jobSkills, house, educationLevel, dailySummary.nextMultiplier]);

  const topThreeOffers = useMemo(() => unlockedOffers.slice(0, 3), [unlockedOffers]);

  const selectedOffer = useMemo(() => {
    if (selectedJobId) {
      const found = unlockedOffers.find((o) => o.job.id === selectedJobId);
      if (found) return found;
    }
    return unlockedOffers[0] ?? null;
  }, [unlockedOffers, selectedJobId]);

  // Reset default selection to rank #1 whenever sheet is reopened
  useEffect(() => {
    if (isOpen && unlockedOffers[0]) {
      setSelectedJobId(unlockedOffers[0].job.id);
    }
  }, [isOpen, unlockedOffers[0]?.job.id]);

  if (!isOpen) return null;

  const multiplierRows: MultiplierRow[] = selectedOffer
    ? [
        {
          id: 'skill',
          label: 'Skill pekerjaan ini',
          detail: `Karier Lv.${selectedOffer.careerLevel}`,
          pct: selectedOffer.skillPct,
          icon: Award,
          hideNotAvailable: true,
        },
        {
          id: 'education',
          label: 'Pendidikan',
          detail: educationLevel,
          pct: selectedOffer.educationPct,
          icon: GraduationCap,
        },
        {
          id: 'country',
          label: 'Keunggulan negara',
          detail:
            selectedOffer.countryBonusPct > 0
              ? `Unggulan ${citizenCountry?.name ?? ktp?.countryCode ?? '-'}`
              : 'Bukan unggulan',
          pct: selectedOffer.countryBonusPct,
          icon: BadgeCheck,
        },
        {
          id: 'house',
          label: 'Lokasi rumah',
          detail: house ? `Bonus rumah (maks. +${HOUSE_BONUS_CAP_PCT}%)` : 'Belum punya rumah',
          pct: selectedOffer.houseBonusPct,
          icon: Home,
        },
        {
          id: 'food',
          label: 'Makanan dan minuman',
          detail: 'belum ada',
          pct: 0,
          icon: Utensils,
          alwaysPlaceholder: true,
        },
        {
          id: 'tools',
          label: 'Alat kerja',
          detail: 'belum ada',
          pct: 0,
          icon: Wrench,
          alwaysPlaceholder: true,
        },
        {
          id: 'alliance',
          label: 'Aliansi',
          detail: 'belum ada',
          pct: 0,
          icon: Users,
          alwaysPlaceholder: true,
        },
        {
          id: 'landmark',
          label: 'Landmark disewa',
          detail: 'belum ada',
          pct: 0,
          icon: Landmark,
          alwaysPlaceholder: true,
        },
        {
          id: 'pass',
          label: 'Premium Pass',
          detail: 'belum ada',
          pct: 0,
          icon: Sparkles,
          alwaysPlaceholder: true,
        },
      ]
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Halaman Gajiku"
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
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <ReceiptText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[18px] font-extrabold tracking-tight text-slate-900 truncate">
                Gajiku
              </h2>
              <p className="text-[11.5px] font-semibold text-slate-500 truncate">
                Yang menaikkan gajimu
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup halaman Gajiku"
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
              Buat KTP Terranoova dulu agar mata uang dompet dan rincian pengali gaji negaramu bisa dihitung.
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
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-5 space-y-4 pb-safe">
            {/* Bagian A - Gaji terbaik sekarang */}
            <section className="rounded-2xl bg-gradient-to-br from-emerald-50/90 via-teal-50/70 to-sky-50/60 border border-emerald-200/80 p-3.5">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <h3 className="text-[13.5px] font-extrabold text-emerald-950 inline-flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  Gaji terbaik sekarang
                </h3>
                <span className="text-[10.5px] font-bold text-emerald-700 bg-white/90 border border-emerald-200/80 px-2 py-0.5 rounded-lg tabular-nums">
                  {effectiveCurrency}
                </span>
              </div>

              <div className="space-y-2">
                {topThreeOffers.map((offer, idx) => {
                  const isTop = idx === 0;
                  const isSelected = selectedOffer?.job.id === offer.job.id;
                  return (
                    <button
                      key={offer.job.id}
                      type="button"
                      onClick={() => setSelectedJobId(offer.job.id)}
                      className={`w-full rounded-xl border p-2.5 flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-white border-emerald-400 shadow-[0_3px_12px_rgba(16,185,129,0.12)]'
                          : 'bg-white/85 border-emerald-100 hover:border-emerald-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-center text-[22px] shrink-0">
                          {offer.job.emoji}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[13.5px] font-extrabold text-slate-900 truncate">
                              {offer.job.name}
                            </span>
                            {isTop && (
                              <span className="px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-[9.5px] font-bold leading-none whitespace-nowrap">
                                Terbaik sekarang
                              </span>
                            )}
                          </div>
                          <p className="text-[10.5px] font-semibold text-slate-500 mt-0.5 tabular-nums">
                            Karier Lv.{offer.careerLevel} · {offer.durationMin} mnt
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-[14.5px] font-black text-emerald-700 tabular-nums leading-tight">
                          {formatWalletAmount(offer.payPerMinute, offer.currencyCode)}/mnt
                        </p>
                        <p className="text-[10.5px] font-semibold text-slate-500 tabular-nums mt-0.5">
                          Per shift: {formatWalletAmount(offer.finalPay, offer.currencyCode)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Bagian B - Rincian pengali */}
            {selectedOffer && (
              <section className="rounded-2xl bg-white border border-slate-200/90 p-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
                <div className="flex flex-col gap-2 mb-3">
                  <h3 className="text-[13.5px] font-extrabold text-slate-900">
                    Rincian pengali
                  </h3>
                  <label className="sr-only" htmlFor="gajiku-job-select">
                    Pilih pekerjaan
                  </label>
                  <select
                    id="gajiku-job-select"
                    value={selectedOffer.job.id}
                    onChange={(e) => setSelectedJobId(e.target.value as JobId)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-[13px] font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 cursor-pointer"
                  >
                    {unlockedOffers.map((offer) => (
                      <option key={offer.job.id} value={offer.job.id}>
                        {offer.job.emoji} {offer.job.name} (Lv.{offer.careerLevel})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/60 overflow-hidden">
                  {multiplierRows.map((row) => {
                    const Icon = row.icon;
                    const isActive = row.pct > 0;
                    return (
                      <div
                        key={row.id}
                        className="flex items-center justify-between gap-2 px-3 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                              isActive
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-slate-200/70 text-slate-400'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0 leading-tight">
                            <p
                              className={`text-[12.5px] font-bold truncate ${
                                isActive ? 'text-slate-900' : 'text-slate-400'
                              }`}
                            >
                              {row.label}
                            </p>
                            <p
                              className={`text-[10.5px] font-semibold truncate ${
                                isActive ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              {row.alwaysPlaceholder
                                ? 'belum ada'
                                : isActive || row.hideNotAvailable
                                  ? row.detail
                                  : `${row.detail} · belum ada`}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`text-[12.5px] font-extrabold tabular-nums shrink-0 ${
                            isActive ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {isActive ? `+${row.pct}%` : '0%'}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Summary numbers matching Kerja */}
                <div className="mt-3 rounded-xl bg-emerald-50/75 border border-emerald-200/80 p-3 space-y-1.5 text-[12px]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-600">Bonus pendidikan ({educationLevel})</span>
                    <span className="font-extrabold text-emerald-700 tabular-nums">
                      +{selectedOffer.educationPct}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-600">Dasar (bulanan ÷ 30 ÷ 10)</span>
                    <span className="font-bold text-slate-800 tabular-nums">
                      {formatWalletAmount(selectedOffer.basePay, selectedOffer.currencyCode)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-600">Rem harian (ke-{dailySummary.nextActivityNumber})</span>
                    <span
                      className={`font-bold tabular-nums ${
                        selectedOffer.dailyPct < 100 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {selectedOffer.dailyPct}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-600">Durasi shift tahap saat ini</span>
                    <span className="font-bold text-slate-800 tabular-nums">
                      {selectedOffer.durationMin} menit
                    </span>
                  </div>

                  <div className="h-px bg-emerald-200/80 my-1" />

                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-950">Gaji shift penuh</span>
                    <span className="text-[13px] font-extrabold text-slate-700 tabular-nums">
                      {formatWalletAmount(selectedOffer.fullShiftPay, selectedOffer.currencyCode)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-950">Perkiraan diterima sekarang</span>
                    <span className="text-[14.5px] font-black text-emerald-800 tabular-nums">
                      {formatWalletAmount(selectedOffer.finalPay, selectedOffer.currencyCode)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-950">Perkiraan gaji per menit</span>
                    <span className="text-[13.5px] font-black text-teal-700 tabular-nums">
                      {formatWalletAmount(selectedOffer.payPerMinute, selectedOffer.currencyCode)}/menit
                    </span>
                  </div>
                </div>
              </section>
            )}

            {/* Bagian C - Penjelasan tahap & rem harian */}
            <section className="rounded-2xl bg-amber-50/75 border border-amber-200/85 p-3.5">
              <h3 className="text-[13px] font-extrabold text-amber-950 inline-flex items-center gap-1.5 mb-1.5">
                <Clock className="w-4 h-4 text-amber-600" />
                Rumus gaji & rem harian
              </h3>
              <p className="text-[12px] leading-relaxed font-medium text-amber-950/85 tabular-nums">
                Gaji shift = gaji bulanan profesi ÷ 30 ÷ 10 × bonus pendidikan. Rem harian Kerja + Ekspedisi: 10 kegiatan pertama 100%, ke-11–20 dibayar 50%, ke-21+ dibayar 25% (reset tengah malam waktu setempat). {dailySummary.shortNote}
              </p>
              <p className="mt-1.5 text-[11.5px] leading-relaxed font-medium text-amber-950/75 tabular-nums">
                Tahap durasi saat ini: shift ke-{shiftStage.nextShiftNumber}, durasi {shiftStage.durationMin} menit.
              </p>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
