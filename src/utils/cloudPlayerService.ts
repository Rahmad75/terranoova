import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { ALL_COUNTRIES } from '../data/countries';
import { getCountryWageIndex } from '../data/countryEconomy';
import {
  calculateGoldTradeTotal,
  getGoldPricesInCurrency,
} from '../data/goldMarket';
import {
  calculateLevel,
  loadPassportProgress,
  PASSPORT_STORAGE_KEY,
  type PassportProgress,
} from './passportStorage';
import {
  generateKtpNumber,
  getHouseTier,
  HOUSE_STORAGE_KEY,
  isValidUsername,
  KTP_STORAGE_KEY,
  loadHouse,
  loadKtp,
  normalizeHouseStatus,
  reconcileHouseTimer,
  type HouseMarketStatus,
  type PlayerHouse,
  type PlayerKtp,
} from './playerStorage';
import {
  getCareerLevelFromShifts,
  getCurrencyFactor,
  JOB_BY_ID,
  roundPayNominal,
  roundWalletAmount,
  SHIFT_XP_REWARD,
  type ActiveShift,
  type JobId,
  type JobSkillsMap,
} from '../data/jobs';
import {
  buildAlmamaterName,
  computeStudyProgress,
  DEFAULT_EDUCATION_STATE,
  getEducationBonusPct,
  getEducationCostLocal,
  hasEducationAtLeast,
  LESSON_COOLDOWN_MS,
  normalizeEducationLevel,
  normalizeEducationMajor,
  normalizeStudyingLevel,
  STUDY_LEVEL_CONFIG,
  type EducationLevel,
  type EducationMajorId,
  type EducationState,
  type StudyingLevel,
} from '../data/education';
import {
  DEFAULT_TITLE_VISIBILITY,
  sanitizePublicOwnerVisibleTitles,
  sanitizeTitleVisibility,
  type PublicOwnerVisibleTitles,
  type TitleVisibility,
} from '../data/titles';
import {
  applyStatusActionReward,
  applyStatusDecay,
  clampStatusValue,
  createInitialPlayerStatus,
  getActionCooldownRemainingMs,
  sanitizePlayerStatus,
  STATUS_ACTIONS,
  type PlayerStatus,
  type StatusActionId,
} from '../data/status';
import {
  calculateExpeditionFinance,
  EXPEDITION_ENERGY_COST,
  getExpeditionVehicleCostLocal,
  sanitizeActiveExpedition,
  sanitizeExpeditionVehicle,
  serializeExpeditionForFirestore,
  type ActiveExpedition,
  type CloudExpeditionDoc,
  type ExpeditionVehicleId,
} from '../data/expedition';
import {
  getTutorialRewardLocal,
  sanitizeTutorialState,
  type TutorialState,
} from '../data/tutorial';
import {
  getShopItemPriceLocal,
  MAX_ITEM_STACK,
  sanitizeInventory,
  SHOP_ITEM_BY_ID,
  type PlayerInventory,
  type ShopItemId,
} from '../data/shop';
import {
  computeNextDailyRewardState,
  DEFAULT_DAILY_REWARD_STATE,
  getDailyRewardLocalAmount,
  getLocalDateKey,
  sanitizeDailyRewardState,
  type DailyRewardState,
} from '../data/dailyReward';
import {
  createDefaultDailyEarningsState,
  getDailyEarningsMultiplierForActivity,
  sanitizeDailyEarningsState,
  type DailyEarningsState,
} from '../data/dailyEarnings';
import {
  getActiveActivity,
  type ActiveActivityInfo,
} from '../data/activeActivity';
import { computeRingAreaM2, computeRingCentroid } from './polygonArea';
import { AVATAR_OPTIONS } from '../components/PlayerAvatar';

export const MIGRATION_FLAG_KEY = 'terranoova_cloud_migrated_v1';

interface CloudHousePoint {
  lng: number;
  lat: number;
}

export interface CloudFirstHouse {
  countryCode: string;
  countryName: string;
  cityName: string;
  streetAddress?: string;
  lng: number;
  lat: number;
  footprintRingPoints: CloudHousePoint[];
  baseAreaM2: number;
  isRare: boolean;
  tier?: string;
  tierLabel?: string;
  incomeBonusPct?: number;
  category?: string;
  categoryLabel?: string;
  categoryBonusLabel?: string;
  categoryIncomeBonusPct?: number;
  upgradeDiscountPct?: number;
  distanceFromCenterM?: number;
  percentile?: number;
  rank?: number;
  comparedCount?: number;
  level: number;
  pendingLevel: number | null;
  buildStartedAt: number | null;
  buildEndsAt: number | null;
  claimedAtIso: string;
  status?: HouseMarketStatus;
  price?: number | null;
}

export interface PublicHouse {
  ownerUid: string;
  ownerUsername: string;
  ownerAvatarId?: string;
  ownerLevel?: number;
  ownerVisibleTitles?: PublicOwnerVisibleTitles;
  ownerWealthTotal?: number;
  ownerWealthCurrency?: string;
  ownerCitizenshipCode: string;
  ownerCitizenshipName: string;
  countryCode: string;
  countryName: string;
  cityName: string;
  streetAddress?: string;
  lng: number;
  lat: number;
  footprintRing: [number, number][];
  baseAreaM2: number;
  level: number;
  status: HouseMarketStatus;
  price: number | null;
  claimedAtIso: string;
}

interface CloudPublicHouseDoc {
  ownerUid: string;
  ownerUsername: string;
  ownerAvatarId?: string;
  ownerLevel?: number;
  ownerVisibleTitles?: Record<string, unknown>;
  ownerWealthTotal?: number;
  ownerWealthCurrency?: string;
  ownerCitizenshipCode: string;
  ownerCitizenshipName: string;
  countryCode: string;
  countryName: string;
  cityName: string;
  streetAddress?: string;
  lng: number;
  lat: number;
  footprintRingPoints: CloudHousePoint[];
  baseAreaM2: number;
  level: number;
  status?: string;
  price?: number | null;
  claimedAtIso: string;
}

export interface CloudUserDoc {
  uid: string;
  email: string;
  username: string;
  usernameLower: string;
  citizenshipCode: string;
  citizenshipName: string;
  avatarId: string;
  ktpNumber: string;
  citizenSince: string;
  gold: number;
  diamond: number;
  xp: number;
  level: number;
  stamps: Record<string, string>;
  firstHouse: CloudFirstHouse | null;
  walletCurrency?: string;
  walletAmount?: number;
  activeShift?: ActiveShift | null;
  jobSkills?: JobSkillsMap;
  educationLevel?: EducationLevel;
  studyingLevel?: StudyingLevel | null;
  studyStartedAt?: number | null;
  studyPointsFromLessons?: number;
  lastLessonAt?: number | null;
  educationMajor?: EducationMajorId | null;
  almamater?: string | null;
  titleVisibility?: TitleVisibility;
  status?: PlayerStatus;
  expeditionVehicle?: ExpeditionVehicleId | null;
  expeditionTotalOrders?: number;
  expedition?: CloudExpeditionDoc | ActiveExpedition | null;
  tutorial?: TutorialState | null;
  inventory?: PlayerInventory;
  dailyReward?: DailyRewardState | null;
  dailyEarnings?: DailyEarningsState | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExpeditionPlayerState {
  vehicle: ExpeditionVehicleId | null;
  totalOrders: number;
  activeTrip: ActiveExpedition | null;
}

export interface WorkState {
  walletCurrency: string;
  walletAmount: number;
  activeShift: ActiveShift | null;
  jobSkills: JobSkillsMap;
  walletNeedsInit?: boolean;
}

export interface HydratedPlayerState {
  ktp: PlayerKtp;
  progress: PassportProgress;
  house: PlayerHouse | null;
  work: WorkState;
  education: EducationState;
  titleVisibility: TitleVisibility;
  status: PlayerStatus;
  statusNeedsInit?: boolean;
  expedition: ExpeditionPlayerState;
  tutorial: TutorialState | null;
  inventory: PlayerInventory;
  dailyReward: DailyRewardState;
  dailyEarnings: DailyEarningsState;
  houseTimerCompleted?: boolean;
}

export interface LegacyLocalBundle {
  hasAnyData: boolean;
  ktp: PlayerKtp | null;
  progress: PassportProgress;
  house: PlayerHouse | null;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function truncate(str: string, maxLen: number, fallback = '-'): string {
  const clean = str.trim();
  if (!clean) return fallback.slice(0, maxLen);
  return clean.slice(0, maxLen);
}

function sanitizeCountryCode(code: string): string {
  const upper = code.toUpperCase().replace(/[^A-Z]/g, '');
  if (upper.length >= 2 && upper.length <= 3) return upper;
  return 'ID';
}

export function getCountryCurrencyCode(countryCode: string): string {
  const code = sanitizeCountryCode(countryCode);
  const meta = ALL_COUNTRIES.find((c) => c.code === code);
  const raw = (meta?.currencyCode ?? 'USD').toUpperCase().replace(/[^A-Z]/g, '');
  if (raw.length >= 2 && raw.length <= 5) return raw;
  return 'USD';
}

function sanitizeWalletCurrency(raw: unknown, fallbackCountryCode: string): string {
  if (typeof raw === 'string') {
    const clean = raw.toUpperCase().replace(/[^A-Z]/g, '');
    if (clean.length >= 2 && clean.length <= 5) return clean;
  }
  return getCountryCurrencyCode(fallbackCountryCode);
}

function sanitizeActiveShift(raw: unknown): ActiveShift | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const s = raw as Record<string, unknown>;
  if (
    typeof s.shiftId !== 'string' ||
    s.shiftId.length < 4 ||
    s.shiftId.length > 80 ||
    typeof s.jobId !== 'string' ||
    !(s.jobId in JOB_BY_ID) ||
    typeof s.startedAt !== 'number' ||
    !Number.isFinite(s.startedAt) ||
    s.startedAt < 0 ||
    typeof s.endsAt !== 'number' ||
    !Number.isFinite(s.endsAt) ||
    s.endsAt < s.startedAt ||
    typeof s.expectedPay !== 'number' ||
    !Number.isFinite(s.expectedPay) ||
    s.expectedPay < 0
  ) {
    return null;
  }
  return {
    shiftId: s.shiftId,
    jobId: s.jobId as JobId,
    startedAt: Math.floor(s.startedAt),
    endsAt: Math.floor(s.endsAt),
    expectedPay: Math.round(s.expectedPay * 100) / 100,
  };
}

function sanitizeJobSkills(raw: unknown): JobSkillsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: JobSkillsMap = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 50) break;
    if (!(k in JOB_BY_ID) || !v || typeof v !== 'object' || Array.isArray(v)) continue;
    const entry = v as Record<string, unknown>;
    const totalShift =
      typeof entry.totalShift === 'number' && Number.isFinite(entry.totalShift)
        ? Math.max(0, Math.floor(entry.totalShift))
        : 0;
    result[k] = {
      totalShift,
      level: getCareerLevelFromShifts(totalShift),
    };
    count++;
  }
  return result;
}

function sanitizeEducationState(docData: Partial<CloudUserDoc>): EducationState {
  const educationLevel = normalizeEducationLevel(docData.educationLevel);
  const studyingLevel = normalizeStudyingLevel(docData.studyingLevel);
  const studyStartedAt =
    typeof docData.studyStartedAt === 'number' && Number.isFinite(docData.studyStartedAt) && docData.studyStartedAt >= 0
      ? Math.floor(docData.studyStartedAt)
      : null;
  const studyPointsFromLessons =
    typeof docData.studyPointsFromLessons === 'number' && Number.isFinite(docData.studyPointsFromLessons)
      ? Math.max(0, Math.min(2500, Math.floor(docData.studyPointsFromLessons)))
      : 0;
  const lastLessonAt =
    typeof docData.lastLessonAt === 'number' && Number.isFinite(docData.lastLessonAt) && docData.lastLessonAt >= 0
      ? Math.floor(docData.lastLessonAt)
      : null;
  const educationMajor = normalizeEducationMajor(docData.educationMajor);
  const almamater =
    typeof docData.almamater === 'string' && docData.almamater.trim().length > 0
      ? truncate(docData.almamater, 120)
      : null;

  return {
    educationLevel,
    studyingLevel,
    studyStartedAt,
    studyPointsFromLessons,
    lastLessonAt,
    educationMajor,
    almamater,
  };
}

function serializeRing(ring: [number, number][]): CloudHousePoint[] {
  const safe = ring
    .filter(
      (pt) =>
        Array.isArray(pt) &&
        pt.length >= 2 &&
        Number.isFinite(pt[0]) &&
        Number.isFinite(pt[1]),
    )
    .map((pt) => ({
      lng: clamp(Number(pt[0]), -180, 180),
      lat: clamp(Number(pt[1]), -90, 90),
    }));

  if (safe.length <= 500) return safe;
  // Downsample proportionally while keeping polygon closed
  const step = safe.length / 499;
  const sampled: CloudHousePoint[] = [];
  for (let i = 0; i < 499; i++) {
    sampled.push(safe[Math.floor(i * step)]);
  }
  sampled.push(safe[safe.length - 1]);
  return sampled;
}

export function getSafeHouseAreaM2(
  rawAreaM2: number | undefined | null,
  footprintRing: [number, number][],
): number {
  if (typeof rawAreaM2 === 'number' && Number.isFinite(rawAreaM2) && rawAreaM2 > 0) {
    return rawAreaM2;
  }
  const computed = computeRingAreaM2(footprintRing);
  if (Number.isFinite(computed) && computed > 0) {
    return Math.max(1, Math.round(computed));
  }
  return 1;
}

