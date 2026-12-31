import { useEffect } from 'react';
import { Globe, Home, Lock, MapPin, Ruler, Tag, X } from 'lucide-react';
import { ALL_COUNTRIES } from '../data/countries';
import { getHouseLevelDef } from '../data/houseLevels';
import {
  getSafeHouseAreaM2,
  publicHouseToPlayerHouse,
  type PublicHouse,
} from '../utils/cloudPlayerService';
import { getHouseStatusLabel } from '../utils/playerStorage';
import { formatAreaM2 } from '../utils/polygonArea';
import { HouseExternalLinks } from './HouseMapLinks';

interface OtherHousePanelProps {
  house: PublicHouse | null;
  onClose: () => void;
}

export function OtherHousePanel({ house, onClose }: OtherHousePanelProps) {
  useEffect(() => {
    if (!house) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [house, onClose]);

  if (!house) return null;

  const def = getHouseLevelDef(house.level);
  const safeAreaM2 = getSafeHouseAreaM2(house.baseAreaM2, house.footprintRing);
  const ownerCountry = ALL_COUNTRIES.find(
    (c) => c.code === house.ownerCitizenshipCode.toUpperCase(),
  );
  const statusLabel = getHouseStatusLabel(house.status);
  const asPlayerHouse = publicHouseToPlayerHouse(house);

  return (
    <div
      role="dialog"
      aria-label={`Rumah milik ${house.ownerUsername}`}
      className="fixed bottom-[calc(88px+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md rounded-3xl bg-white/97 backdrop-blur-md border border-sky-100 shadow-[0_14px_38px_rgba(15,23,42,0.16)] p-4 space-y-3 animate-sheet-up"
    >
      {/* Header: owner badge + house name/level + close */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-100 border border-sky-200 text-sky-800 text-[11px] font-extrabold max-w-full">
            <Home className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            <span className="truncate">Milik {house.ownerUsername}</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-[16px] font-extrabold text-slate-900 leading-snug">
              {def.name} Lv.{house.level}
            </h3>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel rumah pemain lain"
          className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Key details grid (bright daylight Terranoova cards) */}
      <div className="grid grid-cols-2 gap-2">
        <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
          <Ruler className="w-4 h-4 text-sky-600 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Luas Tanah
            </p>
            <p className="text-[12.5px] font-extrabold text-slate-800 tabular-nums truncate">
              {formatAreaM2(safeAreaM2)}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
          <Tag className="w-4 h-4 text-teal-600 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Status Rumah
            </p>
            <p className="text-[12.5px] font-extrabold text-slate-800 truncate">
              {statusLabel}
            </p>
          </div>
        </div>

        <div className="col-span-2 flex items-start gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
          <MapPin className="w-4 h-4 text-teal-600 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Lokasi
            </p>
            <p className="text-[12.5px] font-bold text-slate-800 truncate">
              {house.cityName}, {house.countryName}
            </p>
            {house.streetAddress && (
              <p className="text-[11px] font-medium text-slate-500 truncate">
                {house.streetAddress}
              </p>
            )}
          </div>
        </div>

        <div className="col-span-2 flex items-start gap-2 px-3 py-2 rounded-xl bg-sky-50/70 border border-sky-100 min-w-0">
          <Globe className="w-4 h-4 text-sky-600 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-sky-700/80">
              Warga Negara Pemilik
            </p>
            <p className="text-[12.5px] font-bold text-slate-800 truncate">
              {ownerCountry ? `${ownerCountry.flag} ${ownerCountry.name}` : house.ownerCitizenshipName}
            </p>
          </div>
        </div>
      </div>

      {/* Google Maps button using exact coordinates (no buy/rent buttons yet) */}
      <HouseExternalLinks house={asPlayerHouse} />

      {/* Ownership protection note */}
      <div className="flex items-start gap-1.5 px-1 text-[11px] font-medium text-slate-500 leading-relaxed">
        <Lock className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
        <p>
          Sudah dimiliki pemain lain dan tidak bisa diambil, kecuali pemiliknya menjual atau menyewakannya.
        </p>
      </div>
    </div>
  );
}
