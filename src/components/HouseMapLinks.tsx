import { ExternalLink, MapPin, X } from 'lucide-react';
import { getHouseLevelDef } from '../data/houseLevels';
import type { PlayerHouse } from '../utils/playerStorage';

export function hasValidHouseCoords(
  house: PlayerHouse | null | undefined,
): house is PlayerHouse {
  return (
    house !== null &&
    house !== undefined &&
    typeof house.lat === 'number' &&
    typeof house.lng === 'number' &&
    Number.isFinite(house.lat) &&
    Number.isFinite(house.lng)
  );
}

export function getHouseExternalMapUrls(lat: number, lng: number) {
  const latStr = lat.toFixed(6);
  const lngStr = lng.toFixed(6);
  return {
    googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${latStr},${lngStr}`,
  };
}

interface GoogleMapsCoordsLinkProps {
  lat: number;
  lng: number;
  className?: string;
}

export function GoogleMapsCoordsLink({ lat, lng, className = '' }: GoogleMapsCoordsLinkProps) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const { googleMapsUrl } = getHouseExternalMapUrls(lat, lng);

  return (
    <a
      href={googleMapsUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={`w-full h-11 px-4 rounded-xl bg-sky-50 hover:bg-sky-100 active:scale-[0.98] border border-sky-200 text-sky-900 text-[12.5px] font-extrabold flex items-center justify-center gap-2 transition-all whitespace-nowrap ${className}`}
    >
      <MapPin className="w-4 h-4 text-sky-600 shrink-0" />
      <span className="truncate">Buka di Google Maps</span>
      <ExternalLink className="w-3.5 h-3.5 text-sky-500 shrink-0" />
    </a>
  );
}

interface HouseExternalLinksProps {
  house: PlayerHouse;
  className?: string;
}

export function HouseExternalLinks({ house, className = '' }: HouseExternalLinksProps) {
  if (!hasValidHouseCoords(house)) return null;

  return (
    <div className={className}>
      <GoogleMapsCoordsLink lat={house.lat} lng={house.lng} />
    </div>
  );
}

interface HouseMarkerPopupProps {
  house: PlayerHouse | null;
  onClose: () => void;
}

export function HouseMarkerPopup({ house, onClose }: HouseMarkerPopupProps) {
  if (!house || !hasValidHouseCoords(house)) return null;
  const def = getHouseLevelDef(house.level);

  return (
    <div
      role="dialog"
      aria-label="Info Lokasi Rumah"
      className="fixed bottom-[104px] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md rounded-3xl bg-white/96 backdrop-blur-md border border-white shadow-[0_14px_38px_rgba(15,23,42,0.18)] p-4 space-y-3 animate-sheet-up"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-[15.5px] font-extrabold text-slate-900 truncate">
              {def.name}
            </h3>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10.5px] font-black tabular-nums shrink-0">
              Lv.{house.level}
            </span>
          </div>
          <p className="mt-0.5 text-[12px] font-semibold text-slate-500 truncate flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span className="truncate">
              {house.cityName}, {house.countryName}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup popup rumah"
          className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <HouseExternalLinks house={house} />
    </div>
  );
}
