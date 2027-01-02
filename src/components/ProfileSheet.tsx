import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Backpack,
  BookOpen,
  Briefcase,
  Compass,
  Footprints,
  Gift,
  Heart,
  Home,
  IdCard,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  ReceiptText,
  RotateCcw,
  Share2,
  Sparkles,
  Stamp,
  Store,
  Trophy,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { ALL_COUNTRIES, type Country } from '../data/countries';
import {
  getLiveLockReason,
  type ActiveActivityInfo,
} from '../data/activeActivity';
import { formatWalletAmount, JOB_BY_ID, type ActiveShift } from '../data/jobs';
import {
  DEFAULT_PLAYER_STATUS,
  formatStatusCooldown,
  getActionCooldownRemainingMs,
  getMoodInfo,
  getStatusBarColorClass,
  getStatusTextColorClass,
  LOW_ENERGY_THRESHOLD,
  STATUS_ACTION_LIST,
  type PlayerStatus,
  type StatusActionId,
} from '../data/status';
import {
  getShopItemPriceLocal,
  getTotalInventoryCount,
  SHOP_ITEMS,
  type PlayerInventory,
  type ShopItemId,
} from '../data/shop';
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
  activeSubMenu?: 'kerja' | 'gajiku' | 'belajar' | 'gelar' | null;
  visibleTitlesSummary?: string | null;
  playerStatus?: PlayerStatus;
  activeActivity?: ActiveActivityInfo | null;
  inventory?: PlayerInventory;
  hasHouse?: boolean;
  focusStatusTrigger?: number;
  onPerformStatusAction?: (actionId: StatusActionId) => Promise<void>;
  onBuyShopItem?: (itemId: ShopItemId) => Promise<boolean>;
  onUseInventoryItem?: (itemId: ShopItemId) => Promise<boolean>;
  onRequestKtp?: () => void;
  onClose: () => void;
  onSelectCountry: (country: Country) => void;
  onOpenWorldSheet: () => void;
  onOpenJobs?: () => void;
  onOpenGajiku?: () => void;
  onOpenBelajar?: () => void;
  onOpenGelar?: () => void;
  canClaimDailyReward?: boolean;
  onOpenDailyReward?: () => void;
  onRestartTutorial?: () => void;
  onShare?: () => void;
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
  visibleTitlesSummary = null,
  playerStatus = DEFAULT_PLAYER_STATUS,
  activeActivity = null,
  inventory = {},
  hasHouse = false,
  focusStatusTrigger = 0,
  onPerformStatusAction,
  onBuyShopItem,
  onUseInventoryItem,
  onRequestKtp,
  onClose,
  onSelectCountry,
  onOpenWorldSheet,
  onOpenJobs,
  onOpenGajiku,
  onOpenBelajar,
  onOpenGelar,
  canClaimDailyReward = false,
  onOpenDailyReward,
  onRestartTutorial,
  onShare,
  onLogout,
}: ProfileSheetProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [activeProfileTab, setActiveProfileTab] = useState<'status' | 'tas' | 'warung'>('status');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pendingActionId, setPendingActionId] = useState<StatusActionId | null>(null);
  const [buyingItemId, setBuyingItemId] = useState<ShopItemId | null>(null);
  const [usingItemId, setUsingItemId] = useState<ShopItemId | null>(null);
  const [shopConfirmMsg, setShopConfirmMsg] = useState<string | null>(null);
  const actionLockRef = useRef(false);
  const statusSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setShopConfirmMsg(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || focusStatusTrigger <= 0) return;
    setActiveProfileTab('status');
    const id = window.setTimeout(() => {
      statusSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(id);
  }, [isOpen, focusStatusTrigger]);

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

  const energyValue = Math.max(0, Math.min(100, Math.round(playerStatus.energy)));
  const healthValue = Math.max(0, Math.min(100, Math.round(playerStatus.health)));
  const socialValue = Math.max(0, Math.min(100, Math.round(playerStatus.social)));
  const mood = getMoodInfo(playerStatus);
  const isLowEnergy = playerStatus.energy < LOW_ENERGY_THRESHOLD;

  const handleActionClick = async (actionId: StatusActionId) => {
    if (!ktp) {
      onRequestKtp?.();
      return;
    }
    if (!onPerformStatusAction || actionLockRef.current || pendingActionId) return;
    actionLockRef.current = true;
    setPendingActionId(actionId);
    try {
      await onPerformStatusAction(actionId);
      setNowMs(Date.now());
    } finally {
      actionLockRef.current = false;
      setPendingActionId(null);
    }
  };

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
              {visibleTitlesSummary && (
                <p className="text-[11px] font-bold text-amber-700 truncate">
                  {visibleTitlesSummary}
                </p>
              )}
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

        {/* Tabs: Status, Tas, Warung */}
        <div className="px-4 pb-2.5 shrink-0">
          <div
            role="tablist"
            aria-label="Menu Diri"
            className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-100/90 border border-slate-200/70"
          >
            {(() => {
              const totalBagItems = getTotalInventoryCount(inventory);
              const tabs: Array<{
                id: 'status' | 'tas' | 'warung';
                label: string;
                icon: typeof Zap;
                badge?: number;
              }> = [
                { id: 'status', label: 'Status', icon: Zap },
                { id: 'tas', label: 'Tas', icon: Backpack, badge: totalBagItems },
                { id: 'warung', label: 'Warung', icon: Store },
              ];
              return tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeProfileTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setActiveProfileTab(tab.id);
                      if (tab.id !== 'warung') setShopConfirmMsg(null);
                    }}
                    className={`h-9 rounded-xl text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      active
                        ? 'bg-white text-teal-800 shadow-[0_2px_8px_rgba(15,23,42,0.08)] border border-slate-200/70'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                    {typeof tab.badge === 'number' && tab.badge > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-teal-600 text-white text-[10px] font-black leading-none inline-flex items-center justify-center tabular-nums">
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              });
            })()}
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto overscroll-contain pb-safe">
          {activeProfileTab === 'tas' && (() => {
            const ownedItems = SHOP_ITEMS.filter((item) => (inventory[item.id] ?? 0) > 0);
            const isEnergyFull = energyValue >= 100;
            const handleUseClick = async (itemId: ShopItemId) => {
              if (!ktp) {
                onRequestKtp?.();
                return;
              }
              if (!onUseInventoryItem || usingItemId || isEnergyFull) return;
              setUsingItemId(itemId);
              try {
                await onUseInventoryItem(itemId);
              } finally {
                setUsingItemId(null);
              }
            };
            return (
              <div className="px-4 pb-5 space-y-3">
                {/* Compact Energy summary */}
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <Zap className="w-4 h-4 fill-current" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-slate-500">Energi Saat Ini</p>
                      <p className="text-[14px] font-black text-slate-900 tabular-nums">
                        {energyValue}/100 · {mood.label}
                      </p>
                    </div>
                  </div>
                  {isEnergyFull && (
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 text-[10.5px] font-extrabold shrink-0">
                      Energi penuh
                    </span>
                  )}
                </div>

                {!ktp ? (
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-center">
                    <p className="text-[13px] font-extrabold text-slate-900">
                      Buat KTP dulu untuk memakai Tas
                    </p>
                    {onRequestKtp && (
                      <button
                        type="button"
                        onClick={onRequestKtp}
                        className="mt-3 h-9 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[12px] font-bold cursor-pointer"
                      >
                        Urus KTP Sekarang
                      </button>
                    )}
                  </div>
                ) : ownedItems.length === 0 ? (
                  <div className="py-10 px-4 text-center rounded-2xl bg-slate-50/80 border border-slate-200/70">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-200/70 text-slate-500 flex items-center justify-center mb-3">
                      <Backpack className="w-6 h-6" />
                    </div>
                    <p className="text-[14px] font-extrabold text-slate-800">Tas masih kosong</p>
                    <p className="mt-1 text-[12px] text-slate-500">
                      Beli minuman atau makanan di tab Warung untuk disimpan di sini.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveProfileTab('warung')}
                      className="mt-4 inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[12px] font-bold cursor-pointer"
                    >
                      <Store className="w-3.5 h-3.5" />
                      Buka Warung
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {ownedItems.map((item) => {
                      const qty = inventory[item.id] ?? 0;
                      const isUsing = usingItemId === item.id;
                      const isDisabled = isEnergyFull || usingItemId !== null;
                      return (
                        <div
                          key={item.id}
                          className="rounded-2xl bg-white border border-slate-200/90 p-3 flex items-center justify-between gap-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)]"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200/70 flex items-center justify-center text-[24px] shrink-0">
                              {item.emoji}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[13.5px] font-extrabold text-slate-900 truncate">
                                  {item.name}
                                </span>
                                <span className="px-1.5 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-800 text-[10.5px] font-black tabular-nums shrink-0">
                                  ×{qty}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] font-bold text-emerald-700">
                                {item.effectSummary}
                              </p>
                              {isEnergyFull && (
                                <p className="mt-0.5 text-[10.5px] font-semibold text-amber-700">
                                  Energi penuh
                                </p>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isDisabled}
                            onClick={() => handleUseClick(item.id)}
                            className={`h-9 px-3.5 rounded-xl text-[12px] font-extrabold shrink-0 inline-flex items-center justify-center gap-1.5 transition-colors ${
                              isDisabled
                                ? 'bg-slate-200/80 text-slate-500 cursor-not-allowed'
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm cursor-pointer active:scale-[0.98]'
                            }`}
                          >
                            {isUsing ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : isEnergyFull ? (
                              'Penuh'
                            ) : (
                              'Pakai'
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {activeProfileTab === 'warung' && (() => {
            const effectiveCurrency = (walletCurrency || 'USD').toUpperCase();
            const citizenCountry = ktp
              ? ALL_COUNTRIES.find((c) => c.code === ktp.countryCode)
              : null;
            const handleBuyClick = async (itemId: ShopItemId) => {
              if (!ktp) {
                onRequestKtp?.();
                return;
              }
              if (!onBuyShopItem || buyingItemId) return;
              setBuyingItemId(itemId);
              setShopConfirmMsg(null);
              try {
                const ok = await onBuyShopItem(itemId);
                if (ok) {
                  const bought = SHOP_ITEMS.find((i) => i.id === itemId);
                  setShopConfirmMsg(`${bought?.name ?? 'Barang'} masuk Tas!`);
                }
              } finally {
                setBuyingItemId(null);
              }
            };
            return (
              <div className="px-4 pb-5 space-y-3">
                {/* Wallet header */}
                <div className="rounded-2xl bg-gradient-to-br from-emerald-50 via-teal-50 to-sky-50 border border-emerald-200/80 p-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <Wallet className="w-4.5 h-4.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-bold uppercase tracking-wide text-emerald-700">
                        Dompet {citizenCountry?.name ?? ktp?.countryCode ?? ''}
                      </p>
                      <p className="text-[15px] font-black text-emerald-950 tabular-nums truncate">
                        {formatWalletAmount(walletAmount, effectiveCurrency)}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-500 text-right shrink-0">
                    Bayar dari Dompet
                    <br />
                    bukan Gold/Diamond
                  </span>
                </div>

                {shopConfirmMsg && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-3 py-2 flex items-center justify-between gap-2 text-[11.5px] font-bold text-emerald-900">
                    <span>{shopConfirmMsg}</span>
                    <button
                      type="button"
                      onClick={() => setActiveProfileTab('tas')}
                      className="text-teal-700 hover:text-teal-900 underline shrink-0 cursor-pointer"
                    >
                      Lihat Tas
                    </button>
                  </div>
                )}

                {!ktp ? (
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-center">
                    <p className="text-[13px] font-extrabold text-slate-900">
                      Buat KTP dulu untuk belanja di Warung
                    </p>
                    {onRequestKtp && (
                      <button
                        type="button"
                        onClick={onRequestKtp}
                        className="mt-3 h-9 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[12px] font-bold cursor-pointer"
                      >
                        Urus KTP Sekarang
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {SHOP_ITEMS.map((item) => {
                      const priceLocal = getShopItemPriceLocal(item.id, effectiveCurrency, ktp.countryCode);
                      const canAfford = walletAmount >= priceLocal;
                      const shortage = Math.max(0, priceLocal - walletAmount);
                      const ownedQty = inventory[item.id] ?? 0;
                      const isBuying = buyingItemId === item.id;
                      const isDisabled = !canAfford || buyingItemId !== null;
                      return (
                        <div
                          key={item.id}
                          className="rounded-2xl bg-white border border-slate-200/90 p-3 flex flex-col gap-2.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200/70 flex items-center justify-center text-[24px] shrink-0">
                                {item.emoji}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <h3 className="text-[13.5px] font-extrabold text-slate-900">
                                    {item.name}
                                  </h3>
                                  {ownedQty > 0 && (
                                    <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold tabular-nums">
                                      Di Tas: {ownedQty}
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 text-[11px] font-bold text-emerald-700">
                                  {item.effectSummary}
                                </p>
                                <p className="mt-0.5 text-[10.5px] text-slate-500 leading-snug">
                                  {item.description}
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[13px] font-black text-slate-900 tabular-nums">
                                {formatWalletAmount(priceLocal, effectiveCurrency)}
                              </p>
                              {!canAfford && (
                                <p className="text-[10.5px] font-bold text-rose-600 tabular-nums">
                                  Saldo kurang {formatWalletAmount(shortage, effectiveCurrency)}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={isDisabled}
                              onClick={() => handleBuyClick(item.id)}
                              className={`h-9 px-4 rounded-xl text-[12px] font-extrabold shrink-0 inline-flex items-center justify-center gap-1.5 transition-colors ${
                                isDisabled
                                  ? 'bg-slate-200/80 text-slate-500 cursor-not-allowed'
                                  : 'bg-teal-600 hover:bg-teal-700 text-white shadow-sm cursor-pointer active:scale-[0.98]'
                              }`}
                            >
                              {isBuying ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : canAfford ? (
                                'Beli'
                              ) : (
                                'Saldo kurang'
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {activeProfileTab === 'status' && (
          <>
          {/* Status Card */}
          <div ref={statusSectionRef} className="px-4 pt-1 pb-3 space-y-2.5 scroll-mt-2">
            {!ktp ? (
              <div className="rounded-2xl bg-amber-50/90 border border-amber-200 p-3.5 text-center">
                <div className="w-10 h-10 mx-auto rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center mb-2">
                  <IdCard className="w-5 h-5" />
                </div>
                <p className="text-[13px] font-extrabold text-slate-900">
                  Buat KTP untuk Mengaktifkan Status
                </p>
                <p className="mt-1 text-[11.5px] text-slate-600">
                  Energi, Kesehatan, Sosial, dan Mood mulai berjalan setelah KTP dibuat.
                </p>
                {onRequestKtp && (
                  <button
                    type="button"
                    onClick={onRequestKtp}
                    className="mt-3 inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[12px] font-bold transition-colors cursor-pointer"
                  >
                    <IdCard className="w-3.5 h-3.5" />
                    Urus KTP Sekarang
                  </button>
                )}
              </div>
            ) : (
              <>
                <div
                  data-tutorial="status-card"
                  className="rounded-2xl bg-gradient-to-br from-slate-50 via-white to-sky-50/60 border border-slate-200/90 p-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]"
                >
                  {/* Mood Row */}
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[22px] leading-none shrink-0" aria-hidden="true">
                        {mood.emoji}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13px] font-extrabold text-slate-900">
                            Mood: {mood.label}
                          </span>
                          {mood.hasWageBonus && (
                            <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[9.5px] font-bold leading-none">
                              +10% Upah
                            </span>
                          )}
                        </div>
                        <p className="text-[10.5px] font-semibold text-slate-500">
                          Mood 75 ke atas: upah +10%
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-[13px] font-black tabular-nums shrink-0 ${getStatusTextColorClass(mood.value)}`}
                    >
                      {mood.value}/100
                    </span>
                  </div>

                  <div className="h-2 rounded-full bg-slate-200/80 overflow-hidden mb-3">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${getStatusBarColorClass(mood.value)}`}
                      style={{ width: `${mood.value}%` }}
                    />
                  </div>

                  {/* Three Vital Bars */}
                  <div className="space-y-2.5">
                    {/* Energi */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Zap
                            className={`w-3.5 h-3.5 shrink-0 ${getStatusTextColorClass(energyValue)}`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 leading-tight">
                            <span className="text-[12px] font-bold text-slate-800">Energi</span>
                            <span className="ml-1.5 text-[10.5px] font-medium text-slate-500">
                              Makan dan minum
                            </span>
                          </div>
                        </div>
                        <span
                          className={`text-[12px] font-extrabold tabular-nums shrink-0 ${getStatusTextColorClass(energyValue)}`}
                        >
                          {energyValue}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200/80 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${getStatusBarColorClass(energyValue)}`}
                          style={{ width: `${energyValue}%` }}
                        />
                      </div>
                    </div>

                    {/* Kesehatan */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Heart
                            className={`w-3.5 h-3.5 shrink-0 ${getStatusTextColorClass(healthValue)}`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 leading-tight">
                            <span className="text-[12px] font-bold text-slate-800">Kesehatan</span>
                            <span className="ml-1.5 text-[10.5px] font-medium text-slate-500">
                              Istirahat dan obat
                            </span>
                          </div>
                        </div>
                        <span
                          className={`text-[12px] font-extrabold tabular-nums shrink-0 ${getStatusTextColorClass(healthValue)}`}
                        >
                          {healthValue}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200/80 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${getStatusBarColorClass(healthValue)}`}
                          style={{ width: `${healthValue}%` }}
                        />
                      </div>
                    </div>

                    {/* Sosial */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <MessageCircle
                            className={`w-3.5 h-3.5 shrink-0 ${getStatusTextColorClass(socialValue)}`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 leading-tight">
                            <span className="text-[12px] font-bold text-slate-800">Sosial</span>
                            <span className="ml-1.5 text-[10.5px] font-medium text-slate-500">
                              Ngobrol dan kunjungan tetangga
                            </span>
                          </div>
                        </div>
                        <span
                          className={`text-[12px] font-extrabold tabular-nums shrink-0 ${getStatusTextColorClass(socialValue)}`}
                        >
                          {socialValue}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200/80 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${getStatusBarColorClass(socialValue)}`}
                          style={{ width: `${socialValue}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {isLowEnergy && (
                    <div className="mt-3 rounded-xl bg-rose-50 border border-rose-200/90 px-2.5 py-2 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <p className="text-[11px] font-bold text-rose-800 leading-snug">
                        Energi rendah: upah kerja separuh. Istirahat atau makan dulu ya.
                      </p>
                    </div>
                  )}
                </div>

                {/* 3 Status Refill Action Buttons */}
                <div className="grid grid-cols-3 gap-2">
                  {STATUS_ACTION_LIST.map((action) => {
                    const cooldownMs = getActionCooldownRemainingMs(playerStatus, action.id, nowMs);
                    const needsHouse = Boolean(action.requiresHouse && !hasHouse);
                    const blockedByActivity = Boolean(action.id === 'rest' && activeActivity);
                    const isPending = pendingActionId === action.id;
                    const isDisabled =
                      needsHouse || blockedByActivity || cooldownMs > 0 || pendingActionId !== null;
                    const Icon =
                      action.id === 'rest'
                        ? Home
                        : action.id === 'walk'
                          ? Footprints
                          : MessageCircle;

                    return (
                      <button
                        key={action.id}
                        type="button"
                        data-tutorial={action.id === 'rest' ? 'status-rest-btn' : undefined}
                        disabled={isDisabled}
                        onClick={() => handleActionClick(action.id)}
                        className={`flex flex-col items-center justify-between text-center rounded-2xl border px-2 py-2.5 transition-all ${
                          isDisabled
                            ? 'bg-slate-50 border-slate-200/80 text-slate-400 cursor-not-allowed'
                            : 'bg-white hover:bg-teal-50/70 border-teal-200/80 text-slate-900 shadow-[0_1px_4px_rgba(15,23,42,0.04)] cursor-pointer active:scale-[0.98]'
                        }`}
                      >
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center mb-1 ${
                            isDisabled
                              ? 'bg-slate-200/70 text-slate-500'
                              : action.id === 'rest'
                                ? 'bg-emerald-100 text-emerald-700'
                                : action.id === 'walk'
                                  ? 'bg-sky-100 text-sky-700'
                                  : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {isPending ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Icon className="w-3.5 h-3.5" />
                          )}
                        </div>
                        <span className="text-[11px] font-extrabold leading-tight">
                          {action.label}
                        </span>
                        <span className="mt-1 text-[9.5px] font-semibold text-slate-500 leading-tight">
                          {action.rewardSummary}
                        </span>
                        <span
                          className={`mt-1.5 text-[10px] font-extrabold tabular-nums ${
                            needsHouse
                              ? 'text-rose-600'
                              : blockedByActivity
                                ? 'text-amber-700'
                                : cooldownMs > 0
                                  ? 'text-amber-700'
                                  : 'text-teal-700'
                          }`}
                        >
                          {needsHouse
                            ? 'Butuh rumah dulu'
                            : blockedByActivity
                              ? 'Terkunci'
                              : cooldownMs > 0
                                ? formatStatusCooldown(cooldownMs)
                                : action.cooldownLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {activeActivity && (
                  <div className="mt-2 rounded-2xl bg-amber-50 border border-amber-300 px-3 py-2 flex items-start gap-2 text-amber-900">
                    <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    <p className="text-[11px] font-bold leading-snug">
                      {activeActivity.kind === 'study' &&
                      (activeActivity.studyPhase === 'quiz_ready' ||
                        activeActivity.studyPhase === 'quiz_active')
                        ? getLiveLockReason(activeActivity, nowMs, 'rest')
                        : `Istirahat di Rumah terkunci. ${getLiveLockReason(activeActivity, nowMs, 'rest')}`}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>

          {/* KTP Terranoova Card */}
          {ktp && (
            <div className="px-4 pb-3">
              <KtpCard ktp={ktp} />
            </div>
          )}

          {/* XP progress card */}
          <div className="px-4 pb-3">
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
          {(onOpenJobs || onOpenGajiku || onOpenBelajar || onOpenGelar) && (
            <div className="px-4 pb-3 space-y-2">
              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  data-tutorial="menu-kerja"
                  onClick={() => onOpenJobs?.()}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl border text-[11.5px] font-extrabold transition-all cursor-pointer ${
                    activeSubMenu === 'kerja'
                      ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                      : 'bg-teal-50/80 hover:bg-teal-100/80 text-teal-900 border-teal-200/80'
                  }`}
                >
                  <Briefcase className="w-4 h-4 shrink-0" />
                  <span>Kerja</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenGajiku?.()}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl border text-[11.5px] font-extrabold transition-all cursor-pointer ${
                    activeSubMenu === 'gajiku'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                      : 'bg-emerald-50/80 hover:bg-emerald-100/80 text-emerald-900 border-emerald-200/80'
                  }`}
                >
                  <ReceiptText className="w-4 h-4 shrink-0" />
                  <span>Gajiku</span>
                </button>

                <button
                  type="button"
                  data-tutorial="menu-belajar"
                  onClick={() => onOpenBelajar?.()}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl border text-[11.5px] font-extrabold transition-all cursor-pointer ${
                    activeSubMenu === 'belajar'
                      ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                      : 'bg-sky-50/70 hover:bg-sky-100/80 text-sky-900 border-sky-200/80'
                  }`}
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>Belajar</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenGelar?.()}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl border text-[11.5px] font-extrabold transition-all cursor-pointer ${
                    activeSubMenu === 'gelar'
                      ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                      : 'bg-amber-50/70 hover:bg-amber-100/80 text-amber-900 border-amber-200/80'
                  }`}
                >
                  <Trophy className="w-4 h-4 shrink-0" />
                  <span>Gelar</span>
                </button>
              </div>

              {(activeShift || walletCurrency) && (
                <p className="px-1 text-[11px] font-semibold text-teal-700 truncate tabular-nums">
                  {activeShift
                    ? `Shift aktif: ${JOB_BY_ID[activeShift.jobId]?.name ?? 'Bekerja'}`
                    : walletCurrency
                      ? `Dompet: ${formatWalletAmount(walletAmount, walletCurrency)}`
                      : null}
                </p>
              )}

              {onOpenDailyReward && (
                <button
                  type="button"
                  onClick={onOpenDailyReward}
                  className={`w-full h-10 px-3 rounded-xl border text-[12px] font-extrabold inline-flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    canClaimDailyReward
                      ? 'bg-gradient-to-r from-amber-50 to-orange-50 hover:from-amber-100/80 hover:to-orange-100/80 border-amber-300 text-amber-900'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Gift
                      className={`w-4 h-4 shrink-0 ${
                        canClaimDailyReward ? 'text-amber-600' : 'text-slate-500'
                      }`}
                    />
                    <span>Hadiah Harian</span>
                  </span>
                  <span
                    className={`text-[10.5px] font-bold ${
                      canClaimDailyReward ? 'text-amber-700' : 'text-slate-500'
                    }`}
                  >
                    {canClaimDailyReward ? 'Siap diambil' : 'Lihat papan'}
                  </span>
                </button>
              )}

              {(onRestartTutorial || onShare) && (
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  {onShare && (
                    <button
                      type="button"
                      data-tutorial="share-btn"
                      onClick={onShare}
                      className="h-9 px-3 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200/90 text-sky-800 text-[11.5px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Bagikan</span>
                    </button>
                  )}
                  {onRestartTutorial && (
                    <button
                      type="button"
                      data-tutorial="restart-tutorial-btn"
                      onClick={onRestartTutorial}
                      className="h-9 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11.5px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                      <span>Ulangi Tutorial</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Passport progress bar */}
          <div className="px-4 pb-3">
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

          <div className="h-px bg-slate-100" />

          {/* Stamp grid */}
          <div className="px-4 py-3">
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
          </>
          )}
        </div>
      </div>
    </div>
  );
}
