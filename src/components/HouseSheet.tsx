import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpCircle,
  Building2,
  Clock,
  Coins,
  Crown,
  Diamond,
  Eye,
  Home,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Ruler,
  Sparkles,
  Trees,
  Waves,
  X,
} from 'lucide-react';
import {
  formatRemainingTime,
  getHouseLevelDef,
  getInstantFinishDiamondCost,
  HOUSE_LEVELS,
} from '../data/houseLevels';
import {
  formatDistanceFromCenter,
  type HouseSuggestion,
} from '../utils/houseSuggestions';
import {
  getDiscountedUpgradeCost,
  getHouseStatusLabel,
  getHouseTier,
  MAX_DAILY_SUGGESTION_REROLLS,
  type HouseCategoryId,
  type PlayerHouse,
} from '../utils/playerStorage';
import { formatAreaM2 } from '../utils/polygonArea';
import { getCountryPriceIndex } from '../data/countryEconomy';
import {
  calculateGoldTradeTotal,
  formatUsdPerGram,
  getGoldPricesInCurrency,
  GOLD_SELL_DISCOUNT_PCT,
} from '../data/goldMarket';
import { formatWalletAmount } from '../data/jobs';
import { HouseExternalLinks } from './HouseMapLinks';
import { HouseModelPreview } from './HouseModelPreview';

interface HouseSheetProps {
  isOpen: boolean;
  house: PlayerHouse | null;
  citizenshipName: string;
  gold: number;
  diamond: number;
  walletCurrency: string;
  walletAmount: number;
  hasKtp: boolean;
  suggestions: HouseSuggestion[];
  isScanningSuggestions: boolean;
  rerollsUsedToday: number;
  onRequestSuggestions: () => void;
  onRerollSuggestions: () => void;
  onViewSuggestion: (suggestion: HouseSuggestion) => void;
  onClose: () => void;
  onFlyToHouse: () => void;
  onStartUpgrade: () => void;
  onInstantFinish: () => void;
  onTradeGold: (mode: 'buy' | 'sell', quantity: number) => Promise<{ ok: boolean; error?: string }>;
}

interface GoldExchangeCardProps {
  gold: number;
  walletCurrency: string;
  walletAmount: number;
  hasKtp: boolean;
  onTradeGold: (mode: 'buy' | 'sell', quantity: number) => Promise<{ ok: boolean; error?: string }>;
}

