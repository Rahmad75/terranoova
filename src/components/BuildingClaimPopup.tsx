import { Home, Lock, Sparkles, X } from 'lucide-react';
import { getHouseTier, MAX_CLAIMABLE_AREA_M2 } from '../utils/playerStorage';
import { formatAreaM2 } from '../utils/polygonArea';

export interface TappedBuildingInfo {
  areaM2: number;
  footprintRing: [number, number][];
  centroid: [number, number];
  cityName: string;
}

interface BuildingClaimPopupProps {
  building: TappedBuildingInfo | null;
  wrongCountryName: string | null;
  onClaim: (info: TappedBuildingInfo) => void;
  onClose: () => void;
}

export function BuildingClaimPopup({
  building,
  wrongCountryName,
  onClaim,
  onClose,
}: BuildingClaimPopupProps) {
  if (!building && !wrongCountryName) return null;

  const areaM2 = building?.areaM2 ?? 0;
  const isTooLarge = areaM2 > MAX_CLAIMABLE_AREA_M2;
  const tier = building && !isTooLarge ? getHouseTier(areaM2) : null;

  return (
    <div
      className="fixed left-0 right-0 bottom-[calc(138px+env(safe-area-inset-bottom,0px))] z-[29] pointer-events-none px-3"
      role="dialog"
      aria-label="Detail bangunan"
    >
      <div className="max-w-sm mx-auto pointer-events-auto rounded-2xl bg-white/96 backdrop-blur-md shadow-[0_12px_34px_rgba(15,23,42,0.18)] border border-white p-3.5 animate-sheet-up">
        {wrongCountryName ? (
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Lock className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-extrabold text-slate-900 leading-snug">
                  Rumah pertama harus di negara kewarganegaraanmu: {wrongCountryName}
                </p>
                <p className="mt-0.5 text-[11.5px] text-slate-500">
                  Kembali ke {wrongCountryName} untuk mencari bangunan kecil.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pesan"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : building ? (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-[15px] font-extrabold text-slate-900 tabular-nums">
                    Luas dasar: {formatAreaM2(building.areaM2)}
                  </p>
                  {tier && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-black shadow-sm ${
                        tier.id === 'sangat_langka'
                          ? 'bg-gradient-to-r from-amber-400 to-yellow-400 text-amber-950'
                          : tier.id === 'kecil'
                            ? 'bg-sky-100 text-sky-800 border border-sky-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {tier.id === 'sangat_langka' && <Sparkles className="w-3 h-3" />}
                      {tier.label}
                    </span>
                  )}
                </div>
                {tier && (
                  <p className="text-[11.5px] font-bold text-emerald-700 mt-1 tabular-nums">
                    Bonus pendapatan rumah: +{tier.incomeBonusPct}%
                  </p>
                )}
                {building.cityName && (
                  <p className="text-[11px] font-medium text-slate-500 mt-0.5 truncate">
                    {building.cityName}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup info bangunan"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isTooLarge ? (
              <div className="space-y-2">
                <div className="rounded-xl bg-rose-50 border border-rose-100 px-3 py-2">
                  <p className="text-[12px] font-bold text-rose-800">
                    Masih terlalu besar, cari yang lebih kecil
                  </p>
                  <p className="text-[11px] font-medium text-rose-600/90 mt-0.5">
                    Coba pinggiran kota atau perkampungan
                  </p>
                </div>
                <button
                  type="button"
                  disabled
                  className="w-full h-10 rounded-xl bg-slate-200 text-slate-500 text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-not-allowed"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Klaim Terkunci (maks. 100 m²)
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onClaim(building)}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 active:scale-[0.98] text-white text-[13px] font-extrabold shadow-[0_6px_16px_rgba(5,150,105,0.3)] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <Home className="w-4 h-4" strokeWidth={2.3} />
                Klaim Jadi Rumahku
              </button>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