export function serializeHouseForCloud(house: PlayerHouse | null): CloudFirstHouse | null {
  if (!house) return null;
  const points = serializeRing(house.footprintRing);
  if (points.length < 3) return null;
  const safeRing: [number, number][] = points.map((pt) => [pt.lng, pt.lat]);
  const safeArea = getSafeHouseAreaM2(house.baseAreaM2, safeRing);

  const base: CloudFirstHouse = {
    countryCode: sanitizeCountryCode(house.countryCode),
    countryName: truncate(house.countryName, 100, house.countryCode),
    cityName: truncate(house.cityName, 100, '-'),
    lng: clamp(Number.isFinite(house.lng) ? house.lng : points[0].lng, -180, 180),
    lat: clamp(Number.isFinite(house.lat) ? house.lat : points[0].lat, -90, 90),
    footprintRingPoints: points,
    baseAreaM2: clamp(safeArea, 0.01, 1000000),
    isRare: Boolean(house.isRare),
    level: clamp(Math.floor(Number.isFinite(house.level) ? house.level : 1), 1, 10),
    pendingLevel:
      typeof house.pendingLevel === 'number' && Number.isFinite(house.pendingLevel)
        ? clamp(Math.floor(house.pendingLevel), 1, 10)
        : null,
    buildStartedAt:
      typeof house.buildStartedAt === 'number' && Number.isFinite(house.buildStartedAt) && house.buildStartedAt >= 0
        ? Math.floor(house.buildStartedAt)
        : null,
    buildEndsAt:
      typeof house.buildEndsAt === 'number' && Number.isFinite(house.buildEndsAt) && house.buildEndsAt >= 0
        ? Math.floor(house.buildEndsAt)
        : null,
    claimedAtIso: truncate(house.claimedAtIso || new Date().toISOString(), 40, new Date().toISOString()),
    status: normalizeHouseStatus(house.status),
    price:
      typeof house.price === 'number' && Number.isFinite(house.price) && house.price >= 0
        ? clamp(house.price, 0, 1000000000)
        : null,
  };

  // Optional fields: include only when defined (Firestore rejects undefined values)
  if (typeof house.streetAddress === 'string' && house.streetAddress.trim().length > 0) {
    base.streetAddress = truncate(house.streetAddress, 160);
  }
  if (typeof house.tier === 'string') base.tier = truncate(house.tier, 32);
  if (typeof house.tierLabel === 'string') base.tierLabel = truncate(house.tierLabel, 40);
  if (typeof house.incomeBonusPct === 'number' && Number.isFinite(house.incomeBonusPct)) {
    base.incomeBonusPct = clamp(house.incomeBonusPct, 0, 200);
  }
  if (typeof house.category === 'string') base.category = truncate(house.category, 32);
  if (typeof house.categoryLabel === 'string') base.categoryLabel = truncate(house.categoryLabel, 60);
  if (typeof house.categoryBonusLabel === 'string') {
    base.categoryBonusLabel = truncate(house.categoryBonusLabel, 60);
  }
  if (typeof house.categoryIncomeBonusPct === 'number' && Number.isFinite(house.categoryIncomeBonusPct)) {
    base.categoryIncomeBonusPct = clamp(house.categoryIncomeBonusPct, 0, 200);
  }
  if (typeof house.upgradeDiscountPct === 'number' && Number.isFinite(house.upgradeDiscountPct)) {
    base.upgradeDiscountPct = clamp(house.upgradeDiscountPct, 0, 90);
  }
  if (typeof house.distanceFromCenterM === 'number' && Number.isFinite(house.distanceFromCenterM)) {
    base.distanceFromCenterM = clamp(house.distanceFromCenterM, 0, 1000000);
  }
  if (typeof house.percentile === 'number' && Number.isFinite(house.percentile)) {
    base.percentile = clamp(house.percentile, 0, 100);
  }
  if (typeof house.rank === 'number' && Number.isFinite(house.rank)) {
    base.rank = clamp(house.rank, 0, 1000000);
  }
  if (typeof house.comparedCount === 'number' && Number.isFinite(house.comparedCount)) {
    base.comparedCount = clamp(house.comparedCount, 0, 1000000);
  }

  return base;
}

export function deserializeHouseFromCloud(h: CloudFirstHouse | null | undefined): PlayerHouse | null {
  return getPlayerHouse(h);
}

export function hydrateFromCloudDoc(docData: CloudUserDoc): HydratedPlayerState {
  const xp = Math.max(0, Math.floor(docData.xp || 0));
  const stamps: Record<string, string> = {};
  if (docData.stamps && typeof docData.stamps === 'object') {
    for (const [k, v] of Object.entries(docData.stamps)) {
      if (typeof v === 'string' && v.length > 0) {
        stamps[k.toUpperCase()] = v;
      }
    }
  }
  const rawHouse = getPlayerHouse(docData, docData.citizenshipCode);
  const rawFirstPending =
    isPlainRecord(docData.firstHouse) && typeof docData.firstHouse.pendingLevel === 'number'
      ? docData.firstHouse.pendingLevel
      : null;
  const houseTimerCompleted = Boolean(
    rawFirstPending !== null && rawHouse && rawHouse.pendingLevel === null,
  );
  const walletNeedsInit =
    typeof docData.walletCurrency !== 'string' ||
    docData.walletCurrency.trim().length < 2 ||
    typeof docData.walletAmount !== 'number' ||
    !Number.isFinite(docData.walletAmount);
  const walletCurrency = sanitizeWalletCurrency(docData.walletCurrency, docData.citizenshipCode);
  const walletAmount =
    typeof docData.walletAmount === 'number' && Number.isFinite(docData.walletAmount)
      ? Math.max(0, roundWalletAmount(docData.walletAmount, walletCurrency))
      : 0;
  const activeShift = sanitizeActiveShift(docData.activeShift);
  const jobSkills = sanitizeJobSkills(docData.jobSkills);
  const nowMs = Date.now();
  const parsedStatus = sanitizePlayerStatus(docData.status, nowMs);
  const decayedStatus = applyStatusDecay(parsedStatus.status, nowMs);
  const expeditionVehicle = sanitizeExpeditionVehicle(docData.expeditionVehicle);
  const expeditionTotalOrders =
    typeof docData.expeditionTotalOrders === 'number' &&
    Number.isFinite(docData.expeditionTotalOrders)
      ? Math.max(0, Math.floor(docData.expeditionTotalOrders))
      : 0;
  const activeExpedition = sanitizeActiveExpedition(docData.expedition);

  return {
    ktp: {
      username: docData.username,
      countryCode: docData.citizenshipCode,
      avatarId: docData.avatarId,
      ktpNumber: docData.ktpNumber,
      issuedAtIso: docData.citizenSince,
    },
    progress: {
      gold: Math.max(0, Math.floor(docData.gold || 0)),
      diamond: Math.max(0, Math.floor(docData.diamond || 0)),
      xp,
      level: calculateLevel(xp),
      visited: stamps,
    },
    house: rawHouse,
    work: {
      walletCurrency,
      walletAmount,
      activeShift,
      jobSkills,
      walletNeedsInit,
    },
    education: sanitizeEducationState(docData),
    titleVisibility: sanitizeTitleVisibility(docData.titleVisibility),
    status: decayedStatus.status,
    statusNeedsInit: parsedStatus.isMissing || decayedStatus.changed,
    expedition: {
      vehicle: expeditionVehicle,
      totalOrders: expeditionTotalOrders,
      activeTrip: activeExpedition,
    },
    tutorial: sanitizeTutorialState(docData.tutorial),
    inventory: sanitizeInventory(docData.inventory),
    dailyReward: sanitizeDailyRewardState(docData.dailyReward),
    dailyEarnings: sanitizeDailyEarningsState(docData.dailyEarnings),
    houseTimerCompleted,
  };
}

export interface MigrationFlagRecord {
  uid: string;
  migratedAt: string;
  source?: 'migrated' | 'new_ktp' | 'cloud_loaded';
  username?: string;
}

export function logAllLocalStorageKeys(stage: string): void {
  if (typeof window === 'undefined') return;
  try {
    const found: Record<string, string | null> = {};
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      // Skip internal Firebase auth keys so tokens are never printed
      if (key.startsWith('firebase:')) continue;
      found[key] = window.localStorage.getItem(key);
    }
    console.log(`[Terranoova Migration Debug] (${stage}) localStorage keys:`, Object.keys(found), found);
  } catch (err) {
    console.log(`[Terranoova Migration Debug] (${stage}) gagal membaca localStorage:`, err);
  }
}

export function readMigrationFlag(): MigrationFlagRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MIGRATION_FLAG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MigrationFlagRecord>;
    if (typeof parsed.uid !== 'string') return null;
    return {
      uid: parsed.uid,
      migratedAt: typeof parsed.migratedAt === 'string' ? parsed.migratedAt : '',
      source: parsed.source,
      username: typeof parsed.username === 'string' ? parsed.username : undefined,
    };
  } catch {
    return null;
  }
}

export function isLegacyDataMigrated(forUid?: string): boolean {
  const flag = readMigrationFlag();
  if (!flag) return false;
  // Always treat as migrated if this exact user already completed migration/onboarding
  if (forUid && flag.uid === forUid && (flag.source === 'migrated' || flag.source === 'new_ktp')) {
    return true;
  }
  // Only block migration for other users if legacy data was genuinely migrated or a new KTP was written to cache
  return flag.source === 'migrated' || flag.source === 'new_ktp';
}

export function markLegacyDataMigrated(
  uid: string,
  source: MigrationFlagRecord['source'] = 'migrated',
  username?: string,
): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: MigrationFlagRecord = {
      uid,
      migratedAt: new Date().toISOString(),
      source,
      ...(username ? { username } : {}),
    };
    window.localStorage.setItem(MIGRATION_FLAG_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

function parseLegacyKtpFlexible(): { ktp: PlayerKtp | null; rawUsername: string | null } {
  const strict = loadKtp();
  if (strict) return { ktp: strict, rawUsername: strict.username };
  if (typeof window === 'undefined') return { ktp: null, rawUsername: null };
  try {
    const raw = window.localStorage.getItem(KTP_STORAGE_KEY);
    if (!raw) return { ktp: null, rawUsername: null };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const rawUsername =
      typeof parsed.username === 'string' && parsed.username.trim().length > 0
        ? parsed.username.trim()
        : null;
    const rawCountry =
      typeof parsed.countryCode === 'string' && parsed.countryCode.trim().length >= 2
        ? parsed.countryCode.trim().toUpperCase()
        : typeof parsed.citizenshipCode === 'string' && parsed.citizenshipCode.trim().length >= 2
          ? parsed.citizenshipCode.trim().toUpperCase()
          : null;

    if (!rawUsername || !rawCountry) {
      return { ktp: null, rawUsername };
    }

    const avatarId =
      typeof parsed.avatarId === 'string' && parsed.avatarId.trim().length > 0
        ? parsed.avatarId.trim()
        : AVATAR_OPTIONS[0].id;
    const ktpNumber =
      typeof parsed.ktpNumber === 'string' && /^[A-Z]{2,3}-[0-9]{6}$/.test(parsed.ktpNumber.trim())
        ? parsed.ktpNumber.trim()
        : generateKtpNumber(rawCountry);
    const issuedAtIso =
      typeof parsed.issuedAtIso === 'string' && parsed.issuedAtIso.trim().length > 0
        ? parsed.issuedAtIso.trim()
        : typeof parsed.citizenSince === 'string' && parsed.citizenSince.trim().length > 0
          ? parsed.citizenSince.trim()
          : new Date().toISOString();

    return {
      ktp: {
        username: rawUsername,
        countryCode: rawCountry,
        avatarId,
        ktpNumber,
        issuedAtIso,
      },
      rawUsername,
    };
  } catch {
    return { ktp: null, rawUsername: null };
  }
}

export function readLegacyLocalBundle(): LegacyLocalBundle {
  const { ktp } = parseLegacyKtpFlexible();
  const progress = loadPassportProgress();
  const house = loadHouse();

  let hasRawKeys = false;
  if (typeof window !== 'undefined') {
    try {
      hasRawKeys = Boolean(
        window.localStorage.getItem(KTP_STORAGE_KEY) ||
          window.localStorage.getItem(PASSPORT_STORAGE_KEY) ||
          window.localStorage.getItem(HOUSE_STORAGE_KEY),
      );
    } catch {
      hasRawKeys = false;
    }
  }

  const hasProgress =
    progress.gold > 0 ||
    progress.diamond > 0 ||
    progress.xp > 0 ||
    Object.keys(progress.visited).length > 0;

  const bundle: LegacyLocalBundle = {
    hasAnyData: Boolean(hasRawKeys && (ktp || hasProgress || house)),
    ktp,
    progress,
    house,
  };

  console.log('[Terranoova Migration Debug] Parsed legacy bundle:', {
    hasRawKeys,
    hasAnyData: bundle.hasAnyData,
    ktp: bundle.ktp,
    gold: bundle.progress.gold,
    diamond: bundle.progress.diamond,
    xp: bundle.progress.xp,
    level: bundle.progress.level,
    stampsCount: Object.keys(bundle.progress.visited).length,
    stamps: bundle.progress.visited,
    hasHouse: Boolean(bundle.house),
    houseLevel: bundle.house?.level ?? null,
    houseCity: bundle.house?.cityName ?? null,
  });

  return bundle;
}

export async function loadCloudProfile(uid: string): Promise<HydratedPlayerState | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as CloudUserDoc;
    return hydrateFromCloudDoc(data);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function isUsernameAvailable(rawUsername: string): Promise<boolean> {
  const trimmed = rawUsername.trim();
  if (!isValidUsername(trimmed)) return false;
  const lower = trimmed.toLowerCase();
  const path = `usernames/${lower}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', lower));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export type CreateProfileResult =
  | { ok: true; state: HydratedPlayerState }
  | { ok: false; reason: 'username_taken' | 'invalid_username' | 'profile_exists' };

function sanitizeStamps(visited: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(visited)) {
    if (count >= 200) break;
    const code = k.toUpperCase().replace(/[^A-Z]/g, '');
    if (code.length >= 2 && code.length <= 3 && typeof v === 'string' && v.length > 0) {
      result[code] = truncate(v, 40);
      count++;
    }
  }
  return result;
}

export async function createCloudProfileWithUsername(params: {
  user: User;
  ktp: PlayerKtp;
  initialProgress?: PassportProgress;
  initialHouse?: PlayerHouse | null;
  initialTutorial?: TutorialState | null;
}): Promise<CreateProfileResult> {
  const { user, ktp, initialProgress, initialHouse, initialTutorial } = params;
  const username = ktp.username.trim();
  if (!isValidUsername(username)) {
    return { ok: false, reason: 'invalid_username' };
  }

  const usernameLower = username.toLowerCase();
  const countryCode = sanitizeCountryCode(ktp.countryCode);
  const countryMeta = ALL_COUNTRIES.find((c) => c.code === countryCode);
  const citizenshipName = truncate(countryMeta?.name ?? countryCode, 100, countryCode);
  const avatarId = truncate(ktp.avatarId.replace(/[^a-zA-Z0-9_-]/g, ''), 32, 'av-01');
  const ktpNumberMatch = /^[A-Z]{2,3}-[0-9]{6}$/.test(ktp.ktpNumber)
    ? ktp.ktpNumber
    : `${countryCode}-${Math.floor(100000 + Math.random() * 900000)}`;
  const citizenSince = truncate(ktp.issuedAtIso || new Date().toISOString(), 40);

  const gold = clamp(Math.floor(initialProgress?.gold ?? 0), 0, 1000000000);
  const diamond = clamp(Math.floor(initialProgress?.diamond ?? 0), 0, 1000000000);
  const xp = clamp(Math.floor(initialProgress?.xp ?? 0), 0, 1000000000);
  const level = calculateLevel(xp);
  const stamps = sanitizeStamps(initialProgress?.visited ?? {});
  const firstHouse = serializeHouseForCloud(initialHouse ?? null);

  const usernameRef = doc(db, 'usernames', usernameLower);
  const userRef = doc(db, 'users', user.uid);

  try {
    const txOutcome = await runTransaction(db, async (tx) => {
      const existingUsername = await tx.get(usernameRef);
      if (existingUsername.exists()) {
        return 'username_taken' as const;
      }
      const existingUser = await tx.get(userRef);
      if (existingUser.exists()) {
        return 'profile_exists' as const;
      }

      tx.set(
        usernameRef,
        {
          uid: user.uid,
          createdAt: serverTimestamp(),
        },
        { merge: true },
      );

      const initialWalletCurrency = getCountryCurrencyCode(countryCode);
      const initialStatus = createInitialPlayerStatus(Date.now());
      tx.set(
        userRef,
        {
          uid: user.uid,
          email: truncate(user.email ?? '', 254, ''),
          username,
          usernameLower,
          citizenshipCode: countryCode,
          citizenshipName,
          avatarId,
          ktpNumber: ktpNumberMatch,
          citizenSince,
          gold,
          diamond,
          xp,
          level,
          stamps,
          firstHouse,
          walletCurrency: initialWalletCurrency,
          walletAmount: 0,
          activeShift: null,
          jobSkills: {},
          educationLevel: 'SD',
          studyingLevel: null,
          studyStartedAt: null,
          studyPointsFromLessons: 0,
          lastLessonAt: null,
          educationMajor: null,
          almamater: null,
          titleVisibility: { ...DEFAULT_TITLE_VISIBILITY },
          status: initialStatus,
          inventory: {},
          dailyReward: { ...DEFAULT_DAILY_REWARD_STATE },
          ...(initialTutorial ? { tutorial: sanitizeTutorialState(initialTutorial) } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      return 'ok' as const;
    });

    if (txOutcome !== 'ok') {
      return { ok: false, reason: txOutcome };
    }

    return {
      ok: true,
      state: {
        ktp: {
          username,
          countryCode,
          avatarId,
          ktpNumber: ktpNumberMatch,
          issuedAtIso: citizenSince,
        },
        progress: {
          gold,
          diamond,
          xp,
          level,
          visited: stamps,
        },
        house: getPlayerHouse({ firstHouse }, countryCode),
        work: {
          walletCurrency: getCountryCurrencyCode(countryCode),
          walletAmount: 0,
          activeShift: null,
          jobSkills: {},
          walletNeedsInit: false,
        },
        education: { ...DEFAULT_EDUCATION_STATE },
        titleVisibility: { ...DEFAULT_TITLE_VISIBILITY },
        status: createInitialPlayerStatus(Date.now()),
        statusNeedsInit: false,
        expedition: {
          vehicle: null,
          totalOrders: 0,
          activeTrip: null,
        },
        tutorial: initialTutorial ? sanitizeTutorialState(initialTutorial) : null,
        inventory: {},
        dailyReward: { ...DEFAULT_DAILY_REWARD_STATE },
        dailyEarnings: createDefaultDailyEarningsState(),
      },
    };
  } catch (error) {
    // Handle race condition if another player grabbed the same username simultaneously
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('already exists')) {
      return { ok: false, reason: 'username_taken' };
    }
    handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}`);
  }
}

