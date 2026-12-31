import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { ALL_COUNTRIES } from '../data/countries';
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
  reconcileHouseTimer,
  type PlayerHouse,
  type PlayerKtp,
} from './playerStorage';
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
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HydratedPlayerState {
  ktp: PlayerKtp;
  progress: PassportProgress;
  house: PlayerHouse | null;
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

export function serializeHouseForCloud(house: PlayerHouse | null): CloudFirstHouse | null {
  if (!house) return null;
  const points = serializeRing(house.footprintRing);
  if (points.length < 3) return null;

  const base: CloudFirstHouse = {
    countryCode: sanitizeCountryCode(house.countryCode),
    countryName: truncate(house.countryName, 100, house.countryCode),
    cityName: truncate(house.cityName, 100, '-'),
    lng: clamp(Number.isFinite(house.lng) ? house.lng : points[0].lng, -180, 180),
    lat: clamp(Number.isFinite(house.lat) ? house.lat : points[0].lat, -90, 90),
    footprintRingPoints: points,
    baseAreaM2: clamp(Number.isFinite(house.baseAreaM2) && house.baseAreaM2 > 0 ? house.baseAreaM2 : 1, 0.01, 1000000),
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
  };

  // Optional fields: include only when defined (Firestore rejects undefined values)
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
  if (!h || !Array.isArray(h.footprintRingPoints) || h.footprintRingPoints.length < 3) {
    return null;
  }
  const derivedTier = getHouseTier(h.baseAreaM2);
  const parsed: PlayerHouse = {
    countryCode: h.countryCode.toUpperCase(),
    countryName: h.countryName,
    cityName: h.cityName,
    lng: h.lng,
    lat: h.lat,
    footprintRing: h.footprintRingPoints.map((pt) => [pt.lng, pt.lat]),
    baseAreaM2: h.baseAreaM2,
    isRare: Boolean(h.isRare),
    tier: (h.tier as PlayerHouse['tier']) ?? derivedTier.id,
    tierLabel: h.tierLabel ?? derivedTier.label,
    incomeBonusPct: typeof h.incomeBonusPct === 'number' ? h.incomeBonusPct : derivedTier.incomeBonusPct,
    category: h.category as PlayerHouse['category'],
    categoryLabel: h.categoryLabel,
    categoryBonusLabel: h.categoryBonusLabel,
    categoryIncomeBonusPct: typeof h.categoryIncomeBonusPct === 'number' ? h.categoryIncomeBonusPct : 0,
    upgradeDiscountPct: typeof h.upgradeDiscountPct === 'number' ? h.upgradeDiscountPct : 0,
    distanceFromCenterM: typeof h.distanceFromCenterM === 'number' ? h.distanceFromCenterM : undefined,
    percentile: typeof h.percentile === 'number' ? h.percentile : undefined,
    rank: typeof h.rank === 'number' ? h.rank : undefined,
    comparedCount: typeof h.comparedCount === 'number' ? h.comparedCount : undefined,
    level: clamp(Math.floor(h.level), 1, 10),
    pendingLevel: typeof h.pendingLevel === 'number' ? h.pendingLevel : null,
    buildStartedAt: typeof h.buildStartedAt === 'number' ? h.buildStartedAt : null,
    buildEndsAt: typeof h.buildEndsAt === 'number' ? h.buildEndsAt : null,
    claimedAtIso: h.claimedAtIso,
  };
  return reconcileHouseTimer(parsed, Date.now());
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
  const rawHouse = deserializeHouseFromCloud(docData.firstHouse);
  const houseTimerCompleted = Boolean(
    docData.firstHouse &&
      docData.firstHouse.pendingLevel !== null &&
      rawHouse &&
      rawHouse.pendingLevel === null,
  );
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
}): Promise<CreateProfileResult> {
  const { user, ktp, initialProgress, initialHouse } = params;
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
        house: deserializeHouseFromCloud(firstHouse),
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

const ZERO_PROTECTED_FIELDS = new Set(['gold', 'xp', 'level']);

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
        const hasExistingHouse = isValidCloudHouseDoc(existingVal);
        const hasIncomingHouse = isValidCloudHouseDoc(val);
        if (!hasIncomingHouse) {
          if (hasExistingHouse || !isEmptyFieldValue(existingVal)) {
            blocked.push('firstHouse');
          }
          continue;
        }
        safePayload.firstHouse = hasExistingHouse
          ? mergeHousePreservingFields(existingVal, val, blocked)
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
