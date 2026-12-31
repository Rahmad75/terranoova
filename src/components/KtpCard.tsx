import { ShieldCheck } from 'lucide-react';
import { ALL_COUNTRIES } from '../data/countries';
import { formatStampDate } from '../utils/passportStorage';
import type { PlayerKtp } from '../utils/playerStorage';
import { PlayerAvatar } from './PlayerAvatar';

interface KtpCardProps {
  ktp: PlayerKtp;
}

export function KtpCard({ ktp }: KtpCardProps) {
  const country = ALL_COUNTRIES.find((c) => c.code === ktp.countryCode);
  const countryName = country?.name ?? ktp.countryCode;
  const flag = country?.flag ?? '🌍';
  const issuedDate = formatStampDate(ktp.issuedAtIso);

  return (
    <div className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-sky-50 via-white to-teal-50 border border-teal-200/80 shadow-[0_10px_28px_rgba(13,148,136,0.14)] p-4">
      {/* Subtle geometric diagonal accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full bg-teal-500/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-10 -left-8 w-28 h-28 rounded-full bg-sky-500/10"
      />

      {/* Card Header */}
      <div className="relative flex items-center justify-between gap-2 pb-2.5 border-b border-teal-100">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" strokeWidth={2.4} />
          <span className="text-[11px] font-black tracking-[0.12em] uppercase text-teal-800">
            KTP Terranoova
          </span>
        </div>
        <span className="text-[10.5px] font-extrabold tracking-wider text-slate-600 tabular-nums bg-white/90 px-2 py-0.5 rounded-md border border-slate-200/70">
          {ktp.ktpNumber}
        </span>
      </div>

      {/* Card Body */}
      <div className="relative flex items-center gap-3.5 pt-3">
        <div className="w-16 h-16 rounded-2xl overflow-hidden ring-2 ring-teal-500/30 shadow-sm shrink-0 bg-white">
          <PlayerAvatar avatarId={ktp.avatarId} className="w-full h-full" />
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div>
            <p className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400 leading-none">
              Username
            </p>
            <p className="text-[16px] font-extrabold text-slate-900 truncate mt-0.5">
              {ktp.username}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <div className="min-w-0">
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400 leading-none">
                Kewarganegaraan
              </p>
              <p className="text-[11.5px] font-bold text-slate-800 truncate mt-0.5 flex items-center gap-1">
                <span className="leading-none shrink-0">{flag}</span>
                <span className="truncate">{countryName}</span>
              </p>
            </div>

            <div className="min-w-0">
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400 leading-none">
                Terbit
              </p>
              <p className="text-[11.5px] font-bold text-slate-800 truncate mt-0.5 tabular-nums">
                {issuedDate}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
