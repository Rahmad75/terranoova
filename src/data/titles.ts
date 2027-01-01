import type { EducationLevel } from './education';
import {
  getCareerLevelFromShifts,
  getCurrencyFactor,
  getNextLevelThreshold,
  JOB_BY_ID,
  MAX_CAREER_LEVEL,
  roundCurrencyNominal,
  type JobDefinition,
  type JobId,
  type JobSkillsMap,
} from './jobs';
import type { PlayerHouse } from '../utils/playerStorage';

export type TitleVisibilityKey =
  | 'jabatan'
  | 'pekerjaan'
  | 'pendidikan'
  | 'kekayaan'
  | 'premium'
  | 'landmark';

export type TitleVisibility = Record<TitleVisibilityKey, boolean>;

export const DEFAULT_TITLE_VISIBILITY: TitleVisibility = {
  jabatan: true,
  pekerjaan: true,
  pendidikan: true,
  kekayaan: true,
  premium: false,
  landmark: false,
};

export const TITLE_VISIBILITY_CHIPS: ReadonlyArray<{
  key: TitleVisibilityKey;
  label: string;
}> = [
  { key: 'jabatan', label: 'Jabatan' },
  { key: 'pekerjaan', label: 'Pekerjaan' },
  { key: 'pendidikan', label: 'Pendidikan' },
  { key: 'kekayaan', label: 'Kekayaan' },
  { key: 'premium', label: 'Premium' },
  { key: 'landmark', label: 'Gelar Landmark' },
];

export const OFFICE_TITLE_STEPS: ReadonlyArray<{ step: number; name: string }> = [
  { step: 1, name: 'Warga' },
  { step: 2, name: 'Tokoh Lingkungan' },
  { step: 3, name: 'Ketua Wilayah' },
  { step: 4, name: 'Anggota Dewan' },
  { step: 5, name: 'Menteri' },
  { step: 6, name: 'Wakil Pemimpin' },
  { step: 7, name: 'Pemimpin Negara' },
];

export const CAREER_TITLE_NAMES: ReadonlyArray<{ level: number; name: string }> = [
  { level: 1, name: 'Pemula' },
  { level: 2, name: 'Terlatih' },
  { level: 3, name: 'Terampil' },
  { level: 4, name: 'Ahli' },
  { level: 5, name: 'Mahir' },
  { level: 6, name: 'Senior' },
  { level: 7, name: 'Pakar' },
  { level: 8, name: 'Master' },
  { level: 9, name: 'Grandmaster' },
  { level: 10, name: 'Legenda' },
];

export const EDUCATION_TITLE_STEPS: ReadonlyArray<{ step: number; name: string }> = [
  { step: 1, name: 'Belum Sekolah' },
  { step: 2, name: 'SD' },
  { step: 3, name: 'SMP' },
  { step: 4, name: 'SMA' },
  { step: 5, name: 'Diploma' },
  { step: 6, name: 'S1' },
  { step: 7, name: 'S2' },
  { step: 8, name: 'S3' },
];

export const WEALTH_TITLE_STEPS: ReadonlyArray<{
  step: number;
  name: string;
  minValue: number;
}> = [
  { step: 1, name: 'Merintis', minValue: 0 },
  { step: 2, name: 'Bertahan', minValue: 100 },
  { step: 3, name: 'Stabil', minValue: 1000 },
  { step: 4, name: 'Berkecukupan', minValue: 5000 },
  { step: 5, name: 'Makmur', minValue: 15000 },
  { step: 6, name: 'Sejahtera', minValue: 40000 },
  { step: 7, name: 'Kaya', minValue: 100000 },
  { step: 8, name: 'Jutawan', minValue: 250000 },
  { step: 9, name: 'Konglomerat', minValue: 750000 },
  { step: 10, name: 'Sultan Terranoova', minValue: 2000000 },
];

export function sanitizeTitleVisibility(raw: unknown): TitleVisibility {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_TITLE_VISIBILITY };
  }
  const obj = raw as Record<string, unknown>;
  return {
    jabatan: typeof obj.jabatan === 'boolean' ? obj.jabatan : DEFAULT_TITLE_VISIBILITY.jabatan,
    pekerjaan:
      typeof obj.pekerjaan === 'boolean' ? obj.pekerjaan : DEFAULT_TITLE_VISIBILITY.pekerjaan,
    pendidikan:
      typeof obj.pendidikan === 'boolean' ? obj.pendidikan : DEFAULT_TITLE_VISIBILITY.pendidikan,
    kekayaan: typeof obj.kekayaan === 'boolean' ? obj.kekayaan : DEFAULT_TITLE_VISIBILITY.kekayaan,
    premium: typeof obj.premium === 'boolean' ? obj.premium : DEFAULT_TITLE_VISIBILITY.premium,
    landmark: typeof obj.landmark === 'boolean' ? obj.landmark : DEFAULT_TITLE_VISIBILITY.landmark,
  };
}

