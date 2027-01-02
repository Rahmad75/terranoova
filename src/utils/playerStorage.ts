export const KTP_STORAGE_KEY = 'terranoova_ktp_v1';
export const HOUSE_STORAGE_KEY = 'terranoova_house_v1';
export const SUGGESTION_QUOTA_KEY = 'terranoova_house_suggestions_v1';
export const MAX_DAILY_SUGGESTION_REROLLS = 5;

export interface PlayerKtp {
  username: string;
  countryCode: string;
  avatarId: string;
  ktpNumber: string; // e.g., ID-482917
  issuedAtIso: string;
}

export type HouseTierId = 'sangat_langka' | 'kecil' | 'standar';

export interface HouseTierInfo {
  id: HouseTierId;
  label: string;
  incomeBonusPct: number;
}

export type HouseCategoryId = 'pusat_kota' | 'dekat_air' | 'pinggiran_tenang';

export interface HouseCategoryInfo {
  id: HouseCategoryId;
  label: string;
  shortBonus: string;
  description: string;
  incomeBonusPct: number;
  upgradeDiscountPct: number;
}

export const HOUSE_CATEGORIES: Record<HouseCategoryId, HouseCategoryInfo> = {
  pusat_kota: {
    id: 'pusat_kota',
    label: 'Dekat Pusat Kota',
    shortBonus: 'Pendapatan +30%',
    description: 'Lokasi strategis di dekat pusat ibukota.',
    incomeBonusPct: 30,
    upgradeDiscountPct: 0,
  },
  dekat_air: {
    id: 'dekat_air',
    label: 'Dekat Air',
    shortBonus: 'Pendapatan +20%',
    description: 'Suasana sejuk dekat sungai, pantai, atau danau.',
    incomeBonusPct: 20,
    upgradeDiscountPct: 0,
  },
  pinggiran_tenang: {
    id: 'pinggiran_tenang',
    label: 'Pinggiran Tenang',
    shortBonus: 'Biaya upgrade -20%',
    description: 'Area nyaman, biaya upgrade rumah lebih murah 20%.',
    incomeBonusPct: 0,
    upgradeDiscountPct: 20,
  },
};

export const MAX_CLAIMABLE_AREA_M2 = 1000;

export interface BuildingClaimEvaluation {
  claimable: boolean;
  reason: 'ok' | 'too_big';
  message: string | null;
  tier: HouseTierInfo | null;
}

export function getHouseTier(areaM2: number): HouseTierInfo {
  if (areaM2 < 100) {
    return { id: 'sangat_langka', label: 'Sangat Langka', incomeBonusPct: 20 };
  }
  if (areaM2 <= 300) {
    return { id: 'kecil', label: 'Kecil', incomeBonusPct: 10 };
  }
  return { id: 'standar', label: 'Standar', incomeBonusPct: 0 };
}

export function evaluateBuildingClaim(areaM2: number): BuildingClaimEvaluation {
  if (areaM2 > MAX_CLAIMABLE_AREA_M2) {
    return {
      claimable: false,
      reason: 'too_big',
      message: 'Terlalu besar untuk rumah pertama, cari bangunan yang lebih kecil',
      tier: null,
    };
  }

  return {
    claimable: true,
    reason: 'ok',
    message: null,
    tier: getHouseTier(areaM2),
  };
}

export function getDiscountedUpgradeCost(
  baseCostGold: number,
  upgradeDiscountPct = 0,
  priceIndex = 1,
): number {
  if (baseCostGold <= 0) return 0;
  const safeDiscount = Math.max(0, Math.min(90, upgradeDiscountPct));
  const safePriceIndex = Number.isFinite(priceIndex) && priceIndex > 0 ? priceIndex : 1;
  return Math.max(1, Math.round(baseCostGold * (1 - safeDiscount / 100) * safePriceIndex));
}

export type HouseMarketStatus = 'tidak_dijual' | 'dijual' | 'disewakan';

export const HOUSE_STATUS_LABELS: Record<HouseMarketStatus, string> = {
  tidak_dijual: 'Tidak dijual',
  dijual: 'Dijual',
  disewakan: 'Disewakan',
};

