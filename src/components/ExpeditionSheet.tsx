import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Home,
  IdCard,
  Loader2,
  Lock,
  MapPin,
  Navigation,
  NavigationOff,
  Package,
  Route,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import {
  EXPEDITION_VEHICLE_LIST,
  EXPEDITION_VEHICLES,
  formatDurationShort,
  formatSignedWalletAmount,
  generateExpeditionOrders,
  getBoardRefreshRemainingMs,
  getBoardWindowIndex,
  getExpeditionLevelFromOrders,
  getExpeditionNextLevelAt,
  getExpeditionProgressState,
  getExpeditionRentalCostLocal,
  getExpeditionTitleLabel,
  getExpeditionVehicleCostLocal,
  type ActiveExpedition,
  type ExpeditionOrder,
  type ExpeditionVehicleId,
} from '../data/expedition';
import {
  getLiveLockReason,
  type ActiveActivityInfo,
} from '../data/activeActivity';
import { formatLessonCooldown, type StudyingLevel } from '../data/education';
import { formatWalletAmount, roundPayNominal } from '../data/jobs';
import {
  getDailyEarningsSummary,
  type DailyEarningsState,
} from '../data/dailyEarnings';
import type { PlayerHouse, PlayerKtp } from '../utils/playerStorage';

interface ExpeditionSheetProps {
  isOpen: boolean;
  uid: string | null;
  ktp: PlayerKtp | null;
  house: PlayerHouse | null;
  walletCurrency: string;
  walletAmount: number;
  ownedVehicle: ExpeditionVehicleId | null;
  totalOrders: number;
  activeTrip: ActiveExpedition | null;
  dailyEarnings?: DailyEarningsState | null;
  blockingActivity?: ActiveActivityInfo | null;
  studyCooldown?: { level: StudyingLevel; cooldownEndsAt: number } | null;
  isFollowingTruck: boolean;
  onClose: () => void;
  onRequestKtp: () => void;
  onRequestHouse: () => void;
  onBuyVehicle: (vehicleId: ExpeditionVehicleId) => Promise<void>;
  onTakeOrder: (order: ExpeditionOrder) => Promise<{ ok: boolean; error?: string }>;
  onCompleteOrder: () => Promise<void>;
  onCancelOrder: () => Promise<void>;
  onToggleFollowTruck: () => void;
}

function getTakenOrdersKey(uid: string | null, boardWindow: number): string {
  return `terranoova_exp_taken_${uid || 'anon'}_${boardWindow}`;
}

