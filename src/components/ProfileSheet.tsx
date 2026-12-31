import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  Compass,
  LogOut,
  ReceiptText,
  Sparkles,
  Stamp,
  Trophy,
  X,
} from 'lucide-react';
import { ALL_COUNTRIES, type Country } from '../data/countries';
import { formatWalletAmount, JOB_BY_ID, type ActiveShift } from '../data/jobs';
import {
  formatStampDate,
  XP_PER_LEVEL,
  type PassportProgress,
} from '../utils/passportStorage';

import type { PlayerKtp } from '../utils/playerStorage';
import { KtpCard } from './KtpCard';
import { PlayerAvatar } from './PlayerAvatar';

const AVATAR_SRC = '/src/assets/images/player_avatar_1798681331640.jpg';

interface ProfileSheetProps {
  isOpen: boolean;
  progress: PassportProgress;
  ktp?: PlayerKtp | null;
  walletAmount?: number;
  walletCurrency?: string | null;
  activeShift?: ActiveShift | null;
  activeSubMenu?: 'kerja' | 'gajiku' | null;
  onClose: () => void;
  onSelectCountry: (country: Country) => void;
  onOpenWorldSheet: () => void;
  onOpenJobs?: () => void;
  onOpenGajiku?: () => void;
  onLogout?: () => void;
}