const ZERO_PROTECTED_FIELDS = new Set(['gold', 'xp', 'level', 'walletAmount']);

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val));
}

function isEmptyFieldValue(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'string' && val.trim().length === 0) return true;
  if (Array.isArray(val) && val.length === 0) return true;
  if (isPlainRecord(val) && Object.keys(val).length === 0) return true;
  return false;
}

function isValidCloudHouseDoc(h: unknown): h is CloudFirstHouse {
  if (!isPlainRecord(h)) return false;
  return Boolean(
    typeof h.countryCode === 'string' &&
      h.countryCode.trim().length >= 2 &&
      typeof h.lng === 'number' &&
      Number.isFinite(h.lng) &&
      typeof h.lat === 'number' &&
      Number.isFinite(h.lat) &&
      Array.isArray(h.footprintRingPoints) &&
      h.footprintRingPoints.length >= 3 &&
      typeof h.baseAreaM2 === 'number' &&
      h.baseAreaM2 > 0 &&
      typeof h.level === 'number' &&
      h.level >= 1,
  );
}

export type PlayerHouseSource =
  | 'firstHouse'
  | 'legacy_list'
  | 'legacy_field'
  | 'publicHouses'
  | 'state_house';

export interface GarageHouseInfo {
  countryCode: string;
  countryName: string;
  cityName: string;
  lng: number;
  lat: number;
  footprintRing: [number, number][];
  baseAreaM2: number;
  level: number;
  claimedAtIso: string;
  source: PlayerHouseSource;
}

export interface PlayerHouseLookupOptions {
  username?: string | null;
  countryCode?: string | null;
  knownHouse?: PlayerHouse | null;
}

export function getCountryCapitalName(countryCode?: string | null): string {
  if (!countryCode) return '';
  const code = countryCode.trim().toUpperCase();
  const match = ALL_COUNTRIES.find((c) => c.code.toUpperCase() === code);
  return match?.capital?.trim() || '';
}

function parseFiniteCoord(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim().length > 0) {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function parseFlexibleRing(raw: Record<string, unknown>): [number, number][] {
  const candidates = [raw.footprintRingPoints, raw.footprintRing, raw.polygon, raw.ring];
  for (const list of candidates) {
    if (!Array.isArray(list) || list.length < 3) continue;
    const ring: [number, number][] = [];
    for (const pt of list) {
      if (Array.isArray(pt) && pt.length >= 2) {
        const lng = parseFiniteCoord(pt[0]);
        const lat = parseFiniteCoord(pt[1]);
        if (lng !== null && lat !== null && lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90) {
          ring.push([lng, lat]);
        }
      } else if (isPlainRecord(pt)) {
        const lng = parseFiniteCoord(pt.lng ?? pt.lon ?? pt.longitude);
        const lat = parseFiniteCoord(pt.lat ?? pt.latitude);
        if (lng !== null && lat !== null && lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90) {
          ring.push([lng, lat]);
        }
      }
    }
    if (ring.length >= 3) return ring;
  }
  return [];
}

/**
 * Parse a single house record loosely while preserving ALL optional fields
 * (tier, category, bonuses, upgradeDiscountPct, rank, streetAddress, timers, status, price).
 * Missing optional fields never cause a valid house to be rejected.
 */
function parsePlayerHouseFromRaw(
  raw: unknown,
  fallbackCountryCode?: string | null,
): PlayerHouse | null {
  if (!isPlainRecord(raw)) return null;
  const ring = parseFlexibleRing(raw);
  let lng = parseFiniteCoord(raw.lng ?? raw.lon ?? raw.longitude);
  let lat = parseFiniteCoord(raw.lat ?? raw.latitude);
  if ((lng === null || lat === null) && ring.length >= 3) {
    const centroid = computeRingCentroid(ring);
    if (lng === null) lng = centroid[0];
    if (lat === null) lat = centroid[1];
  }
  if (
    lng === null ||
    lat === null ||
    !Number.isFinite(lng) ||
    !Number.isFinite(lat) ||
    lng < -180 ||
    lng > 180 ||
    lat < -90 ||
    lat > 90
  ) {
    return null;
  }

  const rawCode =
    typeof raw.countryCode === 'string' && raw.countryCode.trim().length >= 2
      ? raw.countryCode.trim().toUpperCase()
      : '';
  const fallbackCode =
    typeof fallbackCountryCode === 'string' && fallbackCountryCode.trim().length >= 2
      ? fallbackCountryCode.trim().toUpperCase()
      : 'ID';
  const countryCode = rawCode || fallbackCode;
  const countryMeta = ALL_COUNTRIES.find((c) => c.code.toUpperCase() === countryCode);
  const countryName =
    typeof raw.countryName === 'string' && raw.countryName.trim().length > 0 && raw.countryName.trim() !== '-'
      ? raw.countryName.trim()
      : countryMeta?.name || countryCode;

  const rawCity =
    typeof raw.cityName === 'string' && raw.cityName.trim().length > 0 && raw.cityName.trim() !== '-'
      ? raw.cityName.trim()
      : typeof raw.city === 'string' && raw.city.trim().length > 0 && raw.city.trim() !== '-'
        ? raw.city.trim()
        : '';
  const cityName =
    rawCity ||
    getCountryCapitalName(countryCode) ||
    getCountryCapitalName(fallbackCode) ||
    '-';

  const footprintRing: [number, number][] =
    ring.length >= 3
      ? ring
      : [
          [lng - 0.0001, lat - 0.0001],
          [lng + 0.0001, lat - 0.0001],
          [lng + 0.0001, lat + 0.0001],
        ];
  const baseAreaM2 = getSafeHouseAreaM2(parseFiniteCoord(raw.baseAreaM2), footprintRing);
  const derivedTier = getHouseTier(baseAreaM2);
  const rawLevel = parseFiniteCoord(raw.level);
  const level = rawLevel !== null ? clamp(Math.floor(rawLevel), 1, 10) : 1;
  const pendingLevel = parseFiniteCoord(raw.pendingLevel);
  const buildStartedAt = parseFiniteCoord(raw.buildStartedAt);
  const buildEndsAt = parseFiniteCoord(raw.buildEndsAt);
  const incomeBonusPct = parseFiniteCoord(raw.incomeBonusPct);
  const categoryIncomeBonusPct = parseFiniteCoord(raw.categoryIncomeBonusPct);
  const upgradeDiscountPct = parseFiniteCoord(raw.upgradeDiscountPct);
  const distanceFromCenterM = parseFiniteCoord(raw.distanceFromCenterM);
  const percentile = parseFiniteCoord(raw.percentile);
  const rank = parseFiniteCoord(raw.rank);
  const comparedCount = parseFiniteCoord(raw.comparedCount);
  const price = parseFiniteCoord(raw.price);
  const claimedAtIso =
    typeof raw.claimedAtIso === 'string' && raw.claimedAtIso.trim().length > 0
      ? raw.claimedAtIso.trim()
      : new Date().toISOString();

  const parsed: PlayerHouse = {
    countryCode,
    countryName,
    cityName,
    streetAddress:
      typeof raw.streetAddress === 'string' && raw.streetAddress.trim().length > 0
        ? raw.streetAddress.trim()
        : undefined,
    lng,
    lat,
    footprintRing,
    baseAreaM2,
    isRare: Boolean(raw.isRare),
    tier:
      typeof raw.tier === 'string' && raw.tier.trim().length > 0
        ? (raw.tier as PlayerHouse['tier'])
        : derivedTier.id,
    tierLabel:
      typeof raw.tierLabel === 'string' && raw.tierLabel.trim().length > 0
        ? raw.tierLabel
        : derivedTier.label,
    incomeBonusPct: incomeBonusPct !== null ? incomeBonusPct : derivedTier.incomeBonusPct,
    category:
      typeof raw.category === 'string' && raw.category.trim().length > 0
        ? (raw.category as PlayerHouse['category'])
        : undefined,
    categoryLabel: typeof raw.categoryLabel === 'string' ? raw.categoryLabel : undefined,
    categoryBonusLabel:
      typeof raw.categoryBonusLabel === 'string' ? raw.categoryBonusLabel : undefined,
    categoryIncomeBonusPct: categoryIncomeBonusPct !== null ? categoryIncomeBonusPct : 0,
    upgradeDiscountPct: upgradeDiscountPct !== null ? upgradeDiscountPct : 0,
    distanceFromCenterM: distanceFromCenterM !== null ? distanceFromCenterM : undefined,
    percentile: percentile !== null ? percentile : undefined,
    rank: rank !== null ? rank : undefined,
    comparedCount: comparedCount !== null ? comparedCount : undefined,
    level,
    pendingLevel: pendingLevel !== null ? pendingLevel : null,
    buildStartedAt: buildStartedAt !== null ? buildStartedAt : null,
    buildEndsAt: buildEndsAt !== null ? buildEndsAt : null,
    claimedAtIso,
    status: normalizeHouseStatus(raw.status),
    price: price !== null && price >= 0 ? price : null,
  };

  return reconcileHouseTimer(parsed, Date.now());
}

function playerHouseToGarageInfo(
  house: PlayerHouse,
  source: PlayerHouseSource,
): GarageHouseInfo {
  return {
    countryCode: house.countryCode,
    countryName: house.countryName,
    cityName: house.cityName,
    lng: house.lng,
    lat: house.lat,
    footprintRing: house.footprintRing,
    baseAreaM2: house.baseAreaM2,
    level: house.level,
    claimedAtIso: house.claimedAtIso,
    source,
  };
}

export function getPlayerHouseWithSource(
  player: unknown,
  fallbackCountryCode?: string | null,
): { house: PlayerHouse; source: PlayerHouseSource } | null {
  if (!isPlainRecord(player)) return null;
  const docCountry =
    typeof player.citizenshipCode === 'string' && player.citizenshipCode.trim().length >= 2
      ? player.citizenshipCode.trim().toUpperCase()
      : fallbackCountryCode;

  // 1. Primary source used across the app (`firstHouse`)
  const primary = parsePlayerHouseFromRaw(player.firstHouse, docCountry);
  if (primary) return { house: primary, source: 'firstHouse' };

  // 2. Fallback: house list fields on the user document
  for (const listKey of ['houses', 'properties']) {
    const arr = player[listKey];
    if (Array.isArray(arr)) {
      for (const item of arr) {
        const found = parsePlayerHouseFromRaw(item, docCountry);
        if (found) return { house: found, source: 'legacy_list' };
      }
    }
  }

  // 3. Fallback: single legacy house fields on the user document
  for (const fieldKey of ['home', 'property', 'rumah']) {
    const found = parsePlayerHouseFromRaw(player[fieldKey], docCountry);
    if (found) return { house: found, source: 'legacy_field' };
  }

  // 4. Direct house record support (e.g., `publicHouses` doc or raw `PlayerHouse`/`CloudFirstHouse`)
  const direct = parsePlayerHouseFromRaw(player, docCountry);
  if (direct) return { house: direct, source: 'publicHouses' };

  return null;
}

/**
 * Single shared helper to read a player's house across ALL features
 * (Status / Istirahat di Rumah, Ekspedisi, Kerja, Gajiku, Gelar, Panel Rumah, Peta).
 * Checks `firstHouse`, then `houses`/`properties`, then `home`/`property`/`rumah`,
 * with loose validation for legacy data and full preservation of optional house fields.
 */
export function getPlayerHouse(
  player: unknown,
  fallbackCountryCode?: string | null,
): PlayerHouse | null {
  return getPlayerHouseWithSource(player, fallbackCountryCode)?.house ?? null;
}

/**
 * Resolve player's garage house from a Firestore user document using the shared `getPlayerHouse`.
 */
export function findGarageHouseInUserRecord(
  data: Record<string, unknown>,
  fallbackCountryCode?: string | null,
): GarageHouseInfo | null {
  const result = getPlayerHouseWithSource(data, fallbackCountryCode);
  return result ? playerHouseToGarageInfo(result.house, result.source) : null;
}

export function garageInfoToPlayerHouse(info: GarageHouseInfo): PlayerHouse {
  return parsePlayerHouseFromRaw(info, info.countryCode) as PlayerHouse;
}

/**
 * Non-destructive shared fallback lookup for player house when primary `house` state is absent:
 * checks `users/{uid}` via `getPlayerHouse`, then `publicHouses/{uid}`, then `publicHouses`
 * owned by the player's own UID / username. Never modifies Firestore house data.
 */
export async function loadOwnHouseFallback(params: {
  uid: string;
  username?: string | null;
  countryCode?: string | null;
}): Promise<PlayerHouse | null> {
  const { uid, username, countryCode } = params;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      const foundInUser = getPlayerHouse(
        userSnap.data() as Record<string, unknown>,
        countryCode,
      );
      if (foundInUser) return foundInUser;
    }
  } catch {
    // continue to publicHouses fallback
  }

  try {
    const ownPubSnap = await getDoc(doc(db, 'publicHouses', uid));
    if (ownPubSnap.exists()) {
      const foundPub = getPlayerHouse(ownPubSnap.data(), countryCode);
      if (foundPub) return foundPub;
    }
  } catch {
    // continue to username scan fallback
  }

  const cleanUsername = username?.trim().toLowerCase() ?? '';
  if (!cleanUsername) return null;
  try {
    const q = query(
      collection(db, 'publicHouses'),
      where('baseAreaM2', '>', 0),
      limit(200),
    );
    const snap = await getDocs(q);
    let matched: PlayerHouse | null = null;
    snap.forEach((docSnap) => {
      if (matched) return;
      const d = docSnap.data() as Record<string, unknown>;
      const ownerUid = typeof d.ownerUid === 'string' ? d.ownerUid : docSnap.id;
      const ownerUsername =
        typeof d.ownerUsername === 'string' ? d.ownerUsername.trim().toLowerCase() : '';
      if (ownerUid === uid || (ownerUsername && ownerUsername === cleanUsername)) {
        matched = getPlayerHouse(d, countryCode);
      }
    });
    return matched;
  } catch {
    return null;
  }
}