export function normalizeHouseStatus(val: unknown): HouseMarketStatus {
  if (val === 'dijual' || val === 'disewakan' || val === 'tidak_dijual') return val;
  return 'tidak_dijual';
}

export function getHouseStatusLabel(status?: HouseMarketStatus | string | null): string {
  return HOUSE_STATUS_LABELS[normalizeHouseStatus(status)];
}

export interface PlayerHouse {
  countryCode: string;
  countryName: string;
  cityName: string;
  streetAddress?: string;
  lng: number;
  lat: number;
  /** Outer ring of the claimed building footprint in [lng, lat] */
  footprintRing: [number, number][];
  baseAreaM2: number;
  isRare: boolean; // kept for backward compatibility with existing saves
  tier?: HouseTierId;
  tierLabel?: string;
  incomeBonusPct?: number;
  category?: HouseCategoryId;
  categoryLabel?: string;
  categoryBonusLabel?: string;
  categoryIncomeBonusPct?: number;
  upgradeDiscountPct?: number;
  distanceFromCenterM?: number;
  percentile?: number;
  rank?: number;
  comparedCount?: number;
  level: number; // 1..10
  pendingLevel: number | null;
  buildStartedAt: number | null; // epoch ms
  buildEndsAt: number | null; // epoch ms
  claimedAtIso: string;
  status?: HouseMarketStatus;
  price?: number | null;
}

export interface SuggestionQuotaState {
  dateKey: string;
  rerollsUsed: number;
  excludedKeys: string[];
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadSuggestionQuota(): SuggestionQuotaState {
  const today = getTodayDateKey();
  if (typeof window === 'undefined') {
    return { dateKey: today, rerollsUsed: 0, excludedKeys: [] };
  }
  try {
    const raw = window.localStorage.getItem(SUGGESTION_QUOTA_KEY);
    if (!raw) return { dateKey: today, rerollsUsed: 0, excludedKeys: [] };
    const parsed = JSON.parse(raw) as Partial<SuggestionQuotaState>;
    if (parsed.dateKey !== today) {
      const reset: SuggestionQuotaState = { dateKey: today, rerollsUsed: 0, excludedKeys: [] };
      saveSuggestionQuota(reset);
      return reset;
    }
    return {
      dateKey: today,
      rerollsUsed:
        typeof parsed.rerollsUsed === 'number' && Number.isFinite(parsed.rerollsUsed)
          ? Math.max(0, Math.min(MAX_DAILY_SUGGESTION_REROLLS, Math.floor(parsed.rerollsUsed)))
          : 0,
      excludedKeys: Array.isArray(parsed.excludedKeys)
        ? parsed.excludedKeys.filter((k): k is string => typeof k === 'string')
        : [],
    };
  } catch {
    return { dateKey: today, rerollsUsed: 0, excludedKeys: [] };
  }
}

export function saveSuggestionQuota(state: SuggestionQuotaState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SUGGESTION_QUOTA_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export const USERNAME_REGEX = /^[A-Za-z0-9_]{3,20}$/;

export function isValidUsername(name: string): boolean {
  return USERNAME_REGEX.test(name.trim());
}

export function generateKtpNumber(countryCode: string): string {
  const digits = Math.floor(100000 + Math.random() * 900000);
  return `${countryCode.toUpperCase()}-${digits}`;
}

export function loadKtp(): PlayerKtp | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(KTP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlayerKtp>;
    if (
      typeof parsed.username !== 'string' ||
      !isValidUsername(parsed.username) ||
      typeof parsed.countryCode !== 'string' ||
      parsed.countryCode.length < 2 ||
      typeof parsed.avatarId !== 'string' ||
      typeof parsed.ktpNumber !== 'string' ||
      typeof parsed.issuedAtIso !== 'string'
    ) {
      return null;
    }
    return {
      username: parsed.username,
      countryCode: parsed.countryCode.toUpperCase(),
      avatarId: parsed.avatarId,
      ktpNumber: parsed.ktpNumber,
      issuedAtIso: parsed.issuedAtIso,
    };
  } catch {
    return null;
  }
}

export function saveKtp(ktp: PlayerKtp): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadKtp();
    const blocked: string[] = [];
    const safe: PlayerKtp = {
      username: ktp.username,
      countryCode: ktp.countryCode,
      avatarId: ktp.avatarId,
      ktpNumber: ktp.ktpNumber,
      issuedAtIso: ktp.issuedAtIso,
    };