function GoldExchangeCard({
  gold,
  walletCurrency,
  walletAmount,
  hasKtp,
  onTradeGold,
}: GoldExchangeCardProps) {
  const [amountInput, setAmountInput] = useState('1');
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null,
  );

  const prices = getGoldPricesInCurrency(walletCurrency);
  const parsedQty = Number(amountInput.trim());
  const isValidQty = Number.isInteger(parsedQty) && parsedQty > 0;
  const safeQty = isValidQty ? parsedQty : 0;
  const buyTotal = calculateGoldTradeTotal(safeQty, prices.buyPricePerGold, prices.currencyCode);
  const sellTotal = calculateGoldTradeTotal(safeQty, prices.sellPricePerGold, prices.currencyCode);

  const canBuy = hasKtp && isValidQty && walletAmount >= buyTotal && !isBusy;
  const canSell = hasKtp && isValidQty && gold >= safeQty && !isBusy;

  const handleTrade = async (mode: 'buy' | 'sell') => {
    setFeedback(null);
    if (!hasKtp) {
      setFeedback({ type: 'error', text: 'Buat KTP terlebih dahulu untuk menukar Gold.' });
      return;
    }
    if (!isValidQty) {
      setFeedback({ type: 'error', text: 'Masukkan jumlah Gold bulat lebih dari 0.' });
      return;
    }
    if (mode === 'buy' && walletAmount < buyTotal) {
      setFeedback({
        type: 'error',
        text: `Dompet tidak cukup (butuh ${formatWalletAmount(buyTotal, prices.currencyCode)}).`,
      });
      return;
    }
    if (mode === 'sell' && safeQty > gold) {
      setFeedback({
        type: 'error',
        text: `Gold tidak cukup (kamu punya ${gold} Gold).`,
      });
      return;
    }

    setIsBusy(true);
    try {
      const res = await onTradeGold(mode, safeQty);
      if (res.ok) {
        setFeedback({
          type: 'success',
          text:
            mode === 'buy'
              ? `Berhasil membeli ${safeQty} Gold (${formatWalletAmount(buyTotal, prices.currencyCode)}).`
              : `Berhasil menjual ${safeQty} Gold (+${formatWalletAmount(sellTotal, prices.currencyCode)}).`,
        });
      } else {
        setFeedback({ type: 'error', text: res.error || 'Gagal memproses transaksi Gold.' });
      }
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <ArrowLeftRight className="w-4 h-4" strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <h4 className="text-[13.5px] font-extrabold text-slate-900 leading-tight">
              Tukar Gold
            </h4>
            <p className="text-[11px] font-semibold text-slate-500 tabular-nums">
              Harga emas dunia: {formatUsdPerGram(prices.usdPerGram)}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[10.5px] font-extrabold tabular-nums shrink-0">
          <Coins className="w-3 h-3 text-amber-600" />
          1 Gold = 0,01 g
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="px-3 py-2 rounded-xl bg-white border border-slate-200/80 min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
            Harga Beli / 1 Gold
          </p>
          <p className="text-[13px] font-extrabold text-slate-900 tabular-nums truncate">
            {formatWalletAmount(prices.buyPricePerGold, prices.currencyCode)}
          </p>
        </div>
        <div className="px-3 py-2 rounded-xl bg-white border border-slate-200/80 min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
            Harga Jual (-{GOLD_SELL_DISCOUNT_PCT}%)
          </p>
          <p className="text-[13px] font-extrabold text-emerald-700 tabular-nums truncate">
            {formatWalletAmount(prices.sellPricePerGold, prices.currencyCode)}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-600 px-0.5 tabular-nums">
        <span>Gold: {gold.toLocaleString('id-ID')}</span>
        <span>Dompet: {formatWalletAmount(walletAmount, prices.currencyCode)}</span>
      </div>

      <div className="space-y-2">
        <label className="block">
          <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
            Jumlah Gold
          </span>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={amountInput}
            onChange={(e) => {
              const digits = e.target.value.replace(/[^0-9]/g, '');
              setAmountInput(digits);
              setFeedback(null);
            }}
            placeholder="Contoh: 1"
            className="mt-1 w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-[13.5px] font-extrabold text-slate-900 tabular-nums focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100"
          />
        </label>

        {isValidQty && (
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 px-0.5 tabular-nums">
            <span>Beli: {formatWalletAmount(buyTotal, prices.currencyCode)}</span>
            <span>Jual: {formatWalletAmount(sellTotal, prices.currencyCode)}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!canBuy}
            onClick={() => void handleTrade('buy')}
            className={`h-10 rounded-xl text-[12.5px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-all ${
              canBuy
                ? 'bg-amber-500 hover:bg-amber-600 active:scale-[0.98] text-white shadow-sm cursor-pointer'
                : 'bg-slate-200 text-slate-500 cursor-not-allowed'
            }`}
          >
            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            <span>Beli Gold</span>
          </button>

          <button
            type="button"
            disabled={!canSell}
            onClick={() => void handleTrade('sell')}
            className={`h-10 rounded-xl text-[12.5px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-all ${
              canSell
                ? 'bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white shadow-sm cursor-pointer'
                : 'bg-slate-200 text-slate-500 cursor-not-allowed'
            }`}
          >
            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            <span>Jual Gold</span>
          </button>
        </div>

        {!hasKtp ? (
          <p className="text-[11px] font-semibold text-slate-500">
            Buat KTP terlebih dahulu untuk menukar Gold.
          </p>
        ) : !isValidQty ? (
          <p className="text-[11px] font-semibold text-amber-700">
            Jumlah Gold harus lebih dari 0.
          </p>
        ) : walletAmount < buyTotal && safeQty > gold ? (
          <p className="text-[11px] font-semibold text-slate-500">
            Dompet kurang untuk beli & Gold kurang untuk jual jumlah ini.
          </p>
        ) : walletAmount < buyTotal ? (
          <p className="text-[11px] font-semibold text-slate-500">
            Dompet kurang untuk membeli {safeQty} Gold.
          </p>
        ) : safeQty > gold ? (
          <p className="text-[11px] font-semibold text-slate-500">
            Gold tidak cukup untuk menjual {safeQty} Gold.
          </p>
        ) : null}

        {feedback && (
          <p
            className={`text-[11.5px] font-bold px-2.5 py-1.5 rounded-xl border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </div>
    </div>
  );
}

const CATEGORY_META: Record<
  HouseCategoryId,
  { icon: typeof Building2; bg: string; text: string; badge: string }
> = {
  pusat_kota: {
    icon: Building2,
    bg: 'bg-amber-100',
    text: 'text-amber-700',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  dekat_air: {
    icon: Waves,
    bg: 'bg-sky-100',
    text: 'text-sky-700',
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  pinggiran_tenang: {
    icon: Trees,
    bg: 'bg-emerald-100',
    text: 'text-emerald-700',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
};

export function HouseSheet({
  isOpen,
  house,
  citizenshipName,
  gold,
  diamond,
  walletCurrency,
  walletAmount,
  hasKtp,
  suggestions,
  isScanningSuggestions,
  rerollsUsedToday,
  onRequestSuggestions,
  onRerollSuggestions,
  onViewSuggestion,
  onClose,
  onFlyToHouse,
  onStartUpgrade,
  onInstantFinish,
  onTradeGold,
}: HouseSheetProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !house || house.buildEndsAt === null) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isOpen, house?.buildEndsAt]);

  if (!isOpen) return null;

  const isBuilding =
    house !== null &&
    house.pendingLevel !== null &&
    house.buildEndsAt !== null &&
    house.buildEndsAt > nowMs;

  const currentDef = house ? getHouseLevelDef(house.level) : null;
  const nextDef = house && house.level < 10 ? HOUSE_LEVELS[house.level] : null;
  const upgradeDiscountPct = house?.upgradeDiscountPct ?? 0;
  const housePriceIndex = getCountryPriceIndex(house?.countryCode);
  const adjustedBaseNextCost = nextDef
    ? Math.max(1, Math.round(nextDef.costGold * housePriceIndex))
    : 0;
  const effectiveNextCost = nextDef
    ? getDiscountedUpgradeCost(nextDef.costGold, upgradeDiscountPct, housePriceIndex)
    : 0;
  const pendingDef =
    isBuilding && house?.pendingLevel ? getHouseLevelDef(house.pendingLevel) : null;

  const remainingMs = isBuilding && house?.buildEndsAt ? Math.max(0, house.buildEndsAt - nowMs) : 0;
  const totalBuildMs =
    isBuilding && house?.buildStartedAt !== null && house?.buildEndsAt !== null
      ? Math.max(1000, house.buildEndsAt - house.buildStartedAt)
      : 1000;
  const buildProgressPct = isBuilding
    ? Math.min(100, Math.max(0, ((totalBuildMs - remainingMs) / totalBuildMs) * 100))
    : 0;
  const diamondCost = isBuilding ? getInstantFinishDiamondCost(remainingMs) : 0;
  const canAffordGold = nextDef ? gold >= effectiveNextCost : false;
  const canAffordDiamond = diamond >= diamondCost;
  const rerollsLeft = Math.max(0, MAX_DAILY_SUGGESTION_REROLLS - rerollsUsedToday);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Rumah Saya"
    >
      <div
        className="absolute inset-0 bg-slate-900/28 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
      />

      <div className="relative w-full max-w-lg max-h-[84dvh] md:mb-4 bg-white rounded-t-3xl md:rounded-3xl shadow-[0_-10px_40px_rgba(15,23,42,0.16)] flex flex-col overflow-hidden animate-sheet-up">
        <div className="flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-200" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 pt-1 pb-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <Home className="w-5 h-5" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <h2 className="text-[18px] font-extrabold tracking-tight text-slate-900 truncate">
                Rumah Saya
              </h2>
              <p className="text-[12px] font-medium text-slate-500 truncate">
                {currentDef
                  ? `Level ${house?.level} dari 10 · ${currentDef.name}`
                  : suggestions.length > 0
                    ? `3 saran rumah di ibukota ${citizenshipName}`
                    : 'Pilih rumah pertamamu gratis'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup menu rumah"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="h-px bg-slate-100 shrink-0" />

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4 pb-safe">
          {!house || !currentDef ? (
            suggestions.length === 0 ? (
              /* Main Suggestion Entry CTA */
              <div className="py-6 px-3 text-center space-y-4">
                <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-emerald-100 to-teal-100 text-emerald-700 flex items-center justify-center shadow-inner">
                  <Home className="w-8 h-8" strokeWidth={2} />
                </div>
                <div>
                  <h3 className="text-[16.5px] font-extrabold text-slate-900">
                    Temukan Rumah Pertamamu
                  </h3>
                  <p className="mt-1.5 text-[12.5px] text-slate-500 leading-relaxed max-w-[300px] mx-auto">
                    Sistem akan memindai bangunan di ibukota {citizenshipName} dan memilihkan 3 lokasi terbaik: Dekat Pusat Kota, Dekat Air, dan Pinggiran Tenang.
                  </p>
                </div>

                <button
                  type="button"
                  data-tutorial="house-suggest-btn"
                  disabled={isScanningSuggestions}
                  onClick={onRequestSuggestions}
                  className="w-full h-12 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 active:scale-[0.98] disabled:opacity-75 text-white text-[14.5px] font-extrabold shadow-[0_8px_22px_rgba(5,150,105,0.3)] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  {isScanningSuggestions ? (
                    <>
                      <Loader2 className="w-4.5 h-4.5 animate-spin" />
                      <span>Memindai ibukota…</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4.5 h-4.5" />
                      <span>Minta Saran Rumah</span>
                    </>
                  )}
                </button>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Atau cari manual dengan mengetuk bangunan ≤ 1.000 m² di {citizenshipName} langsung di peta.
                </p>
              </div>
            ) : (
              /* 3 Suggested House Cards + Reroll Button */
              <div className="space-y-3">
                {suggestions.map((sug) => {
                  const meta = CATEGORY_META[sug.category];
                  const Icon = meta.icon;
                  const isRare = sug.tier.id === 'sangat_langka';
                  return (
                    <div
                      key={sug.key}
                      className="rounded-2xl bg-slate-50/90 border border-slate-200/80 p-3 flex flex-col gap-2.5 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl ${meta.bg} ${meta.text} flex items-center justify-center shrink-0`}
                          >
                            <Icon className="w-5 h-5" strokeWidth={2.2} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[14px] font-extrabold text-slate-900">
                                {sug.categoryLabel}
                              </span>
                              <span
                                className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-black ${
                                  isRare
                                    ? 'bg-gradient-to-r from-amber-400 to-yellow-400 text-amber-950'
                                    : sug.tier.id === 'kecil'
                                      ? 'bg-sky-100 text-sky-800'
                                      : 'bg-slate-200/80 text-slate-700'
                                }`}
                              >
                                {isRare && <Sparkles className="w-2.5 h-2.5" />}
                                {sug.tier.label}
                              </span>
                            </div>

                            <p className="text-[11.5px] font-semibold text-slate-600 mt-0.5 tabular-nums">
                              {formatAreaM2(sug.areaM2)} · {formatDistanceFromCenter(sug.distanceFromCenterM)}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onViewSuggestion(sug)}
                          className="h-9 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 active:scale-[0.97] text-white text-[12px] font-extrabold inline-flex items-center gap-1 shrink-0 shadow-sm transition-all cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Lihat
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-bold">
                        <span className={`px-2 py-0.5 rounded-md border ${meta.badge}`}>
                          {sug.categoryBonusLabel}
                        </span>
                        {sug.tier.incomeBonusPct > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                            Bonus {sug.tier.label}: +{sug.tier.incomeBonusPct}%
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                <div className="pt-1 space-y-2">
                  <button
                    type="button"
                    disabled={rerollsLeft <= 0 || isScanningSuggestions}
                    onClick={onRerollSuggestions}
                    className={`w-full h-11 rounded-xl text-[13px] font-extrabold inline-flex items-center justify-center gap-2 transition-all ${
                      rerollsLeft > 0 && !isScanningSuggestions
                        ? 'bg-slate-900 hover:bg-slate-800 active:scale-[0.98] text-white cursor-pointer'
                        : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {isScanningSuggestions ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Mencari pilihan lain…</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-4 h-4" />
                        <span>
                          Saran Lain (Sisa {rerollsLeft}/{MAX_DAILY_SUGGESTION_REROLLS})
                        </span>
                      </>
                    )}
                  </button>

                  <p className="text-[11px] text-slate-400 text-center">
                    {rerollsLeft > 0
                      ? 'Jatah ganti saran direset otomatis setiap hari.'
                      : 'Jatah Saran Lain hari ini habis. Kamu tetap bisa memilih 3 saran di atas atau mengetuk bangunan manual.'}
                  </p>
                </div>
              </div>
            )
          ) : (
            <>
              {/* Model preview matching current level */}
              {(() => {
                const derivedTier = getHouseTier(house.baseAreaM2);
                const tierId = house.tier ?? derivedTier.id;
                const tierLabel = house.tierLabel ?? derivedTier.label;
                const tierBonusPct =
                  typeof house.incomeBonusPct === 'number'
                    ? house.incomeBonusPct
                    : derivedTier.incomeBonusPct;
                return (
                  <div className="relative rounded-2xl overflow-hidden border border-slate-100 shadow-sm">
                    <HouseModelPreview level={house.level} className="w-full h-40 block" />
                    <div
                      data-tutorial="house-level-badge"
                      className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/92 backdrop-blur-sm border border-white text-[11px] font-extrabold text-slate-800 shadow-sm"
                    >
                      <span>Level {house.level} dari 10</span>
                    </div>
                    <div
                      className={`absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-black shadow-sm ${
                        tierId === 'sangat_langka'
                          ? 'bg-gradient-to-r from-amber-400 to-yellow-400 text-amber-950'
                          : tierId === 'kecil'
                            ? 'bg-sky-100/95 text-sky-900 border border-sky-200'
                            : 'bg-white/92 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {tierId === 'sangat_langka' && <Sparkles className="w-3 h-3" />}
                      <span>
                        {tierLabel} · +{tierBonusPct}%
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Name & saved category bonus */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[17px] font-extrabold text-slate-900">
                    {currentDef.name}
                  </h3>
                  <button
                    type="button"
                    data-tutorial="house-fly-btn"
                    onClick={onFlyToHouse}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-[12px] font-bold shrink-0 transition-colors cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5 text-teal-600" />
                    Terbang ke Rumah
                  </button>
                </div>

                {house.category && house.categoryLabel && (
                  <div
                    className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 text-[12px] font-bold ${
                      CATEGORY_META[house.category].badge
                    }`}
                  >
                    <span className="truncate">{house.categoryLabel}</span>
                    <span className="shrink-0">{house.categoryBonusLabel}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                    <MapPin className="w-4 h-4 text-teal-600 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Lokasi
                      </p>
                      <p className="text-[12px] font-bold text-slate-800 truncate">
                        {house.countryName} · {house.cityName}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 min-w-0">
                    <Ruler className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Luas Dasar & Bonus
                      </p>
                      <p className="text-[12px] font-bold text-slate-800 tabular-nums truncate">
                        {formatAreaM2(house.baseAreaM2)} · +
                        {(typeof house.incomeBonusPct === 'number'
                          ? house.incomeBonusPct
                          : getHouseTier(house.baseAreaM2).incomeBonusPct) +
                          (house.categoryIncomeBonusPct ?? 0)}
                        %
                      </p>
                    </div>
                  </div>
                  <div className="col-span-2 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Status Rumah
                    </span>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 text-[11.5px] font-extrabold">
                      {getHouseStatusLabel(house.status)}
                    </span>
                  </div>
                </div>

                <HouseExternalLinks house={house} />
              </div>

              {/* Construction / Upgrade Section */}
              {isBuilding && pendingDef ? (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-extrabold text-amber-950 truncate">
                        Membangun: Lv.{pendingDef.level} {pendingDef.name}
                      </p>
                      <p className="text-[11px] font-semibold text-amber-700 inline-flex items-center gap-1 mt-0.5 tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        Sisa waktu: {formatRemainingTime(remainingMs)}
                      </p>
                    </div>
                    <span className="text-[12px] font-black text-amber-800 tabular-nums shrink-0">
                      {Math.round(buildProgressPct)}%
                    </span>
                  </div>

                  <div className="h-2.5 rounded-full bg-white/90 border border-amber-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-500"
                      style={{ width: `${buildProgressPct}%` }}
                    />
                  </div>

                  <button
                    type="button"
                    disabled={!canAffordDiamond}
                    onClick={onInstantFinish}
                    className={`w-full h-11 rounded-xl text-[13px] font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                      canAffordDiamond
                        ? 'bg-sky-600 hover:bg-sky-700 active:scale-[0.98] text-white shadow-sm cursor-pointer'
                        : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Diamond className="w-4 h-4 shrink-0" />
                    <span>Selesaikan Sekarang ({diamondCost} Diamond)</span>
                  </button>
                  {!canAffordDiamond && (
                    <p className="text-[11px] font-semibold text-amber-800 text-center">
                      Diamond belum cukup (butuh {diamondCost}, kamu punya {diamond}).
                    </p>
                  )}
                </div>
              ) : nextDef ? (
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                        Level Berikutnya
                      </p>
                      <p className="text-[14px] font-extrabold text-slate-900 truncate">
                        Lv.{nextDef.level} · {nextDef.name}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[12.5px] font-extrabold text-amber-700 tabular-nums">
                        {effectiveNextCost} Gold
                        {upgradeDiscountPct > 0 && (
                          <span className="ml-1 text-[10px] line-through text-slate-400">
                            {adjustedBaseNextCost}
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {nextDef.durationLabel}
                        {upgradeDiscountPct > 0 && ` · Hemat ${upgradeDiscountPct}%`}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!canAffordGold}
                    onClick={onStartUpgrade}
                    className={`w-full h-11 rounded-xl text-[13px] font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                      canAffordGold
                        ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 active:scale-[0.98] text-white shadow-[0_6px_16px_rgba(245,158,11,0.3)] cursor-pointer'
                        : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <ArrowUpCircle className="w-4 h-4 shrink-0" />
                    <span>
                      {canAffordGold
                        ? `Naik ke Level ${nextDef.level} (${effectiveNextCost} Gold)`
                        : `Kurang ${effectiveNextCost - gold} Gold`}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl bg-gradient-to-r from-amber-50 to-yellow-50 border border-amber-200 p-3.5 flex items-center justify-center gap-2 text-amber-900">
                  <Crown className="w-5 h-5 text-amber-500 shrink-0" />
                  <span className="text-[13px] font-extrabold">
                    Level Maksimal · Istana Terranoova
                  </span>
                </div>
              )}

              {/* Tukar Gold */}
              <GoldExchangeCard
                gold={gold}
                walletCurrency={walletCurrency}
                walletAmount={walletAmount}
                hasKtp={hasKtp}
                onTradeGold={onTradeGold}
              />

              {/* Compact 10-level roadmap */}
              <div className="pt-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Daftar 10 Level Rumah
                </p>
                <div className="grid grid-cols-1 divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-white overflow-hidden">
                  {HOUSE_LEVELS.map((lvl) => {
                    const reached = house.level >= lvl.level;
                    const isCurrent = house.level === lvl.level;
                    return (
                      <div
                        key={lvl.level}
                        className={`flex items-center justify-between gap-2 px-3 py-2 text-[12px] ${
                          isCurrent ? 'bg-emerald-50/80' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center shrink-0 tabular-nums ${
                              reached
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {lvl.level}
                          </span>
                          <span
                            className={`truncate ${
                              isCurrent
                                ? 'font-extrabold text-emerald-900'
                                : reached
                                  ? 'font-semibold text-slate-800'
                                  : 'font-medium text-slate-500'
                            }`}
                          >
                            {lvl.name}
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                          {lvl.costGold === 0
                            ? 'Gratis'
                            : `${Math.max(1, Math.round(lvl.costGold * housePriceIndex))} Gold · ${lvl.durationLabel}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {(!house || !currentDef) && (
            <GoldExchangeCard
              gold={gold}
              walletCurrency={walletCurrency}
              walletAmount={walletAmount}
              hasKtp={hasKtp}
              onTradeGold={onTradeGold}
            />
          )}
        </div>
      </div>
    </div>
  );
}