export function getCareerTitleName(level: number): string {
  const safe = Math.max(1, Math.min(MAX_CAREER_LEVEL, Math.floor(level || 1)));
  return CAREER_TITLE_NAMES[safe - 1]?.name ?? 'Pemula';
}

export interface OfficeTitleInfo {
  step: number;
  totalSteps: number;
  name: string;
}

export function getOfficeTitleInfo(): OfficeTitleInfo {
  return {
    step: 1,
    totalSteps: OFFICE_TITLE_STEPS.length,
    name: OFFICE_TITLE_STEPS[0].name,
  };
}

export interface JobTitleInfo {
  hasJob: boolean;
  job: JobDefinition | null;
  careerLevel: number;
  totalShift: number;
  rankName: string | null;
  titleLabel: string | null;
  nextLevelAt: number | null;
  shiftsToNextLevel: number | null;
  nextRankName: string | null;
  isMaxLevel: boolean;
}

export function getHighestJobTitleInfo(jobSkills: JobSkillsMap | null | undefined): JobTitleInfo {
  if (!jobSkills || typeof jobSkills !== 'object') {
    return {
      hasJob: false,
      job: null,
      careerLevel: 0,
      totalShift: 0,
      rankName: null,
      titleLabel: null,
      nextLevelAt: null,
      shiftsToNextLevel: null,
      nextRankName: null,
      isMaxLevel: false,
    };
  }

  let bestJob: JobDefinition | null = null;
  let bestLevel = 0;
  let bestTotalShift = 0;

  for (const [rawId, entry] of Object.entries(jobSkills)) {
    if (!entry || typeof entry.totalShift !== 'number' || !Number.isFinite(entry.totalShift)) {
      continue;
    }
    const totalShift = Math.max(0, Math.floor(entry.totalShift));
    if (totalShift <= 0) continue;

    const job = JOB_BY_ID[rawId as JobId];
    if (!job) continue;

    const level = getCareerLevelFromShifts(totalShift);
    if (
      !bestJob ||
      level > bestLevel ||
      (level === bestLevel && totalShift > bestTotalShift)
    ) {
      bestJob = job;
      bestLevel = level;
      bestTotalShift = totalShift;
    }
  }

  if (!bestJob) {
    return {
      hasJob: false,
      job: null,
      careerLevel: 0,
      totalShift: 0,
      rankName: null,
      titleLabel: null,
      nextLevelAt: null,
      shiftsToNextLevel: null,
      nextRankName: null,
      isMaxLevel: false,
    };
  }

  const rankName = getCareerTitleName(bestLevel);
  const nextLevelAt = getNextLevelThreshold(bestLevel);
  const isMaxLevel = bestLevel >= MAX_CAREER_LEVEL || nextLevelAt === null;
  const shiftsToNextLevel = isMaxLevel ? null : Math.max(1, nextLevelAt - bestTotalShift);
  const nextRankName = isMaxLevel ? null : getCareerTitleName(bestLevel + 1);

  return {
    hasJob: true,
    job: bestJob,
    careerLevel: bestLevel,
    totalShift: bestTotalShift,
    rankName,
    titleLabel: `${rankName} ${bestJob.name}`,
    nextLevelAt,
    shiftsToNextLevel,
    nextRankName,
    isMaxLevel,
  };
}

export interface EducationTitleInfo {
  step: number;
  totalSteps: number;
  name: string;
}

export function getEducationTitleInfo(level: EducationLevel | null | undefined): EducationTitleInfo {
  const safeName = level ?? 'SD';
  const match = EDUCATION_TITLE_STEPS.find((s) => s.name === safeName) ?? EDUCATION_TITLE_STEPS[1];
  return {
    step: match.step,
    totalSteps: EDUCATION_TITLE_STEPS.length,
    name: match.name,
  };
}

export interface WealthTitleInfo {
  totalValue: number;
  walletBndValue: number;
  houseValue: number;
  goldValue: number;
  step: number;
  totalSteps: number;
  name: string;
  nextStep: { step: number; name: string; minValue: number } | null;
}

