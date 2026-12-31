export const PASSPORT_STORAGE_KEY = 'terranoova_passport_v1';
export const STAMP_GOLD_REWARD = 10;
export const STAMP_XP_REWARD = 20;
export const XP_PER_LEVEL = 100;

export interface PassportProgress {
  gold: number;
  diamond: number;
  xp: number;
  level: number;
  /** Map of ISO-2 uppercase country code -> ISO date string when stamped */
  visited: Record<string, string>;
}

const DEFAULT_PROGRESS: PassportProgress = {
  gold: 0,
  diamond: 0,
  xp: 0,
  level: 1,
  visited: {},
};

export function calculateLevel(xp: number): number {
  return Math.max(1, Math.floor(Math.max(0, xp) / XP_PER_LEVEL) + 1);
}

export function loadPassportProgress(): PassportProgress {
  if (typeof window === 'undefined') return DEFAULT_PROGRESS;
  try {
    const raw = window.localStorage.getItem(PASSPORT_STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<PassportProgress>;
    const xp = typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) ? Math.max(0, Math.floor(parsed.xp)) : 0;
    const gold = typeof parsed.gold === 'number' && Number.isFinite(parsed.gold) ? Math.max(0, Math.floor(parsed.gold)) : 0;
    const diamond = typeof parsed.diamond === 'number' && Number.isFinite(parsed.diamond) ? Math.max(0, Math.floor(parsed.diamond)) : 0;
    const visited: Record<string, string> = {};
    if (parsed.visited && typeof parsed.visited === 'object') {
      for (const [k, v] of Object.entries(parsed.visited)) {
        if (typeof v === 'string' && v.length > 0) {
          visited[k.toUpperCase()] = v;
        }
      }
    }
    return {
      gold,
      diamond,
      xp,
      level: calculateLevel(xp),
      visited,
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function savePassportProgress(progress: PassportProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PASSPORT_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function stampCountryInProgress(
  current: PassportProgress,
  countryCode: string,
): { next: PassportProgress; rewarded: boolean; leveledUp: boolean } {
  const key = countryCode.toUpperCase();
  if (current.visited[key]) {
    return { next: current, rewarded: false, leveledUp: false };
  }
  const nowIso = new Date().toISOString();
  const nextGold = current.gold + STAMP_GOLD_REWARD;
  const nextXp = current.xp + STAMP_XP_REWARD;
  const nextLevel = calculateLevel(nextXp);
  const next: PassportProgress = {
    ...current,
    gold: nextGold,
    xp: nextXp,
    level: nextLevel,
    visited: {
      ...current.visited,
      [key]: nowIso,
    },
  };
  savePassportProgress(next);
  return {
    next,
    rewarded: true,
    leveledUp: nextLevel > current.level,
  };
}

export function spendGoldInProgress(
  current: PassportProgress,
  amount: number,
): PassportProgress | null {
  if (amount <= 0 || current.gold < amount) return null;
  const next: PassportProgress = {
    ...current,
    gold: current.gold - amount,
  };
  savePassportProgress(next);
  return next;
}

export function spendDiamondInProgress(
  current: PassportProgress,
  amount: number,
): PassportProgress | null {
  if (amount <= 0 || current.diamond < amount) return null;
  const next: PassportProgress = {
    ...current,
    diamond: current.diamond - amount,
  };
  savePassportProgress(next);
  return next;
}

export function formatStampDate(isoString: string): string {
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return date.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return isoString;
  }
}
