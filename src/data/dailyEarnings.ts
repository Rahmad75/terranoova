export interface DailyEarningsState {
  /** Local device calendar date key in YYYY-MM-DD format. */
  dateKey: string;
  /** Number of completed Kerja + Ekspedisi earnings activities on dateKey. */
  count: number;
}

export const DAILY_FULL_EARNINGS_LIMIT = 10;
export const DAILY_HALF_EARNINGS_LIMIT = 20;
export const DAILY_HALF_MULTIPLIER = 0.5;
export const DAILY_QUARTER_MULTIPLIER = 0.25;

const DATE_KEY_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

/** Returns YYYY-MM-DD using the player device's local timezone (resets at local midnight). */
export function getLocalDateKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidLocalDateKey(raw: unknown): raw is string {
  return typeof raw === 'string' && DATE_KEY_PATTERN.test(raw);
}

export function createDefaultDailyEarningsState(nowMs: number = Date.now()): DailyEarningsState {
  return {
    dateKey: getLocalDateKey(nowMs),
    count: 0,
  };
}

/**
 * Sanitizes persisted dailyEarnings and resets count to 0 when the stored
 * dateKey differs from today's local date (midnight reset).
 */
export function sanitizeDailyEarningsState(
  raw: unknown,
  localDateKey?: string,
  nowMs: number = Date.now(),
): DailyEarningsState {
  const todayKey = isValidLocalDateKey(localDateKey) ? localDateKey : getLocalDateKey(nowMs);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { dateKey: todayKey, count: 0 };
  }
  const obj = raw as Record<string, unknown>;
  const storedKey = isValidLocalDateKey(obj.dateKey) ? obj.dateKey : '';
  const storedCount =
    typeof obj.count === 'number' && Number.isFinite(obj.count)
      ? Math.max(0, Math.min(100000, Math.floor(obj.count)))
      : 0;
  if (storedKey !== todayKey) {
    return { dateKey: todayKey, count: 0 };
  }
  return { dateKey: todayKey, count: storedCount };
}

/**
 * Multiplier for the N-th combined activity (Kerja + Ekspedisi) of the local day:
 * - #1..10:  100% (1.0)
 * - #11..20: 50%  (0.5)
 * - #21+:    25%  (0.25)
 */
export function getDailyEarningsMultiplierForActivity(activityNumber: number): number {
  const safe = Math.max(1, Math.floor(Number.isFinite(activityNumber) ? activityNumber : 1));
  if (safe <= DAILY_FULL_EARNINGS_LIMIT) return 1;
  if (safe <= DAILY_HALF_EARNINGS_LIMIT) return DAILY_HALF_MULTIPLIER;
  return DAILY_QUARTER_MULTIPLIER;
}

/** Multiplier that applies to the NEXT Kerja or Ekspedisi activity completed today. */
export function getNextDailyEarningsMultiplier(
  state: DailyEarningsState | null | undefined,
  localDateKey?: string,
): number {
  const normalized = sanitizeDailyEarningsState(state, localDateKey);
  return getDailyEarningsMultiplierForActivity(normalized.count + 1);
}

export function getNextDailyEarningsPct(
  state: DailyEarningsState | null | undefined,
  localDateKey?: string,
): number {
  return Math.round(getNextDailyEarningsMultiplier(state, localDateKey) * 100);
}

export function getRemainingFullDailyActivities(
  state: DailyEarningsState | null | undefined,
  localDateKey?: string,
): number {
  const normalized = sanitizeDailyEarningsState(state, localDateKey);
  return Math.max(0, DAILY_FULL_EARNINGS_LIMIT - normalized.count);
}

export function getDailyEarningsSummary(
  state: DailyEarningsState | null | undefined,
  localDateKey?: string,
): {
  countToday: number;
  remainingFull: number;
  nextActivityNumber: number;
  nextMultiplier: number;
  nextPct: number;
  shortNote: string;
} {
  const normalized = sanitizeDailyEarningsState(state, localDateKey);
  const countToday = normalized.count;
  const remainingFull = Math.max(0, DAILY_FULL_EARNINGS_LIMIT - countToday);
  const nextActivityNumber = countToday + 1;
  const nextMultiplier = getDailyEarningsMultiplierForActivity(nextActivityNumber);
  const nextPct = Math.round(nextMultiplier * 100);

  let shortNote: string;
  if (remainingFull > 0) {
    shortNote = `Sisa penghasilan penuh hari ini: ${remainingFull}/${DAILY_FULL_EARNINGS_LIMIT} kegiatan (Kerja + Ekspedisi).`;
  } else if (nextActivityNumber <= DAILY_HALF_EARNINGS_LIMIT) {
    const remainingHalf = DAILY_HALF_EARNINGS_LIMIT - countToday;
    shortNote = `Kuota penuh (10/10) habis · bayaran 50% (sisa ${remainingHalf} sebelum 25%).`;
  } else {
    shortNote = `Sudah ${countToday} kegiatan hari ini · bayaran 25% hingga tengah malam.`;
  }

  return {
    countToday,
    remainingFull,
    nextActivityNumber,
    nextMultiplier,
    nextPct,
    shortNote,
  };
}
