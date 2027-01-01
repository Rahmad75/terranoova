import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Globe2, Home, Loader2, Search, ShieldCheck, X } from 'lucide-react';
import { ALL_COUNTRIES, type Country } from '../data/countries';
import {
  generateKtpNumber,
  isValidUsername,
  type PlayerKtp,
} from '../utils/playerStorage';
import { KtpCard } from './KtpCard';
import { AVATAR_OPTIONS, PlayerAvatar } from './PlayerAvatar';

interface KtpOnboardingModalProps {
  isOpen: boolean;
  initialUsername?: string;
  initialCountryCode?: string;
  initialAvatarId?: string;
  initialError?: string | null;
  onCreateKtp: (ktp: PlayerKtp) => Promise<{ ok: boolean; error?: string }>;
  onStartHunting: (ktp: PlayerKtp) => void;
}

export function KtpOnboardingModal({
  isOpen,
  initialUsername,
  initialCountryCode,
  initialAvatarId,
  initialError = null,
  onCreateKtp,
  onStartHunting,
}: KtpOnboardingModalProps) {
  const [username, setUsername] = useState(() => initialUsername || '');
  const [selectedCountry, setSelectedCountry] = useState<Country | null>(
    () =>
      ALL_COUNTRIES.find((c) => c.code === (initialCountryCode || 'ID')) ??
      ALL_COUNTRIES.find((c) => c.code === 'ID') ??
      ALL_COUNTRIES[0],
  );
  const [selectedAvatarId, setSelectedAvatarId] = useState(
    () => initialAvatarId || AVATAR_OPTIONS[0].id,
  );
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdKtp, setCreatedKtp] = useState<PlayerKtp | null>(null);

  useEffect(() => {
    if (typeof initialUsername === 'string' && initialUsername.length > 0) {
      setUsername(initialUsername);
    }
  }, [initialUsername]);

  useEffect(() => {
    if (initialCountryCode) {
      const found = ALL_COUNTRIES.find((c) => c.code === initialCountryCode.toUpperCase());
      if (found) setSelectedCountry(found);
    }
  }, [initialCountryCode]);

  useEffect(() => {
    if (initialAvatarId) {
      setSelectedAvatarId(initialAvatarId);
    }
  }, [initialAvatarId]);

  useEffect(() => {
    if (initialError) {
      setErrorMsg(initialError);
    }
  }, [initialError]);

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    const sorted = [...ALL_COUNTRIES].sort((a, b) => a.name.localeCompare(b.name, 'id'));
    if (!q) return sorted;
    return sorted.filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q),
    );
  }, [countrySearch]);

  if (!isOpen) return null;

  const trimmedUsername = username.trim();
  const usernameOk = isValidUsername(trimmedUsername);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!usernameOk) {
      setErrorMsg('Username harus 3–20 karakter (hanya huruf, angka, atau underscore).');
      return;
    }
    if (!selectedCountry) {
      setErrorMsg('Pilih negara kewarganegaraanmu terlebih dahulu.');
      return;
    }
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const ktp: PlayerKtp = {
        username: trimmedUsername,
        countryCode: selectedCountry.code,
        avatarId: selectedAvatarId,
        ktpNumber: generateKtpNumber(selectedCountry.code),
        issuedAtIso: new Date().toISOString(),
      };
      const result = await onCreateKtp(ktp);
      if (!result.ok) {
        setErrorMsg(result.error ?? 'Username sudah dipakai, coba yang lain');
        return;
      }
      setCreatedKtp(ktp);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-gradient-to-br from-sky-100/92 via-white/88 to-teal-100/92 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Urus KTP Terranoova"
    >
      <div className="w-full max-w-md max-h-[92dvh] rounded-3xl bg-white shadow-[0_20px_60px_rgba(15,23,42,0.18)] border border-white flex flex-col overflow-hidden animate-sheet-up">
        {createdKtp ? (
          /* Completed KTP Card Screen */
          <div className="p-5 flex flex-col gap-5">
            <div className="text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mb-2.5">
                <ShieldCheck className="w-6 h-6" strokeWidth={2.3} />
              </div>
              <h1 className="text-[20px] font-extrabold tracking-tight text-slate-900">
                KTP Terranoova Terbit!
              </h1>
              <p className="mt-1 text-[12.5px] text-slate-500">
                Identitas wargamu tersimpan aman. Kamu bisa melihatnya lagi kapan saja di menu Diri.
              </p>
            </div>

            <KtpCard ktp={createdKtp} />

            <button
              type="button"
              onClick={() => onStartHunting(createdKtp)}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 active:scale-[0.98] text-white text-[14.5px] font-extrabold shadow-[0_8px_22px_rgba(13,148,136,0.3)] flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Home className="w-4.5 h-4.5" strokeWidth={2.3} />
              Mulai Berburu Rumah
            </button>
          </div>
        ) : (
          /* Registration Form */
          <form onSubmit={handleSubmit} className="flex flex-col max-h-[92dvh] overflow-hidden">
            {/* Header */}
            <div className="px-5 pt-5 pb-3 text-center shrink-0">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 text-teal-700 text-[11px] font-extrabold uppercase tracking-wider mb-2">
                <Globe2 className="w-3.5 h-3.5" />
                Terranoova
              </div>
              <h1 className="text-[21px] font-extrabold tracking-tight text-slate-900">
                Urus KTP Terranoova
              </h1>
              <p className="mt-1 text-[12.5px] text-slate-500">
                Daftarkan identitasmu untuk mulai berburu rumah pertama di duniamu.
              </p>
            </div>

            {/* Scrollable Body */}
            <div
              data-tutorial="ktp-form-fields"
              className="flex-1 overflow-y-auto overscroll-contain px-5 pb-4 space-y-4"
            >
              {/* 1. Username */}
              <div>
                <label
                  htmlFor="ktp-username"
                  className="block text-[12px] font-bold text-slate-700 mb-1.5"
                >
                  Username
                </label>
                <input
                  id="ktp-username"
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  maxLength={20}
                  disabled={isSubmitting}
                  placeholder="contoh: Penjelajah_01"
                  autoComplete="off"
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-100/90 border border-slate-200/80 text-[14px] font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:bg-white transition-all"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  3–20 karakter: huruf, angka, atau underscore (_). Tidak bisa diganti setelah KTP terbit.
                </p>
              </div>

              {/* 2. Kewarganegaraan (195 countries + search + flag) */}
              <div>
                <span className="block text-[12px] font-bold text-slate-700 mb-1.5">
                  Kewarganegaraan
                </span>
                <button
                  type="button"
                  onClick={() => setIsPickerOpen((prev) => !prev)}
                  className="w-full h-11 px-3 rounded-xl bg-slate-100/90 hover:bg-slate-100 border border-slate-200/80 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-[22px] leading-none shrink-0">
                      {selectedCountry?.flag ?? '🌍'}
                    </span>
                    <span className="text-[14px] font-bold text-slate-900 truncate">
                      {selectedCountry?.name ?? 'Pilih negara…'}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                      isPickerOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isPickerOpen && (
                  <div className="mt-2 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                    <div className="p-2 border-b border-slate-100 relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-4.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={countrySearch}
                        onChange={(e) => setCountrySearch(e.target.value)}
                        placeholder="Cari dari 195 negara…"
                        className="w-full h-9 pl-8 pr-8 rounded-lg bg-slate-50 text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/35"
                      />
                      {countrySearch && (
                        <button
                          type="button"
                          onClick={() => setCountrySearch('')}
                          aria-label="Hapus pencarian"
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <ul className="max-h-44 overflow-y-auto divide-y divide-slate-50">
                      {filteredCountries.length === 0 ? (
                        <li className="py-5 text-center text-[12px] text-slate-500">
                          Negara tidak ditemukan
                        </li>
                      ) : (
                        filteredCountries.map((country) => {
                          const active = selectedCountry?.code === country.code;
                          return (
                            <li key={country.code}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedCountry(country);
                                  setIsPickerOpen(false);
                                  setCountrySearch('');
                                  if (errorMsg) setErrorMsg(null);
                                }}
                                className={`w-full px-3 py-2 flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-teal-50 text-teal-900'
                                    : 'hover:bg-slate-50 text-slate-800'
                                }`}
                              >
                                <span className="text-[20px] leading-none shrink-0">
                                  {country.flag}
                                </span>
                                <span className="flex-1 text-[13px] font-semibold truncate">
                                  {country.name}
                                </span>
                                {active && <Check className="w-4 h-4 text-teal-600 shrink-0" />}
                              </button>
                            </li>
                          );
                        })
                      )}
                    </ul>
                  </div>
                )}
              </div>

              {/* 3. Avatar (12 faces) */}
              <div>
                <span className="block text-[12px] font-bold text-slate-700 mb-2">
                  Pilih Avatar
                </span>
                <div className="grid grid-cols-6 gap-2">
                  {AVATAR_OPTIONS.map((av) => {
                    const active = selectedAvatarId === av.id;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => setSelectedAvatarId(av.id)}
                        aria-label={`Pilih avatar ${av.label}`}
                        className={`relative aspect-square rounded-2xl overflow-hidden transition-all cursor-pointer ${
                          active
                            ? 'ring-2.5 ring-teal-600 scale-105 shadow-md'
                            : 'ring-1 ring-slate-200 hover:ring-teal-300 opacity-90 hover:opacity-100'
                        }`}
                      >
                        <PlayerAvatar avatarId={av.id} className="w-full h-full" />
                        {active && (
                          <span className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-teal-600 text-white flex items-center justify-center shadow">
                            <Check className="w-2.5 h-2.5" strokeWidth={3.5} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {errorMsg && (
                <p
                  role="alert"
                  className="text-[12px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2"
                >
                  {errorMsg}
                </p>
              )}
            </div>

            {/* Footer Submit */}
            <div className="px-5 py-4 border-t border-slate-100 shrink-0 bg-white">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-12 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 active:scale-[0.98] disabled:opacity-65 text-white text-[14.5px] font-extrabold shadow-[0_8px_22px_rgba(13,148,136,0.3)] flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {isSubmitting ? 'Memeriksa & Menyimpan…' : 'Terbitkan KTP'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