    if (existing) {
      if ((!safe.username || !safe.username.trim()) && existing.username) {
        safe.username = existing.username;
        blocked.push('username');
      }
      if ((!safe.countryCode || !safe.countryCode.trim()) && existing.countryCode) {
        safe.countryCode = existing.countryCode;
        blocked.push('countryCode');
      }
      if ((!safe.avatarId || !safe.avatarId.trim()) && existing.avatarId) {
        safe.avatarId = existing.avatarId;
        blocked.push('avatarId');
      }
      if ((!safe.ktpNumber || !safe.ktpNumber.trim()) && existing.ktpNumber) {
        safe.ktpNumber = existing.ktpNumber;
        blocked.push('ktpNumber');
      }
      if ((!safe.issuedAtIso || !safe.issuedAtIso.trim()) && existing.issuedAtIso) {
        safe.issuedAtIso = existing.issuedAtIso;
        blocked.push('issuedAtIso');
      }
    }

    if (blocked.length > 0) {
      console.log(
        '[Terranoova Save Guard] (localStorage:ktp) Field kosong dicegah menimpa data lama:',
        blocked,
      );
    }

    window.localStorage.setItem(KTP_STORAGE_KEY, JSON.stringify(safe));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

export function reconcileHouseTimer(house: PlayerHouse, nowMs = Date.now()): PlayerHouse {
  if (
    house.pendingLevel !== null &&
    house.buildEndsAt !== null &&
    nowMs >= house.buildEndsAt
  ) {
    return {
      ...house,
      level: Math.max(house.level, Math.min(10, house.pendingLevel)),
      pendingLevel: null,
      buildStartedAt: null,
      buildEndsAt: null,
    };
  }
  return house;
}

export function loadHouse(): PlayerHouse | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(HOUSE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlayerHouse>;
    if (
      typeof parsed.countryCode !== 'string' ||
      typeof parsed.lng !== 'number' ||
      typeof parsed.lat !== 'number' ||
      typeof parsed.baseAreaM2 !== 'number' ||
      typeof parsed.level !== 'number' ||
      !Array.isArray(parsed.footprintRing) ||
      parsed.footprintRing.length < 3
    ) {
      return null;
    }
    const derivedTier = getHouseTier(parsed.baseAreaM2);
    const loaded: PlayerHouse = {
      countryCode: parsed.countryCode.toUpperCase(),
      countryName: typeof parsed.countryName === 'string' ? parsed.countryName : parsed.countryCode,
      cityName: typeof parsed.cityName === 'string' ? parsed.cityName : '-',
      streetAddress:
        typeof parsed.streetAddress === 'string' && parsed.streetAddress.trim().length > 0
          ? parsed.streetAddress.trim()
          : undefined,
      lng: parsed.lng,
      lat: parsed.lat,
      footprintRing: parsed.footprintRing as [number, number][],
      baseAreaM2: parsed.baseAreaM2,
      isRare: Boolean(parsed.isRare ?? parsed.baseAreaM2 < 100),
      tier: parsed.tier ?? derivedTier.id,
      tierLabel: typeof parsed.tierLabel === 'string' ? parsed.tierLabel : derivedTier.label,
      incomeBonusPct:
        typeof parsed.incomeBonusPct === 'number'
          ? parsed.incomeBonusPct
          : derivedTier.incomeBonusPct,
      category: parsed.category,
      categoryLabel: parsed.categoryLabel,
      categoryBonusLabel: parsed.categoryBonusLabel,
      categoryIncomeBonusPct:
        typeof parsed.categoryIncomeBonusPct === 'number' ? parsed.categoryIncomeBonusPct : 0,
      upgradeDiscountPct:
        typeof parsed.upgradeDiscountPct === 'number' ? parsed.upgradeDiscountPct : 0,
      distanceFromCenterM:
        typeof parsed.distanceFromCenterM === 'number' ? parsed.distanceFromCenterM : undefined,
      percentile: typeof parsed.percentile === 'number' ? parsed.percentile : undefined,
      rank: typeof parsed.rank === 'number' ? parsed.rank : undefined,
      comparedCount: typeof parsed.comparedCount === 'number' ? parsed.comparedCount : undefined,
      level: Math.max(1, Math.min(10, Math.floor(parsed.level))),
      pendingLevel: typeof parsed.pendingLevel === 'number' ? parsed.pendingLevel : null,
      buildStartedAt: typeof parsed.buildStartedAt === 'number' ? parsed.buildStartedAt : null,
      buildEndsAt: typeof parsed.buildEndsAt === 'number' ? parsed.buildEndsAt : null,
      claimedAtIso:
        typeof parsed.claimedAtIso === 'string' ? parsed.claimedAtIso : new Date().toISOString(),
      status: normalizeHouseStatus(parsed.status),
      price:
        typeof parsed.price === 'number' && Number.isFinite(parsed.price) && parsed.price >= 0
          ? parsed.price
          : null,
    };
    const reconciled = reconcileHouseTimer(loaded);
    if (reconciled !== loaded) {
      saveHouse(reconciled);
    }
    return reconciled;
  } catch {
    return null;
  }
}