export const loadOwnGarageHouseFallback = loadOwnHouseFallback;

async function resolvePlayerHouseInTransaction(
  tx: { get: (ref: ReturnType<typeof doc>) => Promise<{ exists: () => boolean; data: () => unknown }> },
  uid: string,
  userData: Record<string, unknown>,
  options?: PlayerHouseLookupOptions,
  preloadedFallback?: PlayerHouse | null,
): Promise<PlayerHouse | null> {
  const countryCode =
    (typeof userData.citizenshipCode === 'string' && userData.citizenshipCode.trim().length >= 2
      ? userData.citizenshipCode
      : options?.countryCode) ?? null;

  // 1. Primary (`firstHouse`) & legacy fields (`houses`, `properties`, `home`, `property`, `rumah`)
  const inUser = getPlayerHouse(userData, countryCode);
  if (inUser) return inUser;

  // 2. Own document in `publicHouses/{uid}`
  const pubSnap = await tx.get(doc(db, 'publicHouses', uid));
  if (pubSnap.exists()) {
    const inPubDoc = getPlayerHouse(pubSnap.data(), countryCode);
    if (inPubDoc) return inPubDoc;
  }

  // 3. Preloaded `publicHouses` match by player's own UID / username
  if (preloadedFallback) {
    const parsedPre = getPlayerHouse(preloadedFallback, countryCode);
    if (parsedPre) return parsedPre;
  }

  // 4. Known resolved house from unified client state
  if (options?.knownHouse) {
    const parsedKnown = getPlayerHouse(options.knownHouse, countryCode);
    if (parsedKnown) return parsedKnown;
  }

  return null;
}

function mergeHousePreservingFields(
  existingHouse: CloudFirstHouse,
  incomingHouse: CloudFirstHouse,
  blocked: string[],
): CloudFirstHouse {
  const merged: CloudFirstHouse = { ...incomingHouse };
  if (isEmptyFieldValue(merged.countryName) && !isEmptyFieldValue(existingHouse.countryName)) {
    merged.countryName = existingHouse.countryName;
    blocked.push('firstHouse.countryName');
  }
  if (isEmptyFieldValue(merged.cityName) && !isEmptyFieldValue(existingHouse.cityName)) {
    merged.cityName = existingHouse.cityName;
    blocked.push('firstHouse.cityName');
  }
  if (isEmptyFieldValue(merged.footprintRingPoints) && !isEmptyFieldValue(existingHouse.footprintRingPoints)) {
    merged.footprintRingPoints = existingHouse.footprintRingPoints;
    blocked.push('firstHouse.footprintRingPoints');
  }
  if (isEmptyFieldValue(merged.claimedAtIso) && !isEmptyFieldValue(existingHouse.claimedAtIso)) {
    merged.claimedAtIso = existingHouse.claimedAtIso;
    blocked.push('firstHouse.claimedAtIso');
  }
  if (isEmptyFieldValue(merged.category) && !isEmptyFieldValue(existingHouse.category)) {
    merged.category = existingHouse.category;
    if (existingHouse.categoryLabel) merged.categoryLabel = existingHouse.categoryLabel;
    if (existingHouse.categoryBonusLabel) merged.categoryBonusLabel = existingHouse.categoryBonusLabel;
    if (typeof existingHouse.categoryIncomeBonusPct === 'number') {
      merged.categoryIncomeBonusPct = existingHouse.categoryIncomeBonusPct;
    }
    if (typeof existingHouse.upgradeDiscountPct === 'number') {
      merged.upgradeDiscountPct = existingHouse.upgradeDiscountPct;
    }
    blocked.push('firstHouse.category');
  }
  if (isEmptyFieldValue(merged.tier) && !isEmptyFieldValue(existingHouse.tier)) {
    merged.tier = existingHouse.tier;
    if (existingHouse.tierLabel) merged.tierLabel = existingHouse.tierLabel;
    if (typeof existingHouse.incomeBonusPct === 'number') {
      merged.incomeBonusPct = existingHouse.incomeBonusPct;
    }
    blocked.push('firstHouse.tier');
  }
  return merged;
}

export function mergeCloudAndLocalState(
  cloudState: HydratedPlayerState,
  localBundle: LegacyLocalBundle,
): {
  merged: HydratedPlayerState;
  backfillPayload: Record<string, unknown> | null;
} {
  const blocked: string[] = [];
  const backfill: Record<string, unknown> = {};

  // KTP per-field merge (prefer cloud non-empty, fallback to local non-empty)
  const mergedKtp: PlayerKtp = {
    username: cloudState.ktp.username || localBundle.ktp?.username || '',
    countryCode: cloudState.ktp.countryCode || localBundle.ktp?.countryCode || '',
    avatarId: cloudState.ktp.avatarId || localBundle.ktp?.avatarId || 'av-01',
    ktpNumber: cloudState.ktp.ktpNumber || localBundle.ktp?.ktpNumber || '',
    issuedAtIso: cloudState.ktp.issuedAtIso || localBundle.ktp?.issuedAtIso || '',
  };

  if (cloudState.ktp.username && !localBundle.ktp?.username) {
    blocked.push('local.username');
  }
  if (!cloudState.ktp.avatarId && localBundle.ktp?.avatarId) {
    backfill.avatarId = truncate(localBundle.ktp.avatarId.replace(/[^a-zA-Z0-9_-]/g, ''), 32, 'av-01');
  }

  // Resources merge: take non-zero/non-empty value; never let 0 wipe out existing positive value
  let gold = cloudState.progress.gold;
  if (gold === 0 && localBundle.progress.gold > 0) {
    gold = clamp(Math.floor(localBundle.progress.gold), 0, 1000000000);
    backfill.gold = gold;
  } else if (gold > 0 && localBundle.progress.gold === 0) {
    blocked.push('gold');
  }

  let diamond = cloudState.progress.diamond;
  if (diamond === 0 && localBundle.progress.diamond > 0) {
    diamond = clamp(Math.floor(localBundle.progress.diamond), 0, 1000000000);
    backfill.diamond = diamond;
  } else if (diamond > 0 && localBundle.progress.diamond === 0) {
    blocked.push('diamond');
  }

  let xp = cloudState.progress.xp;
  if (xp === 0 && localBundle.progress.xp > 0) {
    xp = clamp(Math.floor(localBundle.progress.xp), 0, 1000000000);
    backfill.xp = xp;
  } else if (xp > 0 && localBundle.progress.xp === 0) {
    blocked.push('xp');
  }

  let level = Math.max(cloudState.progress.level, calculateLevel(xp));
  if (cloudState.progress.level <= 0 && localBundle.progress.level > 0) {
    level = clamp(Math.floor(localBundle.progress.level), 1, 10000);
    backfill.level = level;
  } else if (level > cloudState.progress.level) {
    backfill.level = level;
  } else if (cloudState.progress.level > 0 && localBundle.progress.level === 0) {
    blocked.push('level');
  }

  // Stamps union merge: preserve every country stamp from both cloud and local
  const cloudStamps = cloudState.progress.visited ?? {};
  const localStamps = sanitizeStamps(localBundle.progress.visited ?? {});
  const mergedStamps: Record<string, string> = { ...localStamps, ...cloudStamps };
  const hasNewLocalStamp = Object.keys(localStamps).some((k) => !cloudStamps[k]);
  if (hasNewLocalStamp && Object.keys(mergedStamps).length > 0) {
    backfill.stamps = mergedStamps;
  } else if (Object.keys(cloudStamps).length > 0 && Object.keys(localStamps).length === 0) {
    blocked.push('stamps');
  }

  // First house merge: never discard an existing cloud or local house
  let mergedHouse: PlayerHouse | null = cloudState.house;
  if (!mergedHouse && localBundle.house) {
    const serialized = serializeHouseForCloud(localBundle.house);
    if (serialized) {
      mergedHouse = localBundle.house;
      backfill.firstHouse = serialized;
    }
  } else if (mergedHouse && !localBundle.house) {
    blocked.push('firstHouse');
  }

  if (blocked.length > 0) {
    console.log(
      '[Terranoova Save Guard] (merge saat login) Field kosong dicegah menimpa data yang sudah ada:',
      blocked,
    );
  }

  return {
    merged: {
      ktp: mergedKtp,
      progress: {
        gold,
        diamond,
        xp,
        level,
        visited: mergedStamps,
      },
      house: mergedHouse,
      work: cloudState.work,
      education: cloudState.education,
      titleVisibility: cloudState.titleVisibility,
      status: cloudState.status,
      statusNeedsInit: cloudState.statusNeedsInit,
      expedition: cloudState.expedition,
      tutorial: cloudState.tutorial,
      inventory: cloudState.inventory,
      dailyReward: cloudState.dailyReward,
      dailyEarnings: cloudState.dailyEarnings,
      houseTimerCompleted: cloudState.houseTimerCompleted,
    },
    backfillPayload: Object.keys(backfill).length > 0 ? backfill : null,
  };
}