export function getTakenOrderIds(uid: string | null, boardWindow: number): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getTakenOrdersKey(uid, boardWindow));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function markOrderIdTaken(uid: string | null, boardWindow: number, orderId: string): string[] {
  const existing = getTakenOrderIds(uid, boardWindow);
  if (existing.includes(orderId)) return existing;
  const next = [...existing, orderId];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getTakenOrdersKey(uid, boardWindow), JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

export function ExpeditionSheet({
  isOpen,
  uid,
  ktp,
  house,
  walletCurrency,
  walletAmount,
  ownedVehicle,
  totalOrders,
  activeTrip,
  dailyEarnings = null,
  blockingActivity = null,
  studyCooldown = null,
  isFollowingTruck,
  onClose,
  onRequestKtp,
  onRequestHouse,
  onBuyVehicle,
  onTakeOrder,
  onCompleteOrder,
  onCancelOrder,
  onToggleFollowTruck,
}: ExpeditionSheetProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [buyingId, setBuyingId] = useState<ExpeditionVehicleId | null>(null);
  const [takingOrderId, setTakingOrderId] = useState<string | null>(null);
  const [isCompleting, setIsCompleting] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [takenOrderIds, setTakenOrderIds] = useState<string[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartYRef = useRef<number | null>(null);
  const actionLockRef = useRef(false);

  const boardWindow = getBoardWindowIndex(nowMs);

  useEffect(() => {
    if (!isOpen) {
      setConfirmCancel(false);
      setActionError(null);
      setDragOffsetY(0);
      setIsDragging(false);
      dragStartYRef.current = null;
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setTakenOrderIds(getTakenOrderIds(uid, boardWindow));
  }, [isOpen, uid, boardWindow]);

  const handleDragStart = (clientY: number) => {
    dragStartYRef.current = clientY;
    setIsDragging(true);
  };

  const handleDragMove = (clientY: number) => {
    if (dragStartYRef.current === null) return;
    const delta = clientY - dragStartYRef.current;
    if (delta > 0) {
      setDragOffsetY(delta);
    } else {
      setDragOffsetY(0);
    }
  };

  const handleDragEnd = () => {
    if (dragStartYRef.current === null) return;
    const shouldClose = dragOffsetY > 72;
    dragStartYRef.current = null;
    setIsDragging(false);
    setDragOffsetY(0);
    if (shouldClose) {
      onClose();
    }
  };

  const effectiveCurrency = (walletCurrency || 'USD').toUpperCase();
  const level = getExpeditionLevelFromOrders(totalOrders);
  const nextLevelAt = getExpeditionNextLevelAt(level);
  const titleLabel = getExpeditionTitleLabel(totalOrders);
  const rentalCostLocal = getExpeditionRentalCostLocal(effectiveCurrency);
  const refreshMs = getBoardRefreshRemainingMs(nowMs);

  const orders = useMemo(() => {
    if (!ktp || !house) return [];
    return generateExpeditionOrders({
      countryCode: ktp.countryCode,
      currencyCode: effectiveCurrency,
      garageLng: house.lng,
      garageLat: house.lat,
      ownedVehicle,
      nowMs: boardWindow * 10 * 60 * 1000,
    });
  }, [ktp?.countryCode, house?.lng, house?.lat, effectiveCurrency, ownedVehicle, boardWindow]);

  if (!isOpen) return null;

  const tripPos = activeTrip ? getExpeditionProgressState(activeTrip, nowMs) : null;
  const currentVehicleDef = ownedVehicle ? EXPEDITION_VEHICLES[ownedVehicle] : null;

  const handleBuy = async (vehicleId: ExpeditionVehicleId) => {
    if (actionLockRef.current || buyingId) return;
    actionLockRef.current = true;
    setBuyingId(vehicleId);
    try {
      await onBuyVehicle(vehicleId);
    } finally {
      actionLockRef.current = false;
      setBuyingId(null);
    }
  };

  const handleTake = async (order: ExpeditionOrder) => {
    if (activeTrip || actionLockRef.current || takingOrderId || takenOrderIds.includes(order.orderId)) {
      return;
    }
    actionLockRef.current = true;
    setActionError(null);
    setTakingOrderId(order.orderId);
    try {
      const result = await onTakeOrder(order);
      if (result.ok) {
        setTakenOrderIds(markOrderIdTaken(uid, boardWindow, order.orderId));
      } else {
        setActionError(
          result.error
            ? `Gagal mengambil order: ${result.error}`
            : 'Gagal mengambil order: kesalahan tidak diketahui.',
        );
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      setActionError(`Gagal mengambil order: ${raw}`);
    } finally {
      actionLockRef.current = false;
      setTakingOrderId(null);
    }
  };

  const handleComplete = async () => {
    if (!activeTrip || !tripPos?.isFinished || actionLockRef.current || isCompleting) return;
    actionLockRef.current = true;
    setIsCompleting(true);
    try {
      await onCompleteOrder();
    } finally {
      actionLockRef.current = false;
      setIsCompleting(false);
    }
  };

  const handleCancel = async () => {
    if (!activeTrip || actionLockRef.current || isCancelling) return;
    actionLockRef.current = true;
    setIsCancelling(true);
    try {
      await onCancelOrder();
      setConfirmCancel(false);
    } finally {
      actionLockRef.current = false;
      setIsCancelling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Halaman Ekspedisi"
    >
      <div
        className="absolute inset-0 bg-slate-900/28 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
      />

      <div
        className={`relative w-full max-w-lg max-h-[70dvh] md:mb-4 bg-white rounded-t-3xl md:rounded-3xl shadow-[0_-10px_40px_rgba(15,23,42,0.16)] flex flex-col overflow-hidden ${
          isDragging ? '' : 'transition-transform duration-200 animate-sheet-up'
        }`}
        style={dragOffsetY > 0 ? { transform: `translateY(${dragOffsetY}px)` } : undefined}
      >
        {/* Drag handle & Header (swipe down to close) */}
        <div
          className="shrink-0 touch-none select-none cursor-grab active:cursor-grabbing"
          onTouchStart={(e) => handleDragStart(e.touches[0].clientY)}
          onTouchMove={(e) => handleDragMove(e.touches[0].clientY)}
          onTouchEnd={handleDragEnd}
          onTouchCancel={handleDragEnd}
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            handleDragStart(e.clientY);
          }}
          onPointerMove={(e) => handleDragMove(e.clientY)}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
        >
          <div className="flex justify-center pt-2.5 pb-1">
            <div className="w-11 h-1.5 rounded-full bg-slate-300" />
          </div>

          <div className="flex items-center justify-between gap-3 px-4 pt-1 pb-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-orange-500 to-red-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Truck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-[17px] font-extrabold tracking-tight text-slate-900 truncate">
                  Ekspedisi
                </h2>
                <p className="text-[11px] font-semibold text-slate-500 truncate">
                  Logistik peta asli · Lv.{level} {titleLabel}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup papan order ekspedisi"
              className="h-9 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[12px] font-bold inline-flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Tutup</span>
            </button>
          </div>
        </div>

        {!ktp ? (
          <div className="px-5 py-10 text-center pb-safe">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mb-3">
              <IdCard className="w-7 h-7" />
            </div>
            <h3 className="text-[16px] font-extrabold text-slate-900">
              Buat KTP Terlebih Dahulu
            </h3>
            <p className="mt-1.5 text-[12.5px] text-slate-600 max-w-[280px] mx-auto">
              Kamu perlu memiliki KTP untuk membuka papan order logistik negara tempat tinggalmu.
            </p>
            <button
              type="button"
              onClick={onRequestKtp}
              className="mt-5 inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[13px] font-bold cursor-pointer"
            >
              <IdCard className="w-4 h-4" />
              Urus KTP Sekarang
            </button>
          </div>
        ) : !house ? (
          <div className="px-5 py-10 text-center pb-safe">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center mb-3">
              <Home className="w-7 h-7" />
            </div>
            <h3 className="text-[16px] font-extrabold text-slate-900">
              Klaim Rumah Terlebih Dahulu
            </h3>
            <p className="mt-1.5 text-[12.5px] text-slate-600 max-w-[280px] mx-auto">
              Kota rumahmu menjadi kota garasi armada Ekspedisi. Klaim rumah dulu sebelum mengambil order.
            </p>
            <button
              type="button"
              onClick={onRequestHouse}
              className="mt-5 inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-[13px] font-bold cursor-pointer"
            >
              <Home className="w-4 h-4" />
              Buka Menu Rumah
            </button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-6 space-y-3.5 pb-safe">
            {actionError && (
              <div
                role="alert"
                className="rounded-2xl bg-rose-50 border border-rose-300 px-3 py-2.5 flex items-start justify-between gap-2 text-rose-800"
              >
                <p className="text-[11.5px] font-bold leading-snug break-words min-w-0">
                  {actionError}
                </p>
                <button
                  type="button"
                  onClick={() => setActionError(null)}
                  aria-label="Tutup pesan error"
                  className="w-6 h-6 rounded-lg flex items-center justify-center hover:bg-rose-100 shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Active Trip Panel (always shown at top during active trip) */}
            {activeTrip && tripPos && (
              <div
                className={`rounded-2xl border p-3.5 ${
                  tripPos.isFinished
                    ? 'bg-emerald-50 border-emerald-300 shadow-[0_6px_18px_rgba(16,185,129,0.14)]'
                    : 'bg-orange-50/75 border-orange-200/90'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-extrabold uppercase tracking-wide text-orange-700">
                      {tripPos.isFinished ? 'Perjalanan Selesai!' : 'Perjalanan Aktif'}
                    </p>
                    <p className="text-[14.5px] font-black text-slate-900 truncate">
                      {activeTrip.cargo}
                    </p>
                    <p className="text-[11.5px] font-semibold text-slate-700 truncate">
                      {activeTrip.fromCity} → {activeTrip.toCity} ({activeTrip.deliveryKm.toFixed(1)} km)
                    </p>
                  </div>

                  <span
                    className={`px-2 py-1 rounded-xl text-[12px] font-black tabular-nums shrink-0 ${
                      tripPos.isFinished
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white border border-orange-300 text-orange-800'
                    }`}
                  >
                    {tripPos.isFinished ? 'Tiba' : formatDurationShort(tripPos.remainingMs / 1000)}
                  </span>
                </div>

                <div className="mt-2.5 h-2 rounded-full bg-white border border-slate-200/80 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      tripPos.isFinished ? 'bg-emerald-500' : 'bg-gradient-to-r from-orange-500 to-amber-400'
                    }`}
                    style={{ width: `${Math.round(tripPos.progress * 100)}%` }}
                  />
                </div>

                <div className="mt-2 flex items-center justify-between text-[11px] font-bold">
                  <span className="text-slate-600 tabular-nums">
                    Sisa {tripPos.remainingKm.toFixed(1)} km
                  </span>
                  <span
                    className={`tabular-nums ${
                      activeTrip.net < 0 ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    Untung bersih {formatSignedWalletAmount(activeTrip.net, effectiveCurrency)}
                  </span>
                </div>

                <div className="mt-3 flex flex-col gap-2">
                  {tripPos.isFinished ? (
                    <button
                      type="button"
                      disabled={isCompleting}
                      onClick={handleComplete}
                      className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[13px] font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                    >
                      {isCompleting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      Selesaikan Order ({formatSignedWalletAmount(activeTrip.net, effectiveCurrency)})
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onToggleFollowTruck();
                        onClose();
                      }}
                      className="w-full h-10 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-[12.5px] font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      {isFollowingTruck ? (
                        <>
                          <NavigationOff className="w-4 h-4" />
                          Lepas Kamera
                        </>
                      ) : (
                        <>
                          <Navigation className="w-4 h-4" />
                          Ikuti Truk di Peta
                        </>
                      )}
                    </button>
                  )}

                  {!confirmCancel ? (
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(true)}
                      className="w-full h-9 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11.5px] font-bold cursor-pointer"
                    >
                      Batalkan Order
                    </button>
                  ) : (
                    <div className="rounded-xl bg-rose-50 border border-rose-300 p-2.5 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-rose-800 leading-tight">
                        Yakin batal? Order hangus, tidak dapat bayaran, dan truk kembali ke garasi.
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmCancel(false)}
                          className="h-8 px-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                        >
                          Tidak
                        </button>
                        <button
                          type="button"
                          disabled={isCancelling}
                          onClick={handleCancel}
                          className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                        >
                          {isCancelling ? '…' : 'Batalkan'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Garage & Profile Summary */}
            <div className="rounded-2xl bg-gradient-to-br from-orange-50 via-amber-50/70 to-white border border-orange-200/80 p-3.5">
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="text-[10.5px] font-bold uppercase tracking-wide text-orange-700 flex items-center gap-1">
                    <MapPin className="w-3 h-3 shrink-0" />
                    Kota Garasi
                  </p>
                  <p className="text-[15px] font-black text-slate-900 truncate">
                    {house.cityName}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-600">
                    {currentVehicleDef
                      ? `${currentVehicleDef.emoji} ${currentVehicleDef.name} (×${currentVehicleDef.payMultiplier})`
                      : `🛻 Sewa Pickup (${formatWalletAmount(rentalCostLocal, effectiveCurrency)}/order)`}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-[10.5px] font-bold uppercase tracking-wide text-emerald-700 flex items-center justify-end gap-1">
                    <Wallet className="w-3 h-3 shrink-0" />
                    Saldo Dompet
                  </p>
                  <p className="text-[14.5px] font-black text-emerald-900 tabular-nums">
                    {formatWalletAmount(walletAmount, effectiveCurrency)}
                  </p>
                </div>
              </div>

              <div className="mt-2.5 pt-2.5 border-t border-orange-200/60 flex items-center justify-between gap-2 text-[11px] font-bold">
                <span className="text-orange-900">
                  Lv.{level} · {titleLabel}
                </span>
                <span className="text-slate-600 tabular-nums">
                  {totalOrders} order selesai
                  {nextLevelAt !== null ? ` · Lv.${level + 1} di ${nextLevelAt}` : ' · Maks'}
                </span>
              </div>
            </div>

            {/* Order Board (hidden while an expedition is active) */}
            {!activeTrip && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <h3 className="text-[13.5px] font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-orange-600" />
                  Papan Order ({orders.length})
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  Refresh {formatDurationShort(refreshMs / 1000)}
                </span>
              </div>

              {(() => {
                const dailySummary = getDailyEarningsSummary(dailyEarnings);
                return (
                  <p
                    className={`px-1 text-[11px] font-bold tabular-nums ${
                      dailySummary.remainingFull > 0 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {dailySummary.shortNote}
                  </p>
                );
              })()}

              {blockingActivity ? (
                <div className="rounded-2xl bg-amber-50 border border-amber-300 px-3 py-2.5 flex items-start gap-2 text-amber-900">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-[11.5px] font-bold leading-snug">
                    {blockingActivity.kind === 'study' &&
                    (blockingActivity.studyPhase === 'quiz_ready' ||
                      blockingActivity.studyPhase === 'quiz_active')
                      ? getLiveLockReason(blockingActivity, nowMs, 'expedition')
                      : `Order tidak bisa diambil dulu. ${getLiveLockReason(blockingActivity, nowMs, 'expedition')}`}
                  </p>
                </div>
              ) : studyCooldown && studyCooldown.cooldownEndsAt > nowMs ? (
                <div className="rounded-2xl bg-sky-50 border border-sky-200 px-3 py-2 flex items-start gap-2 text-sky-900">
                  <Clock className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                  <p className="text-[11px] font-semibold leading-snug tabular-nums">
                    Sedang jeda kuis {studyCooldown.level} ({formatLessonCooldown(studyCooldown.cooldownEndsAt - nowMs)}) — tidak terkunci, kamu bebas mengambil order Ekspedisi.
                  </p>
                </div>
              ) : null}

              {orders.map((order, orderIdx) => {
                const alreadyTaken = takenOrderIds.includes(order.orderId);
                const isTakingThis = takingOrderId === order.orderId;
                const isBlockedByOther = Boolean(blockingActivity);
                const isDisabled =
                  Boolean(activeTrip) || isBlockedByOther || alreadyTaken || takingOrderId !== null;
                const dailySummary = getDailyEarningsSummary(dailyEarnings);
                const effectiveNet =
                  order.net > 0
                    ? roundPayNominal(order.net * dailySummary.nextMultiplier, effectiveCurrency)
                    : order.net;
                const isLoss = effectiveNet < 0;

                return (
                  <article
                    key={order.orderId}
                    className={`rounded-2xl border p-3 transition-colors ${
                      alreadyTaken
                        ? 'bg-slate-50 border-slate-200/80 opacity-65'
                        : 'bg-white border-slate-200/90'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[13.5px] font-extrabold text-slate-900">
                            {order.cargo}
                          </span>
                          {order.isRental && (
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[9.5px] font-bold">
                              Sewa Pickup
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11.5px] font-semibold text-slate-700 flex items-center gap-1">
                          <Route className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                          <span>
                            {order.fromCity} → {order.toCity}
                          </span>
                        </p>
                        <p className="mt-0.5 text-[10.5px] font-medium text-slate-500 tabular-nums">
                          Kosong {order.emptyKm.toFixed(1)} km · Antar {order.deliveryKm.toFixed(1)} km · ±{formatDurationShort(order.estimatedDurationSec)}
                        </p>
                      </div>

                      <button
                        type="button"
                        data-tutorial={orderIdx === 0 && !alreadyTaken ? 'expedition-take-btn' : undefined}
                        disabled={isDisabled}
                        onClick={() => handleTake(order)}
                        className={`h-9 px-3.5 rounded-xl text-[12px] font-extrabold shrink-0 inline-flex items-center justify-center gap-1.5 transition-all ${
                          isDisabled
                            ? 'bg-slate-200/80 text-slate-500 cursor-not-allowed'
                            : 'bg-orange-600 hover:bg-orange-700 text-white shadow-sm cursor-pointer active:scale-[0.98]'
                        }`}
                      >
                        {isTakingThis ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Rute…
                          </>
                        ) : alreadyTaken ? (
                          'Diambil'
                        ) : isBlockedByOther ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            Terkunci
                          </>
                        ) : (
                          'Ambil'
                        )}
                      </button>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-slate-100 grid grid-cols-3 gap-2 text-[10.5px]">
                      <div>
                        <p className="text-slate-500 font-semibold">Bayaran</p>
                        <p className="font-extrabold text-slate-900 tabular-nums">
                          {formatWalletAmount(order.payment, effectiveCurrency)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 font-semibold">Est. Biaya</p>
                        <p className="font-extrabold text-slate-700 tabular-nums">
                          {formatWalletAmount(order.cost, effectiveCurrency)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-slate-500 font-semibold">
                          Untung Bersih{dailySummary.nextPct < 100 && order.net > 0 ? ` (${dailySummary.nextPct}%)` : ''}
                        </p>
                        <p
                          className={`font-black tabular-nums ${
                            isLoss ? 'text-rose-600' : 'text-emerald-700'
                          }`}
                        >
                          {formatSignedWalletAmount(effectiveNet, effectiveCurrency)}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
            )}

            {/* Vehicles Section */}
            <section className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <h3 className="text-[13.5px] font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-slate-700" />
                  Armada Kendaraan
                </h3>
                <span className="text-[10.5px] font-semibold text-slate-500">
                  Sewa Pickup {formatWalletAmount(rentalCostLocal, effectiveCurrency)}/order
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {EXPEDITION_VEHICLE_LIST.map((veh) => {
                  const costLocal = getExpeditionVehicleCostLocal(veh.id, effectiveCurrency);
                  const isOwned = ownedVehicle === veh.id;
                  const canAfford = walletAmount >= costLocal;
                  const shortage = Math.max(0, costLocal - walletAmount);
                  const isBuyingThis = buyingId === veh.id;

                  return (
                    <div
                      key={veh.id}
                      className={`rounded-2xl border p-2.5 flex flex-col justify-between gap-2 ${
                        isOwned
                          ? 'bg-emerald-50/70 border-emerald-300'
                          : 'bg-slate-50/70 border-slate-200/90'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[20px] leading-none">{veh.emoji}</span>
                          <span className="px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-extrabold text-orange-700">
                            ×{veh.payMultiplier}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[12.5px] font-extrabold text-slate-900">
                          {veh.name}
                        </p>
                        <p className="text-[10px] font-semibold text-slate-500">
                          {veh.capacityLabel}
                        </p>
                        <p className="mt-1 text-[11.5px] font-black text-slate-900 tabular-nums">
                          {formatWalletAmount(costLocal, effectiveCurrency)}
                        </p>
                      </div>

                      {isOwned ? (
                        <div className="h-8 rounded-xl bg-emerald-600 text-white text-[11px] font-extrabold flex items-center justify-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Dimiliki
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford || buyingId !== null}
                          onClick={() => handleBuy(veh.id)}
                          className={`h-8 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1 transition-colors ${
                            canAfford && buyingId === null
                              ? 'bg-teal-600 hover:bg-teal-700 text-white cursor-pointer'
                              : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {isBuyingThis ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : canAfford ? (
                            'Beli'
                          ) : (
                            `Kurang ${formatWalletAmount(shortage, effectiveCurrency)}`
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
