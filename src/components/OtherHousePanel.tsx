import { useEffect } from 'react';
import {
  Briefcase,
  Coins,
  Crown,
  Globe,
  GraduationCap,
  Home,
  Landmark,
  Lock,
  MapPin,
  Ruler,
  Shield,
  Tag,
  X,
} from 'lucide-react';
import { ALL_COUNTRIES } from '../data/countries';
import { getHouseLevelDef } from '../data/houseLevels';
import { formatWalletAmount } from '../data/jobs';
import {
  TITLE_VISIBILITY_CHIPS,
  type TitleVisibilityKey,
} from '../data/titles';
import {
  getCountryCurrencyCode,
  getSafeHouseAreaM2,
  publicHouseToPlayerHouse,
  type PublicHouse,
} from '../utils/cloudPlayerService';
import { getHouseStatusLabel } from '../utils/playerStorage';
import { formatAreaM2 } from '../utils/polygonArea';
import { HouseExternalLinks } from './HouseMapLinks';
import { PlayerAvatar } from './PlayerAvatar';

interface OtherHousePanelProps {
  house: PublicHouse | null;
  onClose: () => void;
}

const TITLE_STYLE: Record<
  TitleVisibilityKey,
  { bg: string; border: string; text: string; Icon: typeof Shield }
> = {
  jabatan: {
    bg: 'bg-sky-50',
    border: 'border-sky-200',
    text: 'text-sky-800',
    Icon: Shield,
  },
  pekerjaan: {
    bg: 'bg-teal-50',
    border: 'border-teal-200',
    text: 'text-teal-800',
    Icon: Briefcase,
  },
  pendidikan: {
    bg: 'bg-indigo-50',
    border: 'border-indigo-200',
    text: 'text-indigo-800',
    Icon: GraduationCap,
  },
  kekayaan: {
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    text: 'text-amber-900',
    Icon: Coins,
  },
  premium: {
    bg: 'bg-fuchsia-50',
    border: 'border-fuchsia-200',
    text: 'text-fuchsia-800',
    Icon: Crown,
  },
  landmark: {
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
    text: 'text-emerald-800',
    Icon: Landmark,
  },
};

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

  const hasSyncedPublicTitles = house.ownerVisibleTitles !== undefined;
  const visibleTitles = house.ownerVisibleTitles ?? {};
  const wealthTitle = visibleTitles.kekayaan?.trim() || null;
  const rawWealthTotal =
    typeof house.ownerWealthTotal === 'number'
      ? house.ownerWealthTotal
      : typeof house.ownerWealthTotal === 'string' && String(house.ownerWealthTotal).trim() !== ''
        ? Number(house.ownerWealthTotal)
        : NaN;
  const resolvedWealthTotal =
    Boolean(wealthTitle) && Number.isFinite(rawWealthTotal) && rawWealthTotal >= 0
      ? Math.round(rawWealthTotal)
      : null;
  const resolvedWealthCurrency =
    typeof house.ownerWealthCurrency === 'string' && house.ownerWealthCurrency.trim().length > 0
      ? house.ownerWealthCurrency.trim().toUpperCase()
      : getCountryCurrencyCode(house.ownerCitizenshipCode);

  const shownTitleEntries = TITLE_VISIBILITY_CHIPS.filter((chip) => chip.key !== 'kekayaan')
    .map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: visibleTitles[chip.key]?.trim() || null,
    }))
    .filter((item): item is { key: TitleVisibilityKey; label: string; value: string } =>
      Boolean(item.value),
    );

  const hasAnyVisibleInfo = shownTitleEntries.length > 0 || Boolean(wealthTitle);

  return (
    <div
      role="dialog"
      aria-label={`Rumah milik ${house.ownerUsername}`}
      className="fixed bottom-[calc(88px+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md max-h-[calc(100dvh-160px)] overflow-y-auto rounded-3xl bg-white/97 backdrop-blur-md border border-sky-100 shadow-[0_14px_38px_rgba(15,23,42,0.16)] p-4 space-y-3 animate-sheet-up"
    >
      {/* Kartu Profil Pemilik */}
      <div className="rounded-2xl bg-gradient-to-br from-sky-50/90 via-white to-teal-50/70 border border-sky-200/70 p-3 space-y-2.5">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="shrink-0 rounded-full ring-2 ring-white shadow-sm">
              <PlayerAvatar avatarId={house.ownerAvatarId || 'av-01'} className="w-12 h-12" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[15px] font-black text-slate-900 truncate leading-tight">
                  {house.ownerUsername}
                </span>
                {typeof house.ownerLevel === 'number' && house.ownerLevel >= 1 && (
                  <span className="px-2 py-0.5 rounded-lg bg-teal-600 text-white text-[10px] font-black tabular-nums shrink-0">
                    Lv.{house.ownerLevel}
                  </span>
                )}
              </div>
              <p className="text-[11.5px] font-bold text-slate-600 truncate">
                {ownerCountry
                  ? `${ownerCountry.flag} ${ownerCountry.name}`
                  : house.ownerCitizenshipName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel rumah pemain lain"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-white/90 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Gelar & Kekayaan yang ditampilkan pemilik */}
        {!hasSyncedPublicTitles ? (
          <p className="text-[11px] font-semibold text-slate-500 pt-0.5">
            Pemilik belum masuk sejak fitur gelar.
          </p>
        ) : !hasAnyVisibleInfo ? (
          <p className="text-[10.5px] font-semibold text-slate-400 pt-0.5">
            Tidak ada gelar yang ditampilkan pemilik.
          </p>
        ) : (
          <div className="space-y-2 pt-0.5">
            {shownTitleEntries.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {shownTitleEntries.map((item) => {
                  const style = TITLE_STYLE[item.key];
                  const Icon = style.Icon;
                  return (
                    <div
                      key={item.key}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl border text-[10.5px] font-extrabold leading-tight max-w-full ${style.bg} ${style.border} ${style.text}`}
                      title={item.label}
                    >
                      <Icon className="w-3 h-3 shrink-0" />
                      <span className="opacity-70 font-bold">{item.label}:</span>
                      <span className="truncate">{item.value}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {wealthTitle && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-900">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <Coins className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="text-[11px] font-extrabold tabular-nums truncate">
                    {resolvedWealthTotal !== null
                      ? `Kekayaan: ${formatWalletAmount(resolvedWealthTotal, resolvedWealthCurrency)}`
                      : 'Kekayaan'}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-lg bg-white border border-amber-200 text-[10px] font-black text-amber-900 shrink-0 whitespace-nowrap">
                  {wealthTitle}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* House name & level */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="inline-flex items-center gap-1.5 min-w-0">
          <Home className="w-4 h-4 text-sky-600 shrink-0" />
          <h3 className="text-[15.5px] font-extrabold text-slate-900 leading-snug truncate">
            {def.name} Lv.{house.level}
          </h3>
        </div>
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