export function ProfileSheet({
  isOpen,
  progress,
  ktp = null,
  walletAmount = 0,
  walletCurrency = null,
  activeShift = null,
  activeSubMenu = null,
  onClose,
  onSelectCountry,
  onOpenWorldSheet,
  onOpenJobs,
  onOpenGajiku,
  onLogout,
}: ProfileSheetProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [soonTab, setSoonTab] = useState<'belajar' | 'gelar' | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setSoonTab(null);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const stampedCountries = useMemo(() => {
    return Object.entries(progress.visited)
      .map(([code, dateIso]) => {
        const country = ALL_COUNTRIES.find((c) => c.code === code);
        if (!country) return null;
        return { country, dateIso };
      })
      .filter((item): item is { country: Country; dateIso: string } => item !== null)
      .sort((a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime());
  }, [progress.visited]);

  if (!isOpen) return null;

  const totalCountries = ALL_COUNTRIES.length;
  const visitedCount = stampedCountries.length;
  const passportPercent = Math.min(100, (visitedCount / totalCountries) * 100);
  const xpInCurrentLevel = progress.xp % XP_PER_LEVEL;
  const xpPercent = Math.min(100, (xpInCurrentLevel / XP_PER_LEVEL) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Profil dan Koleksi Paspor"
    >
      <div
        className="absolute inset-0 bg-slate-900/28 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
      />

      <div className="relative w-full max-w-lg max-h-[82dvh] md:mb-4 bg-white rounded-t-3xl md:rounded-3xl shadow-[0_-10px_40px_rgba(15,23,42,0.16)] flex flex-col overflow-hidden animate-sheet-up">
        <div className="flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-200" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 pt-1 pb-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-full overflow-hidden shrink-0 ring-2 ring-teal-500/35 bg-gradient-to-br from-sky-200 to-teal-200 flex items-center justify-center">
              {ktp ? (
                <PlayerAvatar avatarId={ktp.avatarId} className="w-full h-full" />
              ) : avatarFailed ? (
                <span className="text-base font-extrabold text-teal-800">P</span>
              ) : (
                <img
                  src={AVATAR_SRC}
                  alt="Avatar Player"
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-[18px] font-extrabold tracking-tight text-slate-900 truncate">
                {ktp?.username ?? 'Player'}
              </h2>
              {ktp && (() => {
                const citizenCountry = ALL_COUNTRIES.find((c) => c.code === ktp.countryCode);
                return (
                  <p className="text-[11.5px] font-bold text-slate-600 truncate flex items-center gap-1">
                    <span className="leading-none shrink-0">{citizenCountry?.flag ?? '🌍'}</span>
                    <span className="truncate">{citizenCountry?.name ?? ktp.countryCode}</span>
                  </p>
                );
              })()}
              <p className="text-[11.5px] font-semibold text-teal-700 tabular-nums">
                Level {progress.level} · {progress.gold} Gold · {progress.xp} XP
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1 h-9 px-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200/80 text-rose-700 text-[12px] font-bold transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup profil"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* KTP Terranoova Card */}
        {ktp && (
          <div className="px-4 pb-3 shrink-0">
            <KtpCard ktp={ktp} />
          </div>
        )}

        {/* XP progress card */}
        <div className="px-4 pb-3 shrink-0">
          <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3">
            <div className="flex items-center justify-between text-[11.5px] font-bold mb-1.5">
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                Progres Level {progress.level}
              </span>
              <span className="text-slate-500 tabular-nums">
                {xpInCurrentLevel}/{XP_PER_LEVEL} XP
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200/80 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-300"
                style={{ width: `${xpPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Quick Menu Row: Kerja, Gajiku, Belajar, Gelar */}
        {(onOpenJobs || onOpenGajiku) && (
          <div className="px-4 pb-3 shrink-0 space-y-2">
            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => {
                  setSoonTab(null);
                  onOpenJobs?.();
                }}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl border text-[11.5px] font-extrabold transition-all cursor-pointer ${
                  activeSubMenu === 'kerja' && !soonTab
                    ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                    : 'bg-teal-50/80 hover:bg-teal-100/80 text-teal-900 border-teal-200/80'
                }`}
              >
                <Briefcase className="w-4 h-4 shrink-0" />
                <span>Kerja</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSoonTab(null);
                  onOpenGajiku?.();
                }}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl border text-[11.5px] font-extrabold transition-all cursor-pointer ${
                  activeSubMenu === 'gajiku' && !soonTab
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                    : 'bg-emerald-50/80 hover:bg-emerald-100/80 text-emerald-900 border-emerald-200/80'
                }`}
              >
                <ReceiptText className="w-4 h-4 shrink-0" />
                <span>Gajiku</span>
              </button>

              <button
                type="button"
                onClick={() => setSoonTab((prev) => (prev === 'belajar' ? null : 'belajar'))}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl border text-[11.5px] font-extrabold transition-all cursor-pointer ${
                  soonTab === 'belajar'
                    ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200/80'
                }`}
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>Belajar</span>
              </button>

              <button
                type="button"
                onClick={() => setSoonTab((prev) => (prev === 'gelar' ? null : 'gelar'))}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl border text-[11.5px] font-extrabold transition-all cursor-pointer ${
                  soonTab === 'gelar'
                    ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200/80'
                }`}
              >
                <Trophy className="w-4 h-4 shrink-0" />
                <span>Gelar</span>
              </button>
            </div>

            {soonTab ? (
              <div className="rounded-2xl bg-slate-50 border border-slate-200/90 px-3.5 py-3 flex items-center gap-3 animate-fade-in">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    soonTab === 'belajar'
                      ? 'bg-sky-100 text-sky-700'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {soonTab === 'belajar' ? (
                    <BookOpen className="w-4.5 h-4.5" />
                  ) : (
                    <Trophy className="w-4.5 h-4.5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-extrabold text-slate-900">
                    {soonTab === 'belajar' ? 'Belajar' : 'Gelar'}
                  </p>
                  <p className="text-[11.5px] font-semibold text-slate-500">
                    Segera hadir
                  </p>
                </div>
              </div>
            ) : (activeShift || walletCurrency) ? (
              <p className="px-1 text-[11px] font-semibold text-teal-700 truncate tabular-nums">
                {activeShift
                  ? `Shift aktif: ${JOB_BY_ID[activeShift.jobId]?.name ?? 'Bekerja'}`
                  : walletCurrency
                    ? `Dompet: ${formatWalletAmount(walletAmount, walletCurrency)}`
                    : null}
              </p>
            ) : null}
          </div>
        )}

        {/* Passport progress bar */}
        <div className="px-4 pb-3 shrink-0">
          <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-100 p-3.5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Stamp className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[13px] font-extrabold text-emerald-950">
                    Koleksi Cap Paspor
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-700 tabular-nums">
                    {visitedCount}/{totalCountries} negara terkunjungi
                  </p>
                </div>
              </div>
              <span className="text-[14px] font-black text-emerald-700 tabular-nums">
                {visitedCount}/{totalCountries}
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-white/90 border border-emerald-200/60 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
                style={{ width: `${passportPercent}%` }}
              />
            </div>
          </div>
        </div>

        <div className="h-px bg-slate-100 shrink-0" />

        {/* Scrollable stamp grid */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 pb-safe">
          {stampedCountries.length === 0 ? (
            <div className="py-10 px-4 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
                <Award className="w-6 h-6" />
              </div>
              <p className="text-[14px] font-bold text-slate-800">
                Belum ada cap paspor
              </p>
              <p className="mt-1 text-[12px] text-slate-500 max-w-[260px] mx-auto leading-relaxed">
                Pilih negara dari menu Dunia, terbang ke ibukotanya, lalu tekan tombol Cap Paspor untuk mengumpulkan cap dan Gold.
              </p>
              <button
                type="button"
                onClick={onOpenWorldSheet}
                className="mt-4 inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[12.5px] font-bold transition-colors cursor-pointer"
              >
                <Compass className="w-4 h-4" />
                Jelajahi 195 Negara
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2.5">
              {stampedCountries.map(({ country, dateIso }) => (
                <button
                  key={country.code}
                  type="button"
                  onClick={() => onSelectCountry(country)}
                  className="group rounded-2xl bg-slate-50 hover:bg-emerald-50 border border-slate-200/80 hover:border-emerald-200 p-2.5 flex flex-col items-center text-center transition-all cursor-pointer"
                >
                  <div className="relative">
                    <span className="text-[30px] leading-none block select-none">
                      {country.flag}
                    </span>
                    <span
                      className="absolute -bottom-1 -right-2 w-4 h-4 rounded-full bg-emerald-600 text-white text-[9px] font-black flex items-center justify-center shadow-sm"
                      aria-hidden="true"
                    >
                      ✓
                    </span>
                  </div>
                  <span className="mt-2 text-[11.5px] font-bold text-slate-800 leading-tight line-clamp-2 w-full">
                    {country.name}
                  </span>
                  <span className="mt-1 text-[9.5px] font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                    {formatStampDate(dateIso)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
