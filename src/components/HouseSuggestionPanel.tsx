import {
  ArrowLeft,
  Building2,
  Home,
  Sparkles,
  Trees,
  Waves,
  X,
} from 'lucide-react';
import {
  formatDistanceFromCenter,
  type HouseSuggestion,
} from '../utils/houseSuggestions';
import { formatAreaM2 } from '../utils/polygonArea';

interface HouseSuggestionPanelProps {
  suggestion: HouseSuggestion | null;
  onClaim: (suggestion: HouseSuggestion) => void;
  onBackToList: () => void;
  onClose: () => void;
}

const CATEGORY_STYLES = {
  pusat_kota: {
    icon: Building2,
    badgeBg: 'bg-amber-100 text-amber-900 border-amber-200',
    iconBg: 'bg-amber-500 text-white',
  },
  dekat_air: {
    icon: Waves,
    badgeBg: 'bg-sky-100 text-sky-900 border-sky-200',
    iconBg: 'bg-sky-500 text-white',
  },
  pinggiran_tenang: {
    icon: Trees,
    badgeBg: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    iconBg: 'bg-emerald-600 text-white',
  },
} as const;

export function HouseSuggestionPanel({
  suggestion,
  onClaim,
  onBackToList,
  onClose,
}: HouseSuggestionPanelProps) {
  if (!suggestion) return null;

  const style = CATEGORY_STYLES[suggestion.category];
  const Icon = style.icon;
  const isRare = suggestion.tier.id === 'sangat_langka';

  return (
    <div
      className="fixed left-0 right-0 bottom-[calc(138px+env(safe-area-inset-bottom,0px))] z-[29] pointer-events-none px-3"
      role="dialog"
      aria-label={`Saran Rumah: ${suggestion.categoryLabel}`}
    >
      <div className="max-w-sm mx-auto pointer-events-auto rounded-2xl bg-white/96 backdrop-blur-md shadow-[0_14px_38px_rgba(15,23,42,0.2)] border border-white p-3.5 animate-sheet-up space-y-3">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl ${style.iconBg} flex items-center justify-center shrink-0 shadow-sm`}
            >
              <Icon className="w-5 h-5" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[14.5px] font-extrabold text-slate-900 leading-tight">
                  {suggestion.categoryLabel}
                </span>
                {isRare && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-400 text-amber-950 text-[9.5px] font-black shadow-sm">
                    <Sparkles className="w-2.5 h-2.5" />
                    Sangat Langka
                  </span>
                )}
              </div>
              <p className="text-[11.5px] font-semibold text-slate-500 mt-0.5 tabular-nums">
                Luas {formatAreaM2(suggestion.areaM2)} · {formatDistanceFromCenter(suggestion.distanceFromCenterM)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau saran"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Bonus summary */}
        <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          <span className={`px-2 py-0.5 rounded-md border ${style.badgeBg}`}>
            {suggestion.categoryBonusLabel}
          </span>
          {suggestion.tier.incomeBonusPct > 0 && (
            <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
              {suggestion.tier.label} +{suggestion.tier.incomeBonusPct}%
            </span>
          )}
          {suggestion.isSynthetic && (
            <span className="text-[10px] font-semibold text-slate-500">
              Pondok pilihan sistem
            </span>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToList}
            className="h-11 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[12px] font-bold inline-flex items-center justify-center gap-1 shrink-0 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Saran
          </button>
          <button
            type="button"
            onClick={() => onClaim(suggestion)}
            className="flex-1 h-11 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 active:scale-[0.98] text-white text-[13px] font-extrabold shadow-[0_6px_16px_rgba(5,150,105,0.3)] inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <Home className="w-4 h-4 shrink-0" strokeWidth={2.3} />
            <span className="whitespace-nowrap">Klaim Rumah Ini</span>
          </button>
        </div>
      </div>
    </div>
  );
}
