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

function isRecordNonEmpty(obj: unknown): obj is Record<string, string> {
  return Boolean(obj && typeof obj === 'object' && Object.keys(obj as Record<string, unknown>).length > 0);
}

export function savePassportProgress(progress: PassportProgress): void {
  if (typeof window === 'undefined') return;
  try {
    const existingRaw = window.localStorage.getItem(PASSPORT_STORAGE_KEY);
    let next: PassportProgress = {
      gold: Math.max(0, Math.floor(Number.isFinite(progress.gold) ? progress.gold : 0)),
      diamond: Math.max(0, Math.floor(Number.isFinite(progress.diamond) ? progress.diamond : 0)),
      xp: Math.max(0, Math.floor(Number.isFinite(progress.xp) ? progress.xp : 0)),
      level: calculateLevel(Number.isFinite(progress.xp) ? progress.xp : 0),
      visited: progress.visited && typeof progress.visited === 'object' ? { ...progress.visited } : {},
    };

    if (existingRaw) {
      const existing = loadPassportProgress();
      const blocked: string[] = [];

      if (existing.gold > 0 && (next.gold === 0 || !Number.isFinite(progress.gold))) {
        next.gold = existing.gold;
        blocked.push('gold');
      }
      if (existing.xp > 0 && (next.xp === 0 || !Number.isFinite(progress.xp))) {
        next.xp = existing.xp;
        blocked.push('xp');
      }
      if (existing.level > 0 && (next.level <= 0 || !Number.isFinite(progress.level))) {
        next.level = existing.level;
        blocked.push('level');
      } else if (existing.level > 1 && next.level === 1 && existing.xp > 0 && next.xp === existing.xp) {
        next.level = existing.level;
        blocked.push('level');
      }
      if (existing.diamond > 0 && (progress.diamond === null || progress.diamond === undefined)) {
        next.diamond = existing.diamond;
        blocked.push('diamond');
      }

      if (isRecordNonEmpty(existing.visited)) {
        if (!isRecordNonEmpty(next.visited)) {
          next.visited = { ...existing.visited };
          blocked.push('visited/stamps');
        } else {
          // Union existing stamps with incoming stamps so no country stamp is lost
          next.visited = { ...existing.visited, ...next.visited };
        }
      }

      if (blocked.length > 0) {
        console.log(
          '[Terranoova Save Guard] (localStorage:passport) Field kosong dicegah menimpa data lama:',
          blocked,
        );
      }
    }

    next.level = Math.max(next.level, calculateLevel(next.xp));
    window.localStorage.setItem(PASSPORT_STORAGE_KEY, JSON.stringify(next));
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
