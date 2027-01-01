import { getCurrencyFactor, roundCurrencyNominal } from './jobs';

export interface DailyRewardDayDef {
  day: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  label: string;
  baseBnd: number;
}

export const DAILY_REWARD_DAYS: DailyRewardDayDef[] = [
  { day: 1, label: 'Hari 1', baseBnd: 2 },
  { day: 2, label: 'Hari 2', baseBnd: 3 },
  { day: 3, label: 'Hari 3', baseBnd: 5 },
  { day: 4, label: 'Hari 4', baseBnd: 3 },
  { day: 5, label: 'Hari 5', baseBnd: 5 },
  { day: 6, label: 'Hari 6', baseBnd: 7 },
  { day: 7, label: 'Hari 7', baseBnd: 10 },
];

export const DAILY_REWARD_CYCLE_LENGTH = 7;

export interface DailyRewardState {
  /** Jumlah hari yang sudah diambil pada siklus berjalan (0..7). */
  claimedCount: number;
  /** Tanggal kalender lokal terakhir mengambil (YYYY-MM-DD menurut zona waktu perangkat). */
  lastClaimDate: string | null;
  /** Epoch ms saat klaim terakhir (opsional). */
  lastClaimedAt?: number | null;
  /** Total klaim hadiah harian sepanjang masa (opsional). */
  totalClaims?: number;
}

export const DEFAULT_DAILY_REWARD_STATE: DailyRewardState = {
  claimedCount: 0,
  lastClaimDate: null,
  lastClaimedAt: null,
  totalClaims: 0,
};

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Format tanggal kalender lokal (YYYY-MM-DD) menurut zona waktu perangkat pemain. */
export function getLocalDateKey(input: Date | number = Date.now()): string {
  const date = typeof input === 'number' ? new Date(input) : input;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidLocalDateKey(value: unknown): value is string {
  return typeof value === 'string' && DATE_KEY_PATTERN.test(value);
}

/** Konversi nominal dasar BND ke mata uang KTP pemain memakai kurs yang sama dengan Warung. */
export function getDailyRewardLocalAmount(day: number, currencyCode: string): number {
  const idx = Math.max(0, Math.min(DAILY_REWARD_CYCLE_LENGTH - 1, Math.floor(day) - 1));
  const def = DAILY_REWARD_DAYS[idx];
  const factor = getCurrencyFactor(currencyCode || 'USD');
  return Math.max(1, roundCurrencyNominal(def.baseBnd * factor));
}

export function sanitizeDailyRewardState(raw: unknown): DailyRewardState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_DAILY_REWARD_STATE };
  }
  const source = raw as Record<string, unknown>;
  const claimedCount =
    typeof source.claimedCount === 'number' && Number.isFinite(source.claimedCount)
      ? Math.max(0, Math.min(DAILY_REWARD_CYCLE_LENGTH, Math.floor(source.claimedCount)))
      : 0;
  const lastClaimDate = isValidLocalDateKey(source.lastClaimDate) ? source.lastClaimDate : null;
  const lastClaimedAt =
    typeof source.lastClaimedAt === 'number' && Number.isFinite(source.lastClaimedAt) && source.lastClaimedAt >= 0
      ? Math.floor(source.lastClaimedAt)
      : null;
  const totalClaims =
    typeof source.totalClaims === 'number' && Number.isFinite(source.totalClaims) && source.totalClaims >= 0
      ? Math.min(1_000_000, Math.floor(source.totalClaims))
      : claimedCount;

  return {
    claimedCount,
    lastClaimDate,
    lastClaimedAt,
    totalClaims,
  };
}

export function getNextLocalMidnightMs(nowMs: number = Date.now()): number {
  const d = new Date(nowMs);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0).getTime();
}

export function formatTimeUntilNextDay(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalMinutes = Math.ceil(safeMs / 60_000);
  if (totalMinutes <= 1) return 'kurang dari 1 menit';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${minutes} menit`;
  if (minutes === 0) return `${hours} jam`;
  return `${hours} jam ${minutes} menit`;
}

export interface DailyRewardComputedStatus {
  todayKey: string;
  alreadyClaimedToday: boolean;
  canClaimToday: boolean;
  /** Hari-hari (1..7) yang tampil dengan tanda ceklis saat ini. */
  completedDaysCount: number;
  /** Hari yang sedang aktif diambil hari ini (atau hari berikutnya jika sudah klaim hari ini). */
  nextClaimDay: number;
  /** True jika hari ini baru saja menyelesaikan Hari ke-7 dan besok akan mulai siklus baru dari Hari 1. */
  cycleCompletedToday: boolean;
  nextAvailableMs: number;
  remainingUntilNextMs: number;
}

export function getDailyRewardStatus(
  state: DailyRewardState | null | undefined,
  nowMs: number = Date.now(),
): DailyRewardComputedStatus {
  const clean = sanitizeDailyRewardState(state);
  const todayKey = getLocalDateKey(nowMs);
  const alreadyClaimedToday = Boolean(clean.lastClaimDate && clean.lastClaimDate === todayKey);
  const isCycleResetPending = clean.claimedCount >= DAILY_REWARD_CYCLE_LENGTH && !alreadyClaimedToday;
  const completedDaysCount = isCycleResetPending ? 0 : clean.claimedCount;
  const cycleCompletedToday = clean.claimedCount >= DAILY_REWARD_CYCLE_LENGTH && alreadyClaimedToday;

  const nextClaimDay = alreadyClaimedToday
    ? clean.claimedCount >= DAILY_REWARD_CYCLE_LENGTH
      ? 1
      : clean.claimedCount + 1
    : isCycleResetPending
      ? 1
      : Math.min(DAILY_REWARD_CYCLE_LENGTH, clean.claimedCount + 1);

  const nextAvailableMs = getNextLocalMidnightMs(nowMs);
  return {
    todayKey,
    alreadyClaimedToday,
    canClaimToday: !alreadyClaimedToday,
    completedDaysCount,
    nextClaimDay,
    cycleCompletedToday,
    nextAvailableMs,
    remainingUntilNextMs: Math.max(0, nextAvailableMs - nowMs),
  };
}

export function canClaimDailyReward(
  state: DailyRewardState | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  return getDailyRewardStatus(state, nowMs).canClaimToday;
}

export function computeNextDailyRewardState(
  current: DailyRewardState | null | undefined,
  todayKey: string,
  nowMs: number = Date.now(),
): { nextState: DailyRewardState; claimedDay: number } {
  const clean = sanitizeDailyRewardState(current);
  const isReset = clean.claimedCount >= DAILY_REWARD_CYCLE_LENGTH;
  const claimedDay = isReset ? 1 : Math.min(DAILY_REWARD_CYCLE_LENGTH, clean.claimedCount + 1);
  const nextState: DailyRewardState = {
    claimedCount: claimedDay,
    lastClaimDate: todayKey,
    lastClaimedAt: Math.floor(Math.max(0, nowMs)),
    totalClaims: Math.min(1_000_000, (clean.totalClaims ?? clean.claimedCount) + 1),
  };
  return { nextState, claimedDay };
}