export async function safeMergeUserToCloud(
  uid: string,
  incomingPatch: Record<string, unknown>,
): Promise<void> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    const snap = await getDoc(userRef);
    const existingData = snap.exists() ? (snap.data() as Record<string, unknown>) : {};
    const safePayload: Record<string, unknown> = {};
    const blocked: string[] = [];

    for (const [key, val] of Object.entries(incomingPatch)) {
      if (key === 'updatedAt') continue;

      const existingVal = existingData[key];

      // Special strict guard for firstHouse
      if (key === 'firstHouse') {
        const hasExistingHouse = Boolean(getPlayerHouse({ firstHouse: existingVal }));
        const hasIncomingHouse = isValidCloudHouseDoc(val);
        if (!hasIncomingHouse) {
          if (hasExistingHouse || !isEmptyFieldValue(existingVal)) {
            blocked.push('firstHouse');
          }
          continue;
        }
        safePayload.firstHouse = hasExistingHouse && isPlainRecord(existingVal)
          ? mergeHousePreservingFields(existingVal as unknown as CloudFirstHouse, val, blocked)
          : val;
        continue;
      }

      // Special union guard for stamps map
      if (key === 'stamps') {
        const existingStamps = isPlainRecord(existingVal) ? existingVal : {};
        const incomingStamps = isPlainRecord(val) ? val : {};
        const existingCount = Object.keys(existingStamps).length;
        const incomingCount = Object.keys(incomingStamps).length;
        if (incomingCount === 0 && existingCount > 0) {
          blocked.push('stamps');
          continue;
        }
        if (incomingCount > 0) {
          safePayload.stamps = { ...existingStamps, ...incomingStamps };
        }
        continue;
      }

      // Block 0 from overwriting non-zero gold/xp/level
      if (ZERO_PROTECTED_FIELDS.has(key)) {
        const incomingNum = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : null;
        const existingNum =
          typeof existingVal === 'number' && Number.isFinite(existingVal)
            ? Math.floor(existingVal)
            : 0;
        if (incomingNum === null || (incomingNum <= 0 && existingNum > 0)) {
          blocked.push(key);
          continue;
        }
        safePayload[key] = incomingNum;
        continue;
      }

      // General guard against empty values overwriting non-empty existing cloud values
      if (isEmptyFieldValue(val)) {
        if (!isEmptyFieldValue(existingVal)) {
          blocked.push(key);
        }
        continue;
      }

      safePayload[key] = val;
    }

    if (blocked.length > 0) {
      console.log(
        '[Terranoova Save Guard] (Firestore) Field kosong dicegah menimpa data lama:',
        blocked,
      );
    }

    if (Object.keys(safePayload).length === 0) {
      return;
    }

    safePayload.updatedAt = serverTimestamp();
    await setDoc(userRef, safePayload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncStampToCloud(
  uid: string,
  progress: PassportProgress,
  countryCode: string,
): Promise<void> {
  const code = sanitizeCountryCode(countryCode);
  const dateIso = progress.visited[code] ?? new Date().toISOString();
  await safeMergeUserToCloud(uid, {
    gold: clamp(Math.floor(progress.gold), 0, 1000000000),
    xp: clamp(Math.floor(progress.xp), 0, 1000000000),
    level: clamp(Math.floor(progress.level), 1, 10000),
    stamps: {
      [code]: truncate(dateIso, 40),
    },
  });
}

export async function syncHouseToCloud(
  uid: string,
  house: PlayerHouse | null,
  resources?: { gold?: number; diamond?: number },
): Promise<void> {
  const serialized = serializeHouseForCloud(house);
  const payload: Record<string, unknown> = {};
  if (serialized) {
    payload.firstHouse = serialized;
  } else {
    payload.firstHouse = null;
  }
  if (typeof resources?.gold === 'number') {
    payload.gold = clamp(Math.floor(resources.gold), 0, 1000000000);
  }
  if (typeof resources?.diamond === 'number') {
    payload.diamond = clamp(Math.floor(resources.diamond), 0, 1000000000);
  }
  await safeMergeUserToCloud(uid, payload);
}

export type StartHouseUpgradeResult =
  | {
      ok: true;
      gold: number;
      house: PlayerHouse;
      costGold: number;
    }
  | {
      ok: false;
      reason:
        | 'no_profile'
        | 'no_house'
        | 'already_upgrading'
        | 'max_level'
        | 'insufficient_gold'
        | 'invalid_cost';
      gold?: number;
      house?: PlayerHouse | null;
      requiredGold?: number;
    };

export async function startHouseUpgradeInCloud(
  uid: string,
  params: {
    targetLevel: number;
    costGold: number;
    durationSec: number;
    fallbackHouse: PlayerHouse;
    startedAtMs?: number;
  },
): Promise<StartHouseUpgradeResult> {
  const costGold = Math.floor(Number(params.costGold));
  if (!Number.isFinite(params.costGold) || costGold <= 0) {
    return { ok: false, reason: 'invalid_cost' };
  }

  const targetLevel = clamp(Math.floor(params.targetLevel), 2, 10);
  const durationMs = Math.max(1, Math.floor(params.durationSec)) * 1000;
  const startedAtMs =
    typeof params.startedAtMs === 'number' && Number.isFinite(params.startedAtMs)
      ? params.startedAtMs
      : Date.now();
  const userRef = doc(db, 'users', uid);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) {
        return { ok: false as const, reason: 'no_profile' as const };
      }

      const data = snap.data() as CloudUserDoc;
      const currentGold =
        typeof data.gold === 'number' && Number.isFinite(data.gold)
          ? Math.max(0, Math.floor(data.gold))
          : 0;
      const existingHouse =
        getPlayerHouse(data as unknown as Record<string, unknown>, data.citizenshipCode) ??
        params.fallbackHouse;

      if (!existingHouse) {
        return { ok: false as const, reason: 'no_house' as const, gold: currentGold };
      }

      if (existingHouse.level >= 10) {
        return {
          ok: false as const,
          reason: 'max_level' as const,
          gold: currentGold,
          house: existingHouse,
        };
      }

      if (
        existingHouse.pendingLevel !== null &&
        existingHouse.buildEndsAt !== null &&
        existingHouse.buildEndsAt > startedAtMs
      ) {
        return {
          ok: false as const,
          reason: 'already_upgrading' as const,
          gold: currentGold,
          house: existingHouse,
        };
      }

      if (currentGold < costGold) {
        return {
          ok: false as const,
          reason: 'insufficient_gold' as const,
          gold: currentGold,
          requiredGold: costGold,
          house: existingHouse,
        };
      }

      const nextGold = clamp(currentGold - costGold, 0, 1000000000);
      const nextHouse: PlayerHouse = {
        ...existingHouse,
        pendingLevel: targetLevel,
        buildStartedAt: startedAtMs,
        buildEndsAt: startedAtMs + durationMs,
      };
      const serializedHouse = serializeHouseForCloud(nextHouse);
      if (!serializedHouse) {
        return {
          ok: false as const,
          reason: 'no_house' as const,
          gold: currentGold,
          house: existingHouse,
        };
      }

      // Atomic write: Gold deduction (including down to 0) and upgrade timer saved together.
      // Bypasses safeMergeUserToCloud's ZERO_PROTECTED_FIELDS guard which previously dropped gold: 0.
      tx.set(
        userRef,
        {
          gold: nextGold,
          firstHouse: serializedHouse,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      return {
        ok: true as const,
        gold: nextGold,
        house: nextHouse,
        costGold,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function initializeWalletIfMissing(
  uid: string,
  fallbackCountryCode: string,
): Promise<WorkState | null> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) return null;
      const data = snap.data() as CloudUserDoc;
      const countryCode = data.citizenshipCode || fallbackCountryCode;
      const patch: Record<string, unknown> = {};

      const hasCurrency =
        typeof data.walletCurrency === 'string' && /^[A-Z]{2,5}$/.test(data.walletCurrency.trim());
      const walletCurrency = hasCurrency
        ? data.walletCurrency!.trim().toUpperCase()
        : getCountryCurrencyCode(countryCode);
      if (!hasCurrency) patch.walletCurrency = walletCurrency;

      const hasAmount =
        typeof data.walletAmount === 'number' &&
        Number.isFinite(data.walletAmount) &&
        data.walletAmount >= 0;
      const walletAmount = hasAmount ? roundWalletAmount(data.walletAmount!, walletCurrency) : 0;
      if (!hasAmount) patch.walletAmount = 0;

      const hasJobSkills =
        Boolean(data.jobSkills) && typeof data.jobSkills === 'object' && !Array.isArray(data.jobSkills);
      const jobSkills = sanitizeJobSkills(data.jobSkills);
      if (!hasJobSkills) patch.jobSkills = {};

      const hasActiveShiftField = 'activeShift' in data;
      const activeShift = sanitizeActiveShift(data.activeShift);
      if (!hasActiveShiftField) patch.activeShift = null;

      if (Object.keys(patch).length > 0) {
        patch.updatedAt = serverTimestamp();
        tx.set(userRef, patch, { merge: true });
      }

      return {
        walletCurrency,
        walletAmount,
        activeShift,
        jobSkills,
        walletNeedsInit: false,
      };
    });
  } catch (error) {
    console.warn(`[Terranoova] Gagal inisialisasi dompet ${path}:`, error);
    return null;
  }
}

export type StartShiftResult =
  | { ok: true; shift: ActiveShift }
  | { ok: false; reason: 'shift_active'; existingShift: ActiveShift }
  | { ok: false; reason: 'other_activity_active'; activity: ActiveActivityInfo }
  | { ok: false; reason: 'no_profile' };

