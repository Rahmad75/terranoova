export type StatusActionId = 'rest' | 'walk' | 'chat';

export type StatusCooldowns = Partial<Record<StatusActionId, number>>;

export interface PlayerStatus {
  energy: number;
  health: number;
  social: number;
  lastAt: number;
  cooldowns: StatusCooldowns;
}

export type MoodLabel = 'Murung' | 'Biasa' | 'Senang' | 'Semangat';

export interface MoodInfo {
  value: number;
  label: MoodLabel;
  emoji: string;
  hasWageBonus: boolean;
}

export interface StatusActionDefinition {
  id: StatusActionId;
  label: string;
  shortLabel: string;
  energyGain: number;
  healthGain: number;
  socialGain: number;
  cooldownMs: number;
  cooldownLabel: string;
  requiresHouse?: boolean;
  rewardSummary: string;
}

export const INITIAL_ENERGY = 80;
export const INITIAL_HEALTH = 90;
export const INITIAL_SOCIAL = 70;

export const MAX_STATUS_DECAY_HOURS = 24;
export const ENERGY_DECAY_PER_HOUR = 4;
export const SOCIAL_DECAY_PER_HOUR = 2;
export const HEALTH_DECAY_PER_HOUR = 1;
export const HEALTH_EXTRA_DECAY_AT_ZERO_ENERGY_PER_HOUR = 2;

export const MOOD_BONUS_THRESHOLD = 75;
export const MOOD_BONUS_PCT = 10;
export const LOW_ENERGY_THRESHOLD = 20;

export const STATUS_ACTIONS: Record<StatusActionId, StatusActionDefinition> = {
  rest: {
    id: 'rest',
    label: 'Istirahat di Rumah',
    shortLabel: 'Istirahat',
    energyGain: 15,
    healthGain: 10,
    socialGain: 0,
    cooldownMs: 60 * 60 * 1000,
    cooldownLabel: '1 jam',
    requiresHouse: true,
    rewardSummary: 'Energi +15, Kesehatan +10',
  },
  walk: {
    id: 'walk',
    label: 'Jalan Santai',
    shortLabel: 'Jalan Santai',
    energyGain: 0,
    healthGain: 5,
    socialGain: 3,
    cooldownMs: 30 * 60 * 1000,
    cooldownLabel: '30 menit',
    rewardSummary: 'Kesehatan +5, Sosial +3',
  },
  chat: {
    id: 'chat',
    label: 'Ngobrol Warga',
    shortLabel: 'Ngobrol',
    energyGain: 0,
    healthGain: 0,
    socialGain: 10,
    cooldownMs: 15 * 60 * 1000,
    cooldownLabel: '15 menit',
    rewardSummary: 'Sosial +10',
  },
};

export const STATUS_ACTION_LIST: StatusActionDefinition[] = [
  STATUS_ACTIONS.rest,
  STATUS_ACTIONS.walk,
  STATUS_ACTIONS.chat,
];

export const DEFAULT_PLAYER_STATUS: PlayerStatus = {
  energy: INITIAL_ENERGY,
  health: INITIAL_HEALTH,
  social: INITIAL_SOCIAL,
  lastAt: 0,
  cooldowns: {},
};

export function clampStatusValue(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.max(0, Math.min(100, value));
  return Math.round(clamped * 100) / 100;
}

export function createInitialPlayerStatus(nowMs: number = Date.now()): PlayerStatus {
  return {
    energy: INITIAL_ENERGY,
    health: INITIAL_HEALTH,
    social: INITIAL_SOCIAL,
    lastAt: Math.max(0, Math.floor(nowMs)),
    cooldowns: {},
  };
}

export function sanitizeStatusCooldowns(raw: unknown): StatusCooldowns {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const source = raw as Record<string, unknown>;
  const cleaned: StatusCooldowns = {};
  const keys: StatusActionId[] = ['rest', 'walk', 'chat'];
  for (const key of keys) {
    const val = source[key];
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      cleaned[key] = Math.floor(val);
    }
  }
  return cleaned;
}

export function sanitizePlayerStatus(
  raw: unknown,
  fallbackNowMs: number = Date.now(),
): { status: PlayerStatus; isMissing: boolean } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      status: createInitialPlayerStatus(fallbackNowMs),
      isMissing: true,
    };
  }
  const source = raw as Record<string, unknown>;
  const energy =
    typeof source.energy === 'number' && Number.isFinite(source.energy)
      ? clampStatusValue(source.energy)
      : INITIAL_ENERGY;
  const health =
    typeof source.health === 'number' && Number.isFinite(source.health)
      ? clampStatusValue(source.health)
      : INITIAL_HEALTH;
  const social =
    typeof source.social === 'number' && Number.isFinite(source.social)
      ? clampStatusValue(source.social)
      : INITIAL_SOCIAL;
  const lastAt =
    typeof source.lastAt === 'number' && Number.isFinite(source.lastAt) && source.lastAt > 0
      ? Math.floor(source.lastAt)
      : Math.floor(fallbackNowMs);

  return {
    status: {
      energy,
      health,
      social,
      lastAt,
      cooldowns: sanitizeStatusCooldowns(source.cooldowns),
    },
    isMissing:
      typeof source.energy !== 'number' ||
      typeof source.health !== 'number' ||
      typeof source.social !== 'number' ||
      typeof source.lastAt !== 'number' ||
      source.lastAt <= 0,
  };
}