export function isValidHouseObject(house: PlayerHouse | null | undefined): house is PlayerHouse {
  return Boolean(
    house &&
      typeof house.countryCode === 'string' &&
      house.countryCode.trim().length >= 2 &&
      Number.isFinite(house.lng) &&
      Number.isFinite(house.lat) &&
      Array.isArray(house.footprintRing) &&
      house.footprintRing.length >= 3 &&
      Number.isFinite(house.baseAreaM2) &&
      house.baseAreaM2 > 0 &&
      Number.isFinite(house.level) &&
      house.level >= 1,
  );
}

export function saveHouse(house: PlayerHouse | null | undefined): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadHouse();
    if (!isValidHouseObject(house)) {
      if (existing) {
        console.log(
          '[Terranoova Save Guard] (localStorage:house) Field kosong dicegah menimpa data lama:',
          ['firstHouse'],
        );
      }
      return;
    }

    const blocked: string[] = [];
    const safe: PlayerHouse = { ...house };
    if (existing) {
      if ((!safe.countryName || !safe.countryName.trim()) && existing.countryName) {
        safe.countryName = existing.countryName;
        blocked.push('firstHouse.countryName');
      }
      if ((!safe.cityName || !safe.cityName.trim()) && existing.cityName) {
        safe.cityName = existing.cityName;
        blocked.push('firstHouse.cityName');
      }
      if ((!Array.isArray(safe.footprintRing) || safe.footprintRing.length < 3) && existing.footprintRing.length >= 3) {
        safe.footprintRing = existing.footprintRing;
        blocked.push('firstHouse.footprintRing');
      }
      if ((!safe.claimedAtIso || !safe.claimedAtIso.trim()) && existing.claimedAtIso) {
        safe.claimedAtIso = existing.claimedAtIso;
        blocked.push('firstHouse.claimedAtIso');
      }
      if ((!safe.category || !safe.category.trim()) && existing.category) {
        safe.category = existing.category;
        safe.categoryLabel = existing.categoryLabel;
        safe.categoryBonusLabel = existing.categoryBonusLabel;
        safe.categoryIncomeBonusPct = existing.categoryIncomeBonusPct;
        safe.upgradeDiscountPct = existing.upgradeDiscountPct;
        blocked.push('firstHouse.category');
      }
      if ((!safe.tier || !safe.tier.trim()) && existing.tier) {
        safe.tier = existing.tier;
        safe.tierLabel = existing.tierLabel;
        safe.incomeBonusPct = existing.incomeBonusPct;
        blocked.push('firstHouse.tier');
      }
      if (blocked.length > 0) {
        console.log(
          '[Terranoova Save Guard] (localStorage:house) Field kosong dicegah menimpa data lama:',
          blocked,
        );
      }
    }

    window.localStorage.setItem(HOUSE_STORAGE_KEY, JSON.stringify(safe));
  } catch {
    // Ignore storage quota / privacy errors
  }
}