export function getWealthTitleInfo(params: {
  walletAmount: number;
  walletCurrency: string;
  house: PlayerHouse | null;
  gold: number;
}): WealthTitleInfo {
  const safeWallet = Number.isFinite(params.walletAmount) ? Math.max(0, params.walletAmount) : 0;
  const factor = getCurrencyFactor(params.walletCurrency || 'USD');
  const walletBndRaw = safeWallet / factor;

  let houseValueRaw = 0;
  if (params.house) {
    const safeLevel = Number.isFinite(params.house.level)
      ? Math.max(1, Math.floor(params.house.level))
      : 1;
    const safeArea = Number.isFinite(params.house.baseAreaM2)
      ? Math.max(0, params.house.baseAreaM2)
      : 0;
    houseValueRaw = safeLevel * 500 + safeArea * 1;
  }

  const safeGold = Number.isFinite(params.gold) ? Math.max(0, Math.floor(params.gold)) : 0;
  const goldValueRaw = safeGold * 10;

  const totalValue = Math.max(0, Math.floor(walletBndRaw + houseValueRaw + goldValueRaw));

  let current = WEALTH_TITLE_STEPS[0];
  let nextStep: { step: number; name: string; minValue: number } | null = null;

  for (let i = 0; i < WEALTH_TITLE_STEPS.length; i++) {
    if (totalValue >= WEALTH_TITLE_STEPS[i].minValue) {
      current = WEALTH_TITLE_STEPS[i];
      nextStep = WEALTH_TITLE_STEPS[i + 1] ?? null;
    } else {
      break;
    }
  }

  return {
    totalValue,
    walletBndValue: Math.floor(walletBndRaw),
    houseValue: Math.floor(houseValueRaw),
    goldValue: Math.floor(goldValueRaw),
    step: current.step,
    totalSteps: WEALTH_TITLE_STEPS.length,
    name: current.name,
    nextStep,
  };
}

export function formatNumberId(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return safe.toLocaleString('id-ID');
}

export function getWealthTotalInCurrency(
  wealthInfo: Pick<WealthTitleInfo, 'totalValue'>,
  currencyCode: string,
): number {
  const safeTotal = Number.isFinite(wealthInfo.totalValue)
    ? Math.max(0, wealthInfo.totalValue)
    : 0;
  const factor = getCurrencyFactor(currencyCode || 'USD');
  return roundCurrencyNominal(safeTotal * factor);
}

export function buildVisibleTitlesSummary(params: {
  visibility: TitleVisibility;
  officeLabel: string;
  jobTitleLabel: string | null;
  educationLabel: string;
  wealthLabel: string;
}): string | null {
  const parts: string[] = [];
  if (params.visibility.jabatan && params.officeLabel) {
    parts.push(params.officeLabel);
  }
  if (params.visibility.pekerjaan && params.jobTitleLabel) {
    parts.push(params.jobTitleLabel);
  }
  if (params.visibility.pendidikan && params.educationLabel) {
    parts.push(params.educationLabel);
  }
  if (params.visibility.kekayaan && params.wealthLabel) {
    parts.push(params.wealthLabel);
  }
  // Premium dan Gelar Landmark belum dimiliki pemain saat ini
  return parts.length > 0 ? parts.join(' · ') : null;
}

export type PublicOwnerVisibleTitles = Partial<Record<TitleVisibilityKey, string>>;

const VALID_VISIBLE_TITLE_KEYS: ReadonlyArray<TitleVisibilityKey> = [
  'jabatan',
  'pekerjaan',
  'pendidikan',
  'kekayaan',
  'premium',
  'landmark',
];

export function sanitizePublicOwnerVisibleTitles(raw: unknown): PublicOwnerVisibleTitles {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const source = raw as Record<string, unknown>;
  const clean: PublicOwnerVisibleTitles = {};
  for (const key of VALID_VISIBLE_TITLE_KEYS) {
    const val = source[key];
    if (typeof val === 'string') {
      const trimmed = val.trim().slice(0, 80);
      if (trimmed.length > 0) {
        clean[key] = trimmed;
      }
    }
  }
  return clean;
}

export function buildVisibleTitlesMap(params: {
  visibility: TitleVisibility;
  officeLabel: string;
  jobTitleLabel: string | null;
  educationLabel: string;
  wealthLabel: string;
  premiumLabel?: string | null;
  landmarkLabel?: string | null;
}): PublicOwnerVisibleTitles {
  const result: PublicOwnerVisibleTitles = {};
  if (params.visibility.jabatan && params.officeLabel.trim()) {
    result.jabatan = params.officeLabel.trim().slice(0, 80);
  }
  if (params.visibility.pekerjaan && params.jobTitleLabel && params.jobTitleLabel.trim()) {
    result.pekerjaan = params.jobTitleLabel.trim().slice(0, 80);
  }
  if (params.visibility.pendidikan && params.educationLabel.trim()) {
    result.pendidikan = params.educationLabel.trim().slice(0, 80);
  }
  if (params.visibility.kekayaan && params.wealthLabel.trim()) {
    // Hanya nama gelar kekayaan — nominal total dikirim terpisah saat toggle aktif, tanpa rincian Dompet/Rumah/Gold.
    result.kekayaan = params.wealthLabel.trim().slice(0, 80);
  }
  if (params.visibility.premium && params.premiumLabel && params.premiumLabel.trim()) {
    result.premium = params.premiumLabel.trim().slice(0, 80);
  }
  if (params.visibility.landmark && params.landmarkLabel && params.landmarkLabel.trim()) {
    result.landmark = params.landmarkLabel.trim().slice(0, 80);
  }
  return result;
}