/**
 * Menghitung penurunan status berbasis waktu nyata sejak lastAt.
 * Penurunan maksimal yang dihitung per pemanggilan adalah 24 jam.
 * Kesehatan turun 1/jam, ditambah 2/jam selama Energi berada di angka 0.
 */
export function applyStatusDecay(
  status: PlayerStatus,
  nowMs: number = Date.now(),
): { status: PlayerStatus; changed: boolean } {
  const safeNow = Math.max(0, Math.floor(nowMs));
  const lastAt = status.lastAt > 0 ? status.lastAt : safeNow;
  const elapsedMs = safeNow - lastAt;

  if (elapsedMs <= 0) {
    return {
      status: {
        ...status,
        lastAt,
      },
      changed: false,
    };
  }

  const elapsedHours = Math.min(MAX_STATUS_DECAY_HOURS, elapsedMs / 3_600_000);
  const startEnergy = clampStatusValue(status.energy);
  const startHealth = clampStatusValue(status.health);
  const startSocial = clampStatusValue(status.social);

  const hoursToZeroEnergy = startEnergy / ENERGY_DECAY_PER_HOUR;
  let nextEnergy: number;
  let nextHealth: number;

  if (elapsedHours <= hoursToZeroEnergy) {
    nextEnergy = clampStatusValue(startEnergy - elapsedHours * ENERGY_DECAY_PER_HOUR);
    nextHealth = clampStatusValue(startHealth - elapsedHours * HEALTH_DECAY_PER_HOUR);
  } else {
    nextEnergy = 0;
    const hoursAtZeroEnergy = elapsedHours - hoursToZeroEnergy;
    const healthDrop =
      hoursToZeroEnergy * HEALTH_DECAY_PER_HOUR +
      hoursAtZeroEnergy * (HEALTH_DECAY_PER_HOUR + HEALTH_EXTRA_DECAY_AT_ZERO_ENERGY_PER_HOUR);
    nextHealth = clampStatusValue(startHealth - healthDrop);
  }

  const nextSocial = clampStatusValue(startSocial - elapsedHours * SOCIAL_DECAY_PER_HOUR);

  const nextStatus: PlayerStatus = {
    energy: nextEnergy,
    health: nextHealth,
    social: nextSocial,
    lastAt: safeNow,
    cooldowns: sanitizeStatusCooldowns(status.cooldowns),
  };

  const changed =
    nextEnergy !== status.energy ||
    nextHealth !== status.health ||
    nextSocial !== status.social ||
    safeNow !== status.lastAt;

  return { status: nextStatus, changed };
}

export function getMoodInfo(status: Pick<PlayerStatus, 'energy' | 'health' | 'social'>): MoodInfo {
  const avg = Math.round((status.energy + status.health + status.social) / 3);
  const value = Math.max(0, Math.min(100, avg));

  if (value >= 75) {
    return { value, label: 'Semangat', emoji: '🤩', hasWageBonus: true };
  }
  if (value >= 50) {
    return { value, label: 'Senang', emoji: '😊', hasWageBonus: false };
  }
  if (value >= 25) {
    return { value, label: 'Biasa', emoji: '😐', hasWageBonus: false };
  }
  return { value, label: 'Murung', emoji: '😞', hasWageBonus: false };
}

export function getStatusBarColorClass(value: number): string {
  const rounded = Math.round(value);
  if (rounded > 50) return 'bg-emerald-500';
  if (rounded >= 25) return 'bg-amber-400';
  return 'bg-rose-500';
}

export function getStatusTextColorClass(value: number): string {
  const rounded = Math.round(value);
  if (rounded > 50) return 'text-emerald-700';
  if (rounded >= 25) return 'text-amber-700';
  return 'text-rose-700';
}

export function getActionCooldownRemainingMs(
  status: PlayerStatus,
  actionId: StatusActionId,
  nowMs: number = Date.now(),
): number {
  const readyAt = status.cooldowns?.[actionId] ?? 0;
  if (!Number.isFinite(readyAt) || readyAt <= nowMs) return 0;
  return readyAt - nowMs;
}

export function formatStatusCooldown(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '00:00';
  const totalSeconds = Math.ceil(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function applyStatusActionReward(
  status: PlayerStatus,
  actionId: StatusActionId,
  nowMs: number = Date.now(),
): PlayerStatus {
  const def = STATUS_ACTIONS[actionId];
  const decayed = applyStatusDecay(status, nowMs).status;
  return {
    energy: clampStatusValue(decayed.energy + def.energyGain),
    health: clampStatusValue(decayed.health + def.healthGain),
    social: clampStatusValue(decayed.social + def.socialGain),
    lastAt: Math.max(0, Math.floor(nowMs)),
    cooldowns: {
      ...decayed.cooldowns,
      [actionId]: Math.floor(nowMs) + def.cooldownMs,
    },
  };
}