export async function startJobShiftInCloud(
  uid: string,
  shift: ActiveShift,
  options?: { isQuizActive?: boolean },
): Promise<StartShiftResult> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const cleanShift: ActiveShift = {
    shiftId: truncate(shift.shiftId, 80, `sh-${Date.now()}`),
    jobId: shift.jobId,
    startedAt: Math.floor(Math.max(0, shift.startedAt)),
    endsAt: Math.floor(Math.max(shift.startedAt, shift.endsAt)),
    expectedPay: Math.max(0, Math.round(shift.expectedPay * 100) / 100),
  };

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) return { ok: false, reason: 'no_profile' } as const;
      const data = snap.data() as CloudUserDoc;
      const existing = sanitizeActiveShift(data.activeShift);
      if (existing) {
        return { ok: false, reason: 'shift_active', existingShift: existing } as const;
      }
      const otherActivity = getActiveActivity({
        education: sanitizeEducationState(data),
        activeExpedition: sanitizeActiveExpedition(data.expedition),
        isQuizActive: options?.isQuizActive,
      });
      if (otherActivity) {
        return { ok: false, reason: 'other_activity_active', activity: otherActivity } as const;
      }
      tx.set(
        userRef,
        {
          activeShift: cleanShift,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      return { ok: true, shift: cleanShift } as const;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export type CancelShiftResult =
  | { ok: true }
  | { ok: false; reason: 'no_active_shift' | 'no_profile' };

export async function cancelJobShiftInCloud(uid: string): Promise<CancelShiftResult> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) return { ok: false, reason: 'no_profile' } as const;
      const data = snap.data() as CloudUserDoc;
      const existing = sanitizeActiveShift(data.activeShift);
      if (!existing) return { ok: false, reason: 'no_active_shift' } as const;
      tx.set(
        userRef,
        {
          activeShift: null,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      return { ok: true } as const;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export type ClaimShiftResult =
  | {
      ok: true;
      jobId: JobId;
      reward: number;
      walletCurrency: string;
      walletAmount: number;
      jobSkills: JobSkillsMap;
      xp: number;
      level: number;
      xpGained: number;
      leveledUp: boolean;
      careerLevel: number;
      careerLevelUp: boolean;
      dailyEarnings: DailyEarningsState;
      dailyPct: number;
    }
  | { ok: false; reason: 'already_claimed' | 'not_finished' | 'no_profile'; endsAt?: number };

export async function claimJobShiftInCloud(
  uid: string,
  shiftId: string,
  fallbackCountryCode: string,
  localDateKey?: string,
): Promise<ClaimShiftResult> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const todayKey = localDateKey || getLocalDateKey();

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) return { ok: false, reason: 'no_profile' } as const;
      const data = snap.data() as CloudUserDoc;
      const existingShift = sanitizeActiveShift(data.activeShift);

      if (!existingShift || existingShift.shiftId !== shiftId) {
        return { ok: false, reason: 'already_claimed' } as const;
      }

      if (Date.now() < existingShift.endsAt) {
        return { ok: false, reason: 'not_finished', endsAt: existingShift.endsAt } as const;
      }

      const countryCode = data.citizenshipCode || fallbackCountryCode;
      const walletCurrency = sanitizeWalletCurrency(data.walletCurrency, countryCode);
      const currentWallet =
        typeof data.walletAmount === 'number' && Number.isFinite(data.walletAmount)
          ? Math.max(0, roundWalletAmount(data.walletAmount, walletCurrency))
          : 0;

      // Rumus gaji baru: (gaji bulanan profesi / 30 / 10) × indeks upah negara × bonus pendidikan × rem harian gabungan.
      const jobDef = JOB_BY_ID[existingShift.jobId];
      const factor = getCurrencyFactor(walletCurrency);
      const wageIndex = getCountryWageIndex(countryCode);
      const educationLevel = normalizeEducationLevel(data.educationLevel);
      const educationPct = getEducationBonusPct(educationLevel);
      const rawFullPay =
        ((jobDef.basePayBnd * factor) / 30 / 10) * wageIndex * (1 + educationPct / 100);

      const currentDaily = sanitizeDailyEarningsState(data.dailyEarnings, todayKey);
      const activityNumber = currentDaily.count + 1;
      const dailyMultiplier = getDailyEarningsMultiplierForActivity(activityNumber);
      const reward = roundPayNominal(rawFullPay * dailyMultiplier, walletCurrency);
      const nextDailyEarnings: DailyEarningsState = {
        dateKey: currentDaily.dateKey,
        count: Math.min(100000, activityNumber),
      };

      const newWalletAmount = roundWalletAmount(
        clamp(currentWallet + reward, 0, 1000000000000),
        walletCurrency,
      );

      const jobSkills = sanitizeJobSkills(data.jobSkills);
      const prevEntry = jobSkills[existingShift.jobId] ?? { totalShift: 0, level: 1 };
      const newTotalShift = prevEntry.totalShift + 1;
      const newCareerLevel = getCareerLevelFromShifts(newTotalShift);
      const nextJobSkills: JobSkillsMap = {
        ...jobSkills,
        [existingShift.jobId]: {
          totalShift: newTotalShift,
          level: newCareerLevel,
        },
      };

      const currentXp =
        typeof data.xp === 'number' && Number.isFinite(data.xp)
          ? Math.max(0, Math.floor(data.xp))
          : 0;
      const currentLevel =
        typeof data.level === 'number' && Number.isFinite(data.level)
          ? Math.max(1, Math.floor(data.level))
          : calculateLevel(currentXp);
      const newXp = clamp(currentXp + SHIFT_XP_REWARD, 0, 1000000000);
      const newLevel = Math.max(currentLevel, calculateLevel(newXp));

      tx.set(
        userRef,
        {
          walletCurrency,
          walletAmount: newWalletAmount,
          activeShift: null,
          jobSkills: nextJobSkills,
          xp: newXp,
          level: newLevel,
          dailyEarnings: nextDailyEarnings,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      return {
        ok: true,
        jobId: existingShift.jobId,
        reward,
        walletCurrency,
        walletAmount: newWalletAmount,
        jobSkills: nextJobSkills,
        xp: newXp,
        level: newLevel,
        xpGained: SHIFT_XP_REWARD,
        leveledUp: newLevel > currentLevel,
        careerLevel: newCareerLevel,
        careerLevelUp: newCareerLevel > prevEntry.level,
        dailyEarnings: nextDailyEarnings,
        dailyPct: Math.round(dailyMultiplier * 100),
      } as const;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export type EnrollStudyResult =
  | {
      ok: true;
      education: EducationState;
      walletAmount: number;
      walletCurrency: string;
      costPaid: number;
    }
  | {
      ok: false;
      reason:
        | 'already_studying'
        | 'prerequisite_not_met'
        | 'already_completed'
        | 'insufficient_funds'
        | 'major_required'
        | 'other_activity_active'
        | 'no_profile';
      requiredCost?: number;
      walletAmount?: number;
      walletCurrency?: string;
      activity?: ActiveActivityInfo;
    };

export async function enrollStudyInCloud(
  uid: string,
  targetLevel: StudyingLevel,
  options?: { major?: EducationMajorId | null; ktpCountryCode?: string },
): Promise<EnrollStudyResult> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const config = STUDY_LEVEL_CONFIG[targetLevel];

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) return { ok: false, reason: 'no_profile' } as const;
      const data = snap.data() as CloudUserDoc;
      const current = sanitizeEducationState(data);

      if (hasEducationAtLeast(current.educationLevel, targetLevel)) {
        return { ok: false, reason: 'already_completed' } as const;
      }
      if (current.studyingLevel) {
        return { ok: false, reason: 'already_studying' } as const;
      }
      const otherActivity = getActiveActivity({
        activeShift: sanitizeActiveShift(data.activeShift),
        activeExpedition: sanitizeActiveExpedition(data.expedition),
      });
      if (otherActivity) {
        return { ok: false, reason: 'other_activity_active', activity: otherActivity } as const;
      }
      if (current.educationLevel !== config.prerequisite) {
        return { ok: false, reason: 'prerequisite_not_met' } as const;
      }

      const fallbackCode = data.citizenshipCode || options?.ktpCountryCode || 'ID';
      const walletCurrency = sanitizeWalletCurrency(data.walletCurrency, fallbackCode);
      const currentWallet =
        typeof data.walletAmount === 'number' && Number.isFinite(data.walletAmount)
          ? Math.max(0, roundWalletAmount(data.walletAmount, walletCurrency))
          : 0;
      const costLocal = getEducationCostLocal(
        config.costBnd,
        getCurrencyFactor(walletCurrency),
        fallbackCode,
      );

      if (currentWallet < costLocal) {
        return {
          ok: false,
          reason: 'insufficient_funds',
          requiredCost: costLocal,
          walletAmount: currentWallet,
          walletCurrency,
        } as const;
      }

      let nextMajor: EducationMajorId | null = current.educationMajor;
      let nextAlmamater: string | null = current.almamater;
      const patch: Record<string, unknown> = {
        studyingLevel: targetLevel,
        studyStartedAt: Date.now(),
        studyPointsFromLessons: 0,
        updatedAt: serverTimestamp(),
      };

      if (costLocal > 0) {
        patch.walletAmount = currentWallet - costLocal;
      }

      if (targetLevel === 'S1') {
        if (!nextMajor) {
          const picked = normalizeEducationMajor(options?.major);
          if (!picked) {
            return { ok: false, reason: 'major_required' } as const;
          }
          nextMajor = picked;
          patch.educationMajor = picked;
        }
        if (!nextAlmamater) {
          const ktpCode = (data.citizenshipCode || options?.ktpCountryCode || 'ID').toUpperCase();
          const citizenCountry = ALL_COUNTRIES.find((c) => c.code === ktpCode) ?? null;
          nextAlmamater = truncate(buildAlmamaterName(citizenCountry), 120, 'Universitas Terranoova');
          patch.almamater = nextAlmamater;
        }
      }

      tx.set(userRef, patch, { merge: true });

      return {
        ok: true,
        walletAmount: currentWallet - costLocal,
        walletCurrency,
        costPaid: costLocal,
        education: {
          ...current,
          studyingLevel: targetLevel,
          studyStartedAt: patch.studyStartedAt as number,
          studyPointsFromLessons: 0,
          educationMajor: nextMajor,
          almamater: nextAlmamater,
        },
      } as const;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export type SubmitLessonResult =
  | { ok: true; education: EducationState; pointsAdded: number }
  | { ok: false; reason: 'not_studying' | 'cooldown' | 'already_full' | 'no_profile'; education?: EducationState };

export async function submitLessonPointsInCloud(
  uid: string,
  targetLevel: StudyingLevel,
  rawPointsEarned: number,
): Promise<SubmitLessonResult> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const config = STUDY_LEVEL_CONFIG[targetLevel];
  const maxPerQuiz = 5 * config.lessonPointsPerCorrect;
  const clampedEarned = clamp(Math.floor(rawPointsEarned || 0), 0, maxPerQuiz);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) return { ok: false, reason: 'no_profile' } as const;
      const current = sanitizeEducationState(snap.data() as CloudUserDoc);

      if (current.studyingLevel !== targetLevel) {
        return { ok: false, reason: 'not_studying', education: current } as const;
      }

      const now = Date.now();
      if (current.lastLessonAt !== null && now < current.lastLessonAt + LESSON_COOLDOWN_MS) {
        return { ok: false, reason: 'cooldown', education: current } as const;
      }

      const progress = computeStudyProgress(current, now);
      if (!progress || progress.remainingPoints <= 0) {
        return { ok: false, reason: 'already_full', education: current } as const;
      }

      const pointsAdded = Math.min(clampedEarned, progress.remainingPoints);
      const nextLessonPoints = clamp(
        current.studyPointsFromLessons + pointsAdded,
        0,
        config.targetPoints,
      );

      tx.set(
        userRef,
        {
          studyPointsFromLessons: nextLessonPoints,
          lastLessonAt: now,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      return {
        ok: true,
        pointsAdded,
        education: {
          ...current,
          studyPointsFromLessons: nextLessonPoints,
          lastLessonAt: now,
        },
      } as const;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export type ClaimDiplomaResult =
  | { ok: true; education: EducationState; graduatedLevel: StudyingLevel }
  | { ok: false; reason: 'already_claimed' | 'not_ready' | 'no_profile'; education?: EducationState };

export async function claimDiplomaInCloud(
  uid: string,
  targetLevel: StudyingLevel,
): Promise<ClaimDiplomaResult> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const config = STUDY_LEVEL_CONFIG[targetLevel];

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) return { ok: false, reason: 'no_profile' } as const;
      const current = sanitizeEducationState(snap.data() as CloudUserDoc);

      // Strict anti double-claim guard
      if (
        current.studyingLevel !== targetLevel ||
        current.educationLevel !== config.prerequisite
      ) {
        return { ok: false, reason: 'already_claimed', education: current } as const;
      }

      const progress = computeStudyProgress(current, Date.now());
      if (!progress || !progress.canGraduate) {
        return { ok: false, reason: 'not_ready', education: current } as const;
      }

      tx.set(
        userRef,
        {
          educationLevel: targetLevel,
          studyingLevel: null,
          studyStartedAt: null,
          studyPointsFromLessons: 0,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      return {
        ok: true,
        graduatedLevel: targetLevel,
        education: {
          ...current,
          educationLevel: targetLevel,
          studyingLevel: null,
          studyStartedAt: null,
          studyPointsFromLessons: 0,
        },
      } as const;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export type CancelStudyResult =
  | { ok: true; education: EducationState; cancelledLevel: StudyingLevel }
  | { ok: false; reason: 'not_studying' | 'no_profile'; education?: EducationState };

export async function cancelStudyInCloud(uid: string): Promise<CancelStudyResult> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) return { ok: false, reason: 'no_profile' } as const;
      const current = sanitizeEducationState(snap.data() as CloudUserDoc);
      if (!current.studyingLevel) {
        return { ok: false, reason: 'not_studying', education: current } as const;
      }
      const cancelledLevel = current.studyingLevel;
      tx.set(
        userRef,
        {
          studyingLevel: null,
          studyStartedAt: null,
          studyPointsFromLessons: 0,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      return {
        ok: true,
        cancelledLevel,
        education: {
          ...current,
          studyingLevel: null,
          studyStartedAt: null,
          studyPointsFromLessons: 0,
        },
      } as const;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveTitleVisibilityInCloud(
  uid: string,
  rawVisibility: TitleVisibility,
): Promise<TitleVisibility> {
  const path = `users/${uid}`;
  const sanitized = sanitizeTitleVisibility(rawVisibility);
  try {
    await setDoc(
      doc(db, 'users', uid),
      {
        titleVisibility: sanitized,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    return sanitized;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function savePlayerStatusInCloud(
  uid: string,
  rawStatus: PlayerStatus,
): Promise<PlayerStatus> {
  const path = `users/${uid}`;
  const nowMs = Date.now();
  const { status: sanitized } = sanitizePlayerStatus(rawStatus, nowMs);
  try {
    await setDoc(
      doc(db, 'users', uid),
      {
        status: sanitized,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    return sanitized;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export type PerformStatusActionResult =
  | { ok: true; status: PlayerStatus; actionId: StatusActionId }
  | {
      ok: false;
      reason: 'cooldown' | 'house_required' | 'other_activity_active' | 'no_profile';
      status?: PlayerStatus;
      remainingMs?: number;
      activity?: ActiveActivityInfo;
    };

export async function performStatusActionInCloud(
  uid: string,
  actionId: StatusActionId,
  options?: PlayerHouseLookupOptions & { isQuizActive?: boolean },
): Promise<PerformStatusActionResult> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const actionDef = STATUS_ACTIONS[actionId];

  try {
    let preloadedFallbackHouse: PlayerHouse | null = null;
    if (actionDef.requiresHouse && !options?.knownHouse && options?.username) {
      preloadedFallbackHouse = await loadOwnHouseFallback({
        uid,
        username: options.username,
        countryCode: options.countryCode,
      });
    }

    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) return { ok: false, reason: 'no_profile' } as const;
      const data = snap.data() as CloudUserDoc & Record<string, unknown>;

      if (actionId === 'rest') {
        const running = getActiveActivity({
          activeShift: sanitizeActiveShift(data.activeShift),
          education: sanitizeEducationState(data),
          activeExpedition: sanitizeActiveExpedition(data.expedition),
          isQuizActive: options?.isQuizActive,
        });
        if (running) {
          const nowMs = Date.now();
          const { status: current } = sanitizePlayerStatus(data.status, nowMs);
          return {
            ok: false,
            reason: 'other_activity_active',
            status: applyStatusDecay(current, nowMs).status,
            activity: running,
          } as const;
        }
      }

      if (actionDef.requiresHouse) {
        const resolvedHouse = await resolvePlayerHouseInTransaction(
          tx,
          uid,
          data,
          options,
          preloadedFallbackHouse,
        );
        if (!resolvedHouse) {
          const nowMs = Date.now();
          const { status: current } = sanitizePlayerStatus(data.status, nowMs);
          return {
            ok: false,
            reason: 'house_required',
            status: applyStatusDecay(current, nowMs).status,
          } as const;
        }
      }

      const nowMs = Date.now();
      const { status: rawCurrent } = sanitizePlayerStatus(data.status, nowMs);
      const remainingMs = getActionCooldownRemainingMs(rawCurrent, actionId, nowMs);
      if (remainingMs > 0) {
        return {
          ok: false,
          reason: 'cooldown',
          status: applyStatusDecay(rawCurrent, nowMs).status,
          remainingMs,
        } as const;
      }

      const nextStatus = applyStatusActionReward(rawCurrent, actionId, nowMs);
      tx.set(
        userRef,
        {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      return {
        ok: true,
        status: nextStatus,
        actionId,
      } as const;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export type BuyExpeditionVehicleResult =
  | { ok: true; vehicle: ExpeditionVehicleId; walletAmount: number; costPaid: number; walletCurrency: string }
  | {
      ok: false;
      reason: 'already_owned' | 'insufficient_funds' | 'no_profile';
      shortage?: number;
      walletAmount?: number;
      walletCurrency?: string;
    };

export async function buyExpeditionVehicleInCloud(
  uid: string,
  vehicleId: ExpeditionVehicleId,
  fallbackCountryCode: string,
): Promise<BuyExpeditionVehicleResult> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) return { ok: false, reason: 'no_profile' } as const;
      const data = snap.data() as CloudUserDoc;

      const currentVehicle = sanitizeExpeditionVehicle(data.expeditionVehicle);
      if (currentVehicle === vehicleId) {
        return { ok: false, reason: 'already_owned' } as const;
      }

      const countryCode = data.citizenshipCode || fallbackCountryCode;
      const walletCurrency = sanitizeWalletCurrency(data.walletCurrency, countryCode);
      const currentWallet =
        typeof data.walletAmount === 'number' && Number.isFinite(data.walletAmount)
          ? Math.max(0, roundWalletAmount(data.walletAmount, walletCurrency))
          : 0;
      const costPaid = getExpeditionVehicleCostLocal(vehicleId, walletCurrency);

      if (currentWallet < costPaid) {
        return {
          ok: false,
          reason: 'insufficient_funds',
          shortage: costPaid - currentWallet,
          walletAmount: currentWallet,
          walletCurrency,
        } as const;
      }

      const newWalletAmount = clamp(currentWallet - costPaid, 0, 1000000000000);
      tx.set(
        userRef,
        {
          expeditionVehicle: vehicleId,
          walletAmount: newWalletAmount,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      return {
        ok: true,
        vehicle: vehicleId,
        walletAmount: newWalletAmount,
        costPaid,
        walletCurrency,
      } as const;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export type StartExpeditionResult =
  | { ok: true; trip: ActiveExpedition }
  | {
      ok: false;
      reason: 'trip_active' | 'other_activity_active' | 'house_required' | 'no_profile';
      existingTrip?: ActiveExpedition;
      activity?: ActiveActivityInfo;
    };

export type StartExpeditionOptions = PlayerHouseLookupOptions & { isQuizActive?: boolean };

export async function startExpeditionInCloud(
  uid: string,
  trip: ActiveExpedition,
  options?: StartExpeditionOptions,
): Promise<StartExpeditionResult> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  const cloudTrip = serializeExpeditionForFirestore(trip);
  if (!cloudTrip.routePolyline || cloudTrip.routePolyline.length < 2) {
    throw new Error('Rute ekspedisi tidak valid (polyline kosong).');
  }

  const hydratedTrip: ActiveExpedition = {
    ...trip,
    ...cloudTrip,
    route: trip.route,
  };

  try {
    // Pre-check publicHouses by username only if needed (outside transaction since list queries cannot run inside tx)
    let preloadedFallbackHouse: PlayerHouse | null = null;
    if (!options?.knownHouse && options?.username) {
      preloadedFallbackHouse = await loadOwnHouseFallback({
        uid,
        username: options.username,
        countryCode: options.countryCode,
      });
    }

    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) return { ok: false, reason: 'no_profile' } as const;
      const data = snap.data() as CloudUserDoc & Record<string, unknown>;

      const garageHouse = await resolvePlayerHouseInTransaction(
        tx,
        uid,
        data,
        options,
        preloadedFallbackHouse,
      );

      if (!garageHouse) return { ok: false, reason: 'house_required' } as const;

      const existing = sanitizeActiveExpedition(data.expedition);
      if (existing) {
        return { ok: false, reason: 'trip_active', existingTrip: existing } as const;
      }

      const otherActivity = getActiveActivity({
        activeShift: sanitizeActiveShift(data.activeShift),
        education: sanitizeEducationState(data),
        isQuizActive: options?.isQuizActive,
      });
      if (otherActivity) {
        return { ok: false, reason: 'other_activity_active', activity: otherActivity } as const;
      }

      tx.set(
        userRef,
        {
          expedition: cloudTrip,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      return { ok: true, trip: hydratedTrip } as const;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export type CompleteExpeditionResult =
  | {
      ok: true;
      netPaid: number;
      walletCurrency: string;
      walletAmount: number;
      totalOrders: number;
      status?: PlayerStatus;
      dailyEarnings: DailyEarningsState;
      dailyPct: number;
    }
  | { ok: false; reason: 'no_active_trip' | 'not_finished' | 'no_profile'; remainingMs?: number };

export async function completeExpeditionInCloud(
  uid: string,
  fallbackCountryCode: string,
  localDateKey?: string,
): Promise<CompleteExpeditionResult> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const todayKey = localDateKey || getLocalDateKey();

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) return { ok: false, reason: 'no_profile' } as const;
      const data = snap.data() as CloudUserDoc;

      const existing = sanitizeActiveExpedition(data.expedition);
      if (!existing) return { ok: false, reason: 'no_active_trip' } as const;

      const nowMs = Date.now();
      const endsAt = existing.startedAt + existing.durationSec * 1000;
      if (nowMs < endsAt) {
        return { ok: false, reason: 'not_finished', remainingMs: endsAt - nowMs } as const;
      }

      const countryCode = data.citizenshipCode || fallbackCountryCode;
      const walletCurrency = sanitizeWalletCurrency(data.walletCurrency, countryCode);
      const currentWallet =
        typeof data.walletAmount === 'number' && Number.isFinite(data.walletAmount)
          ? Math.max(0, roundWalletAmount(data.walletAmount, walletCurrency))
          : 0;

      // Hitung ulang memakai skala ongkos Ekspedisi terbaru + rem harian gabungan.
      const rescaledFinance = calculateExpeditionFinance({
        emptyKm: existing.emptyKm,
        deliveryKm: existing.deliveryKm,
        vehicleId: existing.vehicle,
        isRental: Boolean(existing.isRental),
        currencyCode: walletCurrency,
        countryCode,
      });
      const currentDaily = sanitizeDailyEarningsState(data.dailyEarnings, todayKey);
      const activityNumber = currentDaily.count + 1;
      const dailyMultiplier = getDailyEarningsMultiplierForActivity(activityNumber);
      const paidNet =
        rescaledFinance.net > 0
          ? roundPayNominal(rescaledFinance.net * dailyMultiplier, walletCurrency)
          : rescaledFinance.net;
      const nextDailyEarnings: DailyEarningsState = {
        dateKey: currentDaily.dateKey,
        count: Math.min(100000, activityNumber),
      };

      const newWalletAmount = roundWalletAmount(
        clamp(currentWallet + paidNet, 0, 1000000000000),
        walletCurrency,
      );

      const currentOrders =
        typeof data.expeditionTotalOrders === 'number' && Number.isFinite(data.expeditionTotalOrders)
          ? Math.max(0, Math.floor(data.expeditionTotalOrders))
          : 0;
      const newTotalOrders = currentOrders + 1;

      const patch: Record<string, unknown> = {
        expedition: null,
        expeditionTotalOrders: newTotalOrders,
        walletCurrency,
        walletAmount: newWalletAmount,
        dailyEarnings: nextDailyEarnings,
        updatedAt: serverTimestamp(),
      };

      let nextStatus: PlayerStatus | undefined;
      if (data.status && typeof data.status === 'object') {
        const parsed = sanitizePlayerStatus(data.status, nowMs);
        const decayed = applyStatusDecay(parsed.status, nowMs).status;
        nextStatus = {
          ...decayed,
          energy: clampStatusValue(decayed.energy - EXPEDITION_ENERGY_COST),
          lastAt: nowMs,
        };
        patch.status = nextStatus;
      }

      tx.set(userRef, patch, { merge: true });

      return {
        ok: true,
        netPaid: paidNet,
        walletCurrency,
        walletAmount: newWalletAmount,
        totalOrders: newTotalOrders,
        dailyEarnings: nextDailyEarnings,
        dailyPct: Math.round(dailyMultiplier * 100),
        ...(nextStatus ? { status: nextStatus } : {}),
      } as const;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export type CancelExpeditionResult =
  | { ok: true; penaltyPaid: number; walletAmount: number; walletCurrency: string }
  | { ok: false; reason: 'no_active_trip' | 'no_profile' };

export async function cancelExpeditionInCloud(
  uid: string,
  fallbackCountryCode: string,
): Promise<CancelExpeditionResult> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) return { ok: false, reason: 'no_profile' } as const;
      const data = snap.data() as CloudUserDoc;

      const existing = sanitizeActiveExpedition(data.expedition);
      if (!existing) return { ok: false, reason: 'no_active_trip' } as const;

      const countryCode = data.citizenshipCode || fallbackCountryCode;
      const walletCurrency = sanitizeWalletCurrency(data.walletCurrency, countryCode);
      const currentWallet =
        typeof data.walletAmount === 'number' && Number.isFinite(data.walletAmount)
          ? Math.max(0, roundWalletAmount(data.walletAmount, walletCurrency))
          : 0;

      // Order hangus, tidak dapat bayaran, truk kembali ke rumah sebagai garasi.
      tx.set(
        userRef,
        {
          expedition: null,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      return {
        ok: true,
        penaltyPaid: 0,
        walletAmount: currentWallet,
        walletCurrency,
      } as const;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function publicHouseToPlayerHouse(other: PublicHouse): PlayerHouse {
  const safeArea = getSafeHouseAreaM2(other.baseAreaM2, other.footprintRing);
  const derivedTier = getHouseTier(safeArea);
  return {
    countryCode: other.countryCode,
    countryName: other.countryName,
    cityName: other.cityName,
    streetAddress: other.streetAddress,
    lng: other.lng,
    lat: other.lat,
    footprintRing: other.footprintRing,
    baseAreaM2: safeArea,
    isRare: safeArea < 100,
    tier: derivedTier.id,
    tierLabel: derivedTier.label,
    incomeBonusPct: derivedTier.incomeBonusPct,
    level: clamp(Math.floor(other.level), 1, 10),
    pendingLevel: null,
    buildStartedAt: null,
    buildEndsAt: null,
    claimedAtIso: other.claimedAtIso,
    status: other.status,
    price: other.price,
  };
}

export interface PublicOwnerProfilePayload {
  avatarId: string;
  level: number;
  visibleTitles: PublicOwnerVisibleTitles;
  wealthTotal?: number;
  wealthCurrency?: string;
}

export async function syncPublicHouseToCloud(
  uid: string,
  ktp: PlayerKtp,
  house: PlayerHouse,
  publicProfile?: PublicOwnerProfilePayload,
): Promise<void> {
  const points = serializeRing(house.footprintRing);
  if (points.length < 3) return;
  if (!isValidUsername(ktp.username)) return;

  const safeRing: [number, number][] = points.map((pt) => [pt.lng, pt.lat]);
  const safeArea = getSafeHouseAreaM2(house.baseAreaM2, safeRing);
  const centroid = computeRingCentroid(safeRing);
  const ownerCitizenshipCode = sanitizeCountryCode(ktp.countryCode);
  const ownerCountry = ALL_COUNTRIES.find((c) => c.code === ownerCitizenshipCode);
  const ownerCitizenshipName = truncate(
    ownerCountry?.name ?? ownerCitizenshipCode,
    100,
    ownerCitizenshipCode,
  );
  const countryCode = sanitizeCountryCode(house.countryCode);
  const houseCountry = ALL_COUNTRIES.find((c) => c.code === countryCode);
  const countryName = truncate(
    house.countryName || houseCountry?.name || countryCode,
    100,
    countryCode,
  );
  const cityName = truncate(house.cityName || houseCountry?.capital || '-', 100, '-');

  const payload: Record<string, unknown> = {
    ownerUid: uid,
    ownerUsername: ktp.username.trim(),
    ownerCitizenshipCode,
    ownerCitizenshipName,
    countryCode,
    countryName,
    cityName,
    lng: clamp(Number.isFinite(house.lng) ? house.lng : centroid[0], -180, 180),
    lat: clamp(Number.isFinite(house.lat) ? house.lat : centroid[1], -90, 90),
    footprintRingPoints: points,
    baseAreaM2: clamp(safeArea, 0.01, 1000000),
    level: clamp(Math.floor(Number.isFinite(house.level) ? house.level : 1), 1, 10),
    status: normalizeHouseStatus(house.status),
    price:
      typeof house.price === 'number' && Number.isFinite(house.price) && house.price >= 0
        ? clamp(house.price, 0, 1000000000)
        : null,
    claimedAtIso: truncate(house.claimedAtIso || new Date().toISOString(), 40, new Date().toISOString()),
    updatedAt: serverTimestamp(),
  };

  if (typeof house.streetAddress === 'string' && house.streetAddress.trim().length > 0) {
    payload.streetAddress = truncate(house.streetAddress, 160);
  }

  if (publicProfile) {
    const safeAvatarId = /^[a-zA-Z0-9_\-]+$/.test(publicProfile.avatarId)
      ? truncate(publicProfile.avatarId, 32, 'av-01')
      : 'av-01';
    payload.ownerAvatarId = safeAvatarId;
    payload.ownerLevel = clamp(
      Math.floor(Number.isFinite(publicProfile.level) ? publicProfile.level : 1),
      1,
      10000,
    );
    payload.ownerVisibleTitles = sanitizePublicOwnerVisibleTitles(publicProfile.visibleTitles);
    if (
      payload.ownerVisibleTitles &&
      typeof (payload.ownerVisibleTitles as PublicOwnerVisibleTitles).kekayaan === 'string' &&
      typeof publicProfile.wealthTotal === 'number' &&
      Number.isFinite(publicProfile.wealthTotal) &&
      publicProfile.wealthTotal >= 0 &&
      typeof publicProfile.wealthCurrency === 'string' &&
      /^[A-Z]{3,5}$/.test(publicProfile.wealthCurrency.toUpperCase())
    ) {
      payload.ownerWealthTotal = clamp(Math.round(publicProfile.wealthTotal), 0, 100000000000000);
      payload.ownerWealthCurrency = publicProfile.wealthCurrency.toUpperCase();
    }
  }

  // Strictly NO email, ktpNumber, walletAmount, gold, diamond, or house value breakdown in publicHouses!
  const path = `publicHouses/${uid}`;
  try {
    // When publicProfile is provided, write the complete document without nested-map merge
    // so any title category toggled OFF by the owner is completely deleted from Firestore.
    if (publicProfile) {
      await setDoc(doc(db, 'publicHouses', uid), payload);
    } else {
      await setDoc(doc(db, 'publicHouses', uid), payload, { merge: true });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadPublicHouses(excludeUid?: string): Promise<PublicHouse[]> {
  const path = 'publicHouses';
  try {
    const q = query(
      collection(db, 'publicHouses'),
      where('baseAreaM2', '>', 0),
      limit(200),
    );
    const snap = await getDocs(q);
    const houses: PublicHouse[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Partial<CloudPublicHouseDoc>;
      const ownerUid = typeof data.ownerUid === 'string' ? data.ownerUid : docSnap.id;
      if (excludeUid && ownerUid === excludeUid) return;
      if (
        !Array.isArray(data.footprintRingPoints) ||
        data.footprintRingPoints.length < 3 ||
        typeof data.ownerUsername !== 'string' ||
        typeof data.countryCode !== 'string'
      ) {
        return;
      }
      const ring: [number, number][] = data.footprintRingPoints
        .filter(
          (pt): pt is CloudHousePoint =>
            Boolean(pt) && typeof pt.lng === 'number' && typeof pt.lat === 'number',
        )
        .map((pt) => [pt.lng, pt.lat]);
      if (ring.length < 3) return;
      const centroid = computeRingCentroid(ring);
      const safeArea = getSafeHouseAreaM2(data.baseAreaM2, ring);
      const lng = typeof data.lng === 'number' && Number.isFinite(data.lng) ? data.lng : centroid[0];
      const lat = typeof data.lat === 'number' && Number.isFinite(data.lat) ? data.lat : centroid[1];

      const ownerCitizenshipCode = (data.ownerCitizenshipCode || data.countryCode).toUpperCase();
      const rawWealthTotal =
        typeof data.ownerWealthTotal === 'number'
          ? data.ownerWealthTotal
          : typeof data.ownerWealthTotal === 'string' && String(data.ownerWealthTotal).trim() !== ''
            ? Number(data.ownerWealthTotal)
            : NaN;
      const parsedWealthTotal =
        Number.isFinite(rawWealthTotal) && rawWealthTotal >= 0
          ? Math.min(Math.round(rawWealthTotal), 100000000000000)
          : undefined;
      const rawWealthCurrency =
        typeof data.ownerWealthCurrency === 'string'
          ? data.ownerWealthCurrency.trim().toUpperCase()
          : '';
      const parsedWealthCurrency =
        parsedWealthTotal !== undefined
          ? /^[A-Z]{3,5}$/.test(rawWealthCurrency)
            ? rawWealthCurrency
            : getCountryCurrencyCode(ownerCitizenshipCode)
          : undefined;

      houses.push({
        ownerUid,
        ownerUsername: data.ownerUsername,
        ownerAvatarId:
          typeof data.ownerAvatarId === 'string' && /^[a-zA-Z0-9_\-]+$/.test(data.ownerAvatarId)
            ? data.ownerAvatarId
            : undefined,
        ownerLevel:
          typeof data.ownerLevel === 'number' && Number.isFinite(data.ownerLevel)
            ? clamp(Math.floor(data.ownerLevel), 1, 10000)
            : undefined,
        ownerVisibleTitles:
          data.ownerVisibleTitles &&
          typeof data.ownerVisibleTitles === 'object' &&
          !Array.isArray(data.ownerVisibleTitles)
            ? sanitizePublicOwnerVisibleTitles(data.ownerVisibleTitles)
            : undefined,
        ownerWealthTotal: parsedWealthTotal,
        ownerWealthCurrency: parsedWealthCurrency,
        ownerCitizenshipCode,
        ownerCitizenshipName: data.ownerCitizenshipName || data.countryName || data.countryCode,
        countryCode: data.countryCode.toUpperCase(),
        countryName: data.countryName || data.countryCode,
        cityName: data.cityName || '-',
        streetAddress:
          typeof data.streetAddress === 'string' && data.streetAddress.trim().length > 0
            ? data.streetAddress.trim()
            : undefined,
        lng,
        lat,
        footprintRing: ring,
        baseAreaM2: safeArea,
        level:
          typeof data.level === 'number' && Number.isFinite(data.level)
            ? clamp(Math.floor(data.level), 1, 10)
            : 1,
        status: normalizeHouseStatus(data.status),
        price:
          typeof data.price === 'number' && Number.isFinite(data.price) && data.price >= 0
            ? data.price
            : null,
        claimedAtIso:
          typeof data.claimedAtIso === 'string' && data.claimedAtIso.length > 0
            ? data.claimedAtIso
            : new Date().toISOString(),
      });
    });
    return houses;
  } catch (error) {
    console.warn('[Terranoova] Gagal memuat daftar rumah publik:', error);
    return [];
  }
}

function pointInRingSimple(lng: number, lat: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function approxMetersBetween(lng1: number, lat1: number, lng2: number, lat2: number): number {
  const meanLat = ((lat1 + lat2) * Math.PI) / 360;
  const dx = (lng2 - lng1) * 111320 * Math.max(0.2, Math.cos(meanLat));
  const dy = (lat2 - lat1) * 110540;
  return Math.hypot(dx, dy);
}

export function findMatchingPublicHouse(
  otherHouses: PublicHouse[],
  lng: number,
  lat: number,
  candidateCentroid?: [number, number],
): PublicHouse | null {
  for (let i = 0; i < otherHouses.length; i++) {
    const h = otherHouses[i];
    if (pointInRingSimple(lng, lat, h.footprintRing)) {
      return h;
    }
    if (candidateCentroid && pointInRingSimple(candidateCentroid[0], candidateCentroid[1], h.footprintRing)) {
      return h;
    }
    const houseCenter = computeRingCentroid(h.footprintRing);
    if (approxMetersBetween(lng, lat, houseCenter[0], houseCenter[1]) < 4.5) {
      return h;
    }
    if (
      candidateCentroid &&
      approxMetersBetween(candidateCentroid[0], candidateCentroid[1], houseCenter[0], houseCenter[1]) < 6
    ) {
      return h;
    }
  }
  return null;
}

export async function saveTutorialStateInCloud(
  uid: string,
  tutorial: TutorialState,
): Promise<TutorialState> {
  const clean = sanitizeTutorialState(tutorial) ?? {
    step: 0,
    completedSteps: [],
    skipped: false,
    completed: false,
    rewardClaimed: false,
    dismissed: false,
    updatedAt: Date.now(),
  };
  const payload: TutorialState = {
    ...clean,
    updatedAt: Date.now(),
  };
  const userRef = doc(db, 'users', uid);
  try {
    await setDoc(
      userRef,
      {
        tutorial: payload,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export type ClaimTutorialRewardResult =
  | {
      ok: true;
      tutorial: TutorialState;
      walletCurrency: string;
      walletAmount: number;
      rewardAdded: number;
    }
  | {
      ok: false;
      reason: 'already_claimed' | 'no_profile';
      tutorial?: TutorialState | null;
    };

export async function claimTutorialRewardInCloud(
  uid: string,
  finalTutorial: TutorialState,
  ktpCountryCode: string,
): Promise<ClaimTutorialRewardResult> {
  const userRef = doc(db, 'users', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) {
        return { ok: false as const, reason: 'no_profile' as const };
      }
      const data = snap.data() as CloudUserDoc;
      const existingTutorial = sanitizeTutorialState(data.tutorial);
      if (existingTutorial?.rewardClaimed) {
        return {
          ok: false as const,
          reason: 'already_claimed' as const,
          tutorial: existingTutorial,
        };
      }
      const walletCurrency = sanitizeWalletCurrency(data.walletCurrency, data.citizenshipCode || ktpCountryCode);
      const currentWallet =
        typeof data.walletAmount === 'number' && Number.isFinite(data.walletAmount)
          ? Math.max(0, data.walletAmount)
          : 0;
      const rewardAdded = getTutorialRewardLocal(walletCurrency);
      const nextWallet = clamp(Math.round(currentWallet + rewardAdded), 0, 1000000000000);
      const nextTutorial: TutorialState = {
        ...finalTutorial,
        completed: true,
        skipped: false,
        dismissed: true,
        rewardClaimed: true,
        updatedAt: Date.now(),
      };
      tx.set(
        userRef,
        {
          tutorial: nextTutorial,
          walletCurrency,
          walletAmount: nextWallet,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      return {
        ok: true as const,
        tutorial: nextTutorial,
        walletCurrency,
        walletAmount: nextWallet,
        rewardAdded,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export type BuyShopItemResult =
  | {
      ok: true;
      inventory: PlayerInventory;
      walletCurrency: string;
      walletAmount: number;
      pricePaid: number;
      itemId: ShopItemId;
    }
  | {
      ok: false;
      reason: 'insufficient_funds' | 'stack_full' | 'no_profile';
      walletCurrency?: string;
      walletAmount?: number;
      requiredCost?: number;
      shortage?: number;
    };

export async function buyShopItemInCloud(
  uid: string,
  itemId: ShopItemId,
  ktpCountryCode: string,
): Promise<BuyShopItemResult> {
  const userRef = doc(db, 'users', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) {
        return { ok: false as const, reason: 'no_profile' as const };
      }
      const data = snap.data() as CloudUserDoc;
      const walletCurrency = sanitizeWalletCurrency(
        data.walletCurrency,
        data.citizenshipCode || ktpCountryCode,
      );
      const currentWallet =
        typeof data.walletAmount === 'number' && Number.isFinite(data.walletAmount)
          ? Math.max(0, roundWalletAmount(data.walletAmount, walletCurrency))
          : 0;
      const price = getShopItemPriceLocal(
        itemId,
        walletCurrency,
        data.citizenshipCode || ktpCountryCode,
      );
      if (currentWallet < price) {
        return {
          ok: false as const,
          reason: 'insufficient_funds' as const,
          walletCurrency,
          walletAmount: currentWallet,
          requiredCost: price,
          shortage: Math.max(0, roundWalletAmount(price - currentWallet, walletCurrency)),
        };
      }
      const currentInventory = sanitizeInventory(data.inventory);
      const currentQty = currentInventory[itemId] ?? 0;
      if (currentQty >= MAX_ITEM_STACK) {
        return { ok: false as const, reason: 'stack_full' as const };
      }
      const nextInventory: PlayerInventory = {
        ...currentInventory,
        [itemId]: Math.min(MAX_ITEM_STACK, currentQty + 1),
      };
      const nextWallet = roundWalletAmount(
        clamp(currentWallet - price, 0, 1000000000000),
        walletCurrency,
      );
      tx.set(
        userRef,
        {
          inventory: nextInventory,
          walletCurrency,
          walletAmount: nextWallet,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      return {
        ok: true as const,
        inventory: nextInventory,
        walletCurrency,
        walletAmount: nextWallet,
        pricePaid: price,
        itemId,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export type UseInventoryItemResult =
  | {
      ok: true;
      inventory: PlayerInventory;
      status: PlayerStatus;
      itemId: ShopItemId;
    }
  | {
      ok: false;
      reason: 'out_of_stock' | 'energy_full' | 'no_profile';
      inventory?: PlayerInventory;
      status?: PlayerStatus;
    };

export async function useInventoryItemInCloud(
  uid: string,
  itemId: ShopItemId,
): Promise<UseInventoryItemResult> {
  const userRef = doc(db, 'users', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) {
        return { ok: false as const, reason: 'no_profile' as const };
      }
      const data = snap.data() as CloudUserDoc;
      const nowMs = Date.now();
      const parsedStatus = sanitizePlayerStatus(data.status, nowMs);
      const decayedStatus = applyStatusDecay(parsedStatus.status, nowMs).status;
      const currentInventory = sanitizeInventory(data.inventory);
      const currentQty = currentInventory[itemId] ?? 0;
      if (currentQty <= 0) {
        return {
          ok: false as const,
          reason: 'out_of_stock' as const,
          inventory: currentInventory,
          status: decayedStatus,
        };
      }
      if (Math.round(decayedStatus.energy) >= 100) {
        return {
          ok: false as const,
          reason: 'energy_full' as const,
          inventory: currentInventory,
          status: decayedStatus,
        };
      }
      const def = SHOP_ITEM_BY_ID[itemId];
      const nextStatus: PlayerStatus = {
        energy: clampStatusValue(decayedStatus.energy + def.energyGain),
        health: clampStatusValue(decayedStatus.health + def.healthGain),
        social: clampStatusValue(decayedStatus.social + def.socialGain),
        lastAt: nowMs,
        cooldowns: decayedStatus.cooldowns,
      };
      const nextInventory: PlayerInventory = { ...currentInventory };
      const nextQty = currentQty - 1;
      if (nextQty > 0) {
        nextInventory[itemId] = nextQty;
      } else {
        delete nextInventory[itemId];
      }
      tx.set(
        userRef,
        {
          inventory: nextInventory,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      return {
        ok: true as const,
        inventory: nextInventory,
        status: nextStatus,
        itemId,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export type ClaimDailyRewardResult =
  | {
      ok: true;
      dailyReward: DailyRewardState;
      claimedDay: number;
      rewardAdded: number;
      walletCurrency: string;
      walletAmount: number;
    }
  | {
      ok: false;
      reason: 'already_claimed_today' | 'no_profile';
      dailyReward?: DailyRewardState;
      walletCurrency?: string;
      walletAmount?: number;
    };

export async function claimDailyRewardInCloud(
  uid: string,
  ktpCountryCode: string,
): Promise<ClaimDailyRewardResult> {
  const userRef = doc(db, 'users', uid);
  const nowMs = Date.now();
  const todayKey = getLocalDateKey(nowMs);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) {
        return { ok: false as const, reason: 'no_profile' as const };
      }
      const data = snap.data() as CloudUserDoc;
      const currentDaily = sanitizeDailyRewardState(data.dailyReward);
      const walletCurrency = sanitizeWalletCurrency(
        data.walletCurrency,
        data.citizenshipCode || ktpCountryCode,
      );
      const currentWallet =
        typeof data.walletAmount === 'number' && Number.isFinite(data.walletAmount)
          ? Math.max(0, data.walletAmount)
          : 0;

      if (currentDaily.lastClaimDate === todayKey) {
        return {
          ok: false as const,
          reason: 'already_claimed_today' as const,
          dailyReward: currentDaily,
          walletCurrency,
          walletAmount: currentWallet,
        };
      }

      const { nextState, claimedDay } = computeNextDailyRewardState(
        currentDaily,
        todayKey,
        nowMs,
      );
      const rewardAdded = getDailyRewardLocalAmount(claimedDay, walletCurrency);
      const nextWallet = clamp(Math.round(currentWallet + rewardAdded), 0, 1000000000000);

      tx.set(
        userRef,
        {
          dailyReward: nextState,
          walletCurrency,
          walletAmount: nextWallet,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      return {
        ok: true as const,
        dailyReward: nextState,
        claimedDay,
        rewardAdded,
        walletCurrency,
        walletAmount: nextWallet,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export type TradeGoldMode = 'buy' | 'sell';

export type TradeGoldResult =
  | {
      ok: true;
      mode: TradeGoldMode;
      quantity: number;
      gold: number;
      walletCurrency: string;
      walletAmount: number;
      unitPrice: number;
      totalAmount: number;
    }
  | {
      ok: false;
      reason:
        | 'invalid_quantity'
        | 'insufficient_wallet'
        | 'insufficient_gold'
        | 'no_profile';
      gold?: number;
      walletCurrency?: string;
      walletAmount?: number;
      requiredAmount?: number;
    };

export async function tradeGoldInCloud(
  uid: string,
  mode: TradeGoldMode,
  rawQuantity: number,
  ktpCountryCode: string,
): Promise<TradeGoldResult> {
  const quantity = Math.floor(Number(rawQuantity));
  if (!Number.isFinite(rawQuantity) || rawQuantity <= 0 || quantity <= 0 || quantity !== rawQuantity) {
    return { ok: false, reason: 'invalid_quantity' };
  }

  const userRef = doc(db, 'users', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) {
        return { ok: false as const, reason: 'no_profile' as const };
      }

      const data = snap.data() as CloudUserDoc;
      const walletCurrency = sanitizeWalletCurrency(
        data.walletCurrency,
        data.citizenshipCode || ktpCountryCode,
      );
      const currentWallet =
        typeof data.walletAmount === 'number' && Number.isFinite(data.walletAmount)
          ? Math.max(0, roundWalletAmount(data.walletAmount, walletCurrency))
          : 0;
      const currentGold =
        typeof data.gold === 'number' && Number.isFinite(data.gold)
          ? Math.max(0, Math.floor(data.gold))
          : 0;

      const prices = getGoldPricesInCurrency(walletCurrency);

      if (mode === 'buy') {
        const unitPrice = prices.buyPricePerGold;
        const totalAmount = calculateGoldTradeTotal(quantity, unitPrice, walletCurrency);
        if (currentWallet < totalAmount) {
          return {
            ok: false as const,
            reason: 'insufficient_wallet' as const,
            gold: currentGold,
            walletCurrency,
            walletAmount: currentWallet,
            requiredAmount: totalAmount,
          };
        }

        const nextWallet = roundWalletAmount(
          clamp(currentWallet - totalAmount, 0, 1000000000000),
          walletCurrency,
        );
        const nextGold = clamp(currentGold + quantity, 0, 1000000000);

        tx.set(
          userRef,
          {
            gold: nextGold,
            walletCurrency,
            walletAmount: nextWallet,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );

        return {
          ok: true as const,
          mode,
          quantity,
          gold: nextGold,
          walletCurrency,
          walletAmount: nextWallet,
          unitPrice,
          totalAmount,
        };
      }

      if (quantity > currentGold) {
        return {
          ok: false as const,
          reason: 'insufficient_gold' as const,
          gold: currentGold,
          walletCurrency,
          walletAmount: currentWallet,
          requiredAmount: quantity,
        };
      }

      const unitPrice = prices.sellPricePerGold;
      const totalAmount = calculateGoldTradeTotal(quantity, unitPrice, walletCurrency);
      const nextWallet = roundWalletAmount(
        clamp(currentWallet + totalAmount, 0, 1000000000000),
        walletCurrency,
      );
      const nextGold = clamp(currentGold - quantity, 0, 1000000000);

      tx.set(
        userRef,
        {
          gold: nextGold,
          walletCurrency,
          walletAmount: nextWallet,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      return {
        ok: true as const,
        mode,
        quantity,
        gold: nextGold,
        walletCurrency,
        walletAmount: nextWallet,
        unitPrice,
        totalAmount,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}



