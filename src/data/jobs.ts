import {
  getEducationBonusPct,
  hasEducationAtLeast,
  type EducationLevel,
} from './education';
import {
  LOW_ENERGY_THRESHOLD,
  MOOD_BONUS_PCT,
  MOOD_BONUS_THRESHOLD,
} from './status';
import { getHouseTier, type PlayerHouse } from '../utils/playerStorage';
import { getCountryWageIndex } from './countryEconomy';

export type JobId =
  | 'nelayan'
  | 'petani'
  | 'penata_rambut'
  | 'tukang_cat'
  | 'kurir'
  | 'penjaga_toko'
  | 'tukang_kebun'
  | 'pembersih'
  | 'buruh_bangunan'
  | 'penjual_kaki_lima'
  | 'pengasuh_anak'
  | 'penjaga_parkir'
  | 'sopir_bus'
  | 'juru_masak'
  | 'montir'
  | 'satpam'
  | 'tukang_roti'
  | 'penjahit'
  | 'penjual_bunga'
  | 'tukang_daging'
  | 'peternak_lebah'
  | 'penambang'
  | 'sopir_truk'
  | 'pelaut';

export interface JobDefinition {
  id: JobId;
  name: string;
  emoji: string;
  /** Upah dasar per shift 1 menit dalam patokan Brunei (BND) */
  basePayBnd: number;
  description: string;
  requiredEducation: EducationLevel;
}

export interface JobSkillEntry {
  totalShift: number;
  level: number;
}

export type JobSkillsMap = Record<string, JobSkillEntry>;

export interface ActiveShift {
  shiftId: string;
  jobId: JobId;
  startedAt: number;
  endsAt: number;
  expectedPay: number;
}

export interface CalculatedJobOffer {
  job: JobDefinition;
  currencyCode: string;
  durationMin: number;
  basePay: number;
  skillPct: number;
  educationPct: number;
  countryBonusPct: number;
  houseBonusPct: number;
  totalBonusPct: number;
  moodBonusPct: number;
  lowEnergyPenaltyApplied: boolean;
  finalPay: number;
  fullShiftPay: number;
  dailyMultiplier: number;
  dailyPct: number;
  wageIndex: number;
  payPerMinute: number;
  careerLevel: number;
  totalShift: number;
  nextLevelAt: number | null;
  isFeaturedCountryJob: boolean;
  isLocked: boolean;
}

export const EDUCATION_LABEL = 'SD';
export const EDUCATION_BONUS_PCT = 3;
export const COUNTRY_BONUS_PCT = 10;
export const HOUSE_BONUS_CAP_PCT = 10;
export const SKILL_BONUS_PER_LEVEL_PCT = 5;
export const MAX_CAREER_LEVEL = 10;
export const SHIFT_XP_REWARD = 5;

/** Ambang total shift untuk naik ke Lv.1..Lv.10 */
export const CAREER_LEVEL_THRESHOLDS = [0, 5, 15, 30, 50, 80, 120, 180, 260, 360] as const;

export const STARTER_JOBS: JobDefinition[] = [
  {
    id: 'buruh_bangunan',
    name: 'Buruh Bangunan',
    emoji: '🧱',
    basePayBnd: 390,
    description: 'Bantu proyek konstruksi dan perbaikan bangunan kota.',
    requiredEducation: 'SD',
  },
  {
    id: 'nelayan',
    name: 'Nelayan',
    emoji: '🎣',
    basePayBnd: 366,
    description: 'Melaut pagi hari dan menjual hasil tangkapan segar.',
    requiredEducation: 'SD',
  },
  {
    id: 'tukang_cat',
    name: 'Tukang Cat',
    emoji: '🖌️',
    basePayBnd: 345,
    description: 'Mengecat ulang dinding rumah dan gedung sekitar.',
    requiredEducation: 'SD',
  },
  {
    id: 'penjual_kaki_lima',
    name: 'Penjual Kaki Lima',
    emoji: '🍜',
    basePayBnd: 330,
    description: 'Berjualan makanan hangat di sudut jalan yang ramai.',
    requiredEducation: 'SD',
  },
  {
    id: 'petani',
    name: 'Petani',
    emoji: '🌾',
    basePayBnd: 318,
    description: 'Merawat kebun pangan dan memanen hasil bumi.',
    requiredEducation: 'SD',
  },
  {
    id: 'kurir',
    name: 'Kurir',
    emoji: '📦',
    basePayBnd: 306,
    description: 'Mengantar paket warga cepat dan aman ke alamat tujuan.',
    requiredEducation: 'SD',
  },
  {
    id: 'penata_rambut',
    name: 'Penata Rambut',
    emoji: '💇',
    basePayBnd: 294,
    description: 'Melayani potong dan rapikan rambut di pangkas lokal.',
    requiredEducation: 'SD',
  },
  {
    id: 'pengasuh_anak',
    name: 'Pengasuh Anak',
    emoji: '🧸',
    basePayBnd: 285,
    description: 'Menjaga dan menemani anak-anak bermain di rumah.',
    requiredEducation: 'SD',
  },
  {
    id: 'tukang_kebun',
    name: 'Tukang Kebun',
    emoji: '🌿',
    basePayBnd: 276,
    description: 'Merapikan halaman, taman, dan tanaman hias warga.',
    requiredEducation: 'SD',
  },
  {
    id: 'penjaga_toko',
    name: 'Penjaga Toko',
    emoji: '🏪',
    basePayBnd: 264,
    description: 'Melayani pembeli dan merapikan rak toko kelontong.',
    requiredEducation: 'SD',
  },
  {
    id: 'pembersih',
    name: 'Pembersih',
    emoji: '🧹',
    basePayBnd: 252,
    description: 'Membersihkan ruangan, toko, dan fasilitas umum.',
    requiredEducation: 'SD',
  },
  {
    id: 'penjaga_parkir',
    name: 'Penjaga Parkir',
    emoji: '🅿️',
    basePayBnd: 240,
    description: 'Mengatur kendaraan keluar-masuk area parkir ramai.',
    requiredEducation: 'SD',
  },
];

/** 12 pekerjaan baru yang terbuka setelah lulus SMP (patokan Brunei 420–570 BND) */
export const SMP_JOBS: JobDefinition[] = [
  {
    id: 'penambang',
    name: 'Penambang',
    emoji: '⛏️',
    basePayBnd: 570,
    description: 'Menggali mineral dan bahan bangunan di area tambang.',
    requiredEducation: 'SMP',
  },
  {
    id: 'pelaut',
    name: 'Pelaut',
    emoji: '⚓',
    basePayBnd: 558,
    description: 'Berlayar di kapal niaga menjaga muatan antar pelabuhan.',
    requiredEducation: 'SMP',
  },
  {
    id: 'sopir_truk',
    name: 'Sopir Truk',
    emoji: '🚛',
    basePayBnd: 546,
    description: 'Mengangkut logistik besar antar kota dan kawasan industri.',
    requiredEducation: 'SMP',
  },
  {
    id: 'montir',
    name: 'Montir',
    emoji: '🔧',
    basePayBnd: 525,
    description: 'Servis mesin mobil dan motor di bengkel lokal.',
    requiredEducation: 'SMP',
  },
  {
    id: 'peternak_lebah',
    name: 'Peternak Lebah',
    emoji: '🍯',
    basePayBnd: 504,
    description: 'Merawat koloni lebah dan memanen madu murni.',
    requiredEducation: 'SMP',
  },
  {
    id: 'juru_masak',
    name: 'Juru Masak',
    emoji: '👨‍🍳',
    basePayBnd: 486,
    description: 'Memasak hidangan lezat di dapur kedai dan rumah makan.',
    requiredEducation: 'SMP',
  },
  {
    id: 'tukang_daging',
    name: 'Tukang Daging',
    emoji: '🥩',
    basePayBnd: 474,
    description: 'Menyiapkan dan memotong daging segar di pasar.',
    requiredEducation: 'SMP',
  },
  {
    id: 'tukang_roti',
    name: 'Tukang Roti',
    emoji: '🥖',
    basePayBnd: 462,
    description: 'Memanggang roti dan kue segar setiap pagi.',
    requiredEducation: 'SMP',
  },
  {
    id: 'sopir_bus',
    name: 'Sopir Bus',
    emoji: '🚌',
    basePayBnd: 444,
    description: 'Mengemudikan bus kota mengantar penumpang tepat waktu.',
    requiredEducation: 'SMP',
  },
  {
    id: 'penjahit',
    name: 'Penjahit',
    emoji: '🧵',
    basePayBnd: 435,
    description: 'Menjahit dan memperbaiki pakaian warga sesuai ukuran.',
    requiredEducation: 'SMP',
  },
  {
    id: 'satpam',
    name: 'Satpam',
    emoji: '🛡️',
    basePayBnd: 426,
    description: 'Menjaga keamanan gedung, toko, dan perumahan.',
    requiredEducation: 'SMP',
  },
  {
    id: 'penjual_bunga',
    name: 'Penjual Bunga',
    emoji: '💐',
    basePayBnd: 420,
    description: 'Merangkai dan menjual bunga segar di kios kota.',
    requiredEducation: 'SMP',
  },
];

export const ALL_JOBS: JobDefinition[] = [...STARTER_JOBS, ...SMP_JOBS];

export const JOB_BY_ID: Record<JobId, JobDefinition> = ALL_JOBS.reduce(
  (acc, job) => {
    acc[job.id] = job;
    return acc;
  },
  {} as Record<JobId, JobDefinition>,
);

/**
 * Faktor skala nominal terhadap patokan 1 BND.
 * Mata uang yang tidak ada di tabel otomatis menggunakan faktor 1.
 */
export const CURRENCY_FACTORS: Record<string, number> = {
  BND: 1,
  SGD: 1,
  USD: 0.75,
  EUR: 0.69,
  GBP: 0.59,
  CHF: 0.66,
  CAD: 1.03,
  AUD: 1.15,
  NZD: 1.25,
  MYR: 3.4,
  IDR: 12000,
  THB: 26,
  PHP: 43,
  VND: 18500,
  JPY: 115,
  KRW: 1000,
  CNY: 5.4,
  TWD: 24,
  HKD: 5.8,
  INR: 62,
  PKR: 208,
  BDT: 88,
  LKR: 225,
  NPR: 100,
  MMK: 1580,
  KHR: 3050,
  LAK: 16500,
  SAR: 2.8,
  AED: 2.75,
  QAR: 2.73,
  OMR: 0.29,
  BHD: 0.28,
  KWD: 0.23,
  JOD: 0.53,
  TRY: 25,
  EGP: 36,
  MAD: 7.4,
  ZAR: 13.5,
  NGN: 1150,
  KES: 97,
  GHS: 11,
  BRL: 4.1,
  MXN: 14,
  ARS: 750,
  CLP: 710,
  COP: 3100,
  PEN: 2.8,
  RUB: 68,
  PLN: 3.0,
  CZK: 17,
  HUF: 270,
  SEK: 7.9,
  NOK: 8.1,
  DKK: 5.1,
};

/**
 * Pekerjaan unggulan per negara (+10% gaji).
 * Negara di luar daftar tidak mendapat bonus negara (+0%).
 */
export const COUNTRY_FEATURED_JOBS: Record<string, JobId[]> = {
  BN: ['nelayan', 'buruh_bangunan', 'pelaut'],
  ID: ['petani', 'penjual_kaki_lima', 'juru_masak', 'pelaut'],
  MY: ['penjaga_toko', 'buruh_bangunan', 'sopir_truk', 'montir'],
  SG: ['kurir', 'pembersih', 'pelaut', 'satpam'],
  TH: ['penjual_kaki_lima', 'tukang_kebun', 'juru_masak'],
  PH: ['pengasuh_anak', 'nelayan', 'pelaut'],
  VN: ['penjual_kaki_lima', 'petani', 'penjahit'],
  KH: ['petani', 'tukang_cat', 'penjahit'],
  LA: ['petani', 'tukang_kebun', 'peternak_lebah'],
  MM: ['petani', 'nelayan', 'penambang'],
  JP: ['nelayan', 'penata_rambut', 'juru_masak', 'montir'],
  KR: ['penata_rambut', 'kurir', 'montir'],
  CN: ['buruh_bangunan', 'kurir', 'penambang', 'sopir_truk'],
  IN: ['petani', 'penjaga_toko', 'penjahit', 'sopir_bus'],
  PK: ['petani', 'penjaga_parkir', 'penjahit'],
  BD: ['penjual_kaki_lima', 'petani', 'penjahit'],
  AU: ['tukang_kebun', 'buruh_bangunan', 'penambang', 'sopir_truk'],
  NZ: ['petani', 'tukang_kebun', 'peternak_lebah'],
  US: ['kurir', 'penjaga_parkir', 'sopir_truk', 'montir'],
  CA: ['buruh_bangunan', 'kurir', 'penambang'],
  BR: ['petani', 'penata_rambut', 'tukang_daging', 'sopir_bus'],
  MX: ['penjual_kaki_lima', 'tukang_cat', 'juru_masak'],
  GB: ['penjaga_toko', 'pembersih', 'sopir_bus', 'tukang_roti'],
  DE: ['buruh_bangunan', 'kurir', 'montir', 'tukang_roti'],
  FR: ['penata_rambut', 'tukang_kebun', 'tukang_roti', 'penjual_bunga'],
  IT: ['penjual_kaki_lima', 'tukang_cat', 'juru_masak', 'penjahit'],
  ES: ['nelayan', 'tukang_kebun', 'pelaut'],
  NL: ['tukang_kebun', 'kurir', 'penjual_bunga', 'pelaut'],
  SA: ['buruh_bangunan', 'penjaga_parkir', 'sopir_truk', 'satpam'],
  AE: ['buruh_bangunan', 'pembersih', 'satpam'],
  QA: ['buruh_bangunan', 'kurir', 'satpam'],
  TR: ['penjual_kaki_lima', 'penata_rambut', 'tukang_roti', 'penjahit'],
  EG: ['penjaga_toko', 'petani', 'sopir_bus'],
  ZA: ['tukang_kebun', 'buruh_bangunan', 'penambang'],
  NG: ['penjaga_toko', 'penjual_kaki_lima', 'sopir_bus'],
};

export function getCurrencyFactor(currencyCode: string): number {
  const code = currencyCode.toUpperCase();
  const factor = CURRENCY_FACTORS[code];
  return typeof factor === 'number' && Number.isFinite(factor) && factor > 0 ? factor : 1;
}

export function roundCurrencyNominal(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  if (raw >= 100000) return Math.round(raw / 1000) * 1000;
  if (raw >= 10000) return Math.round(raw / 100) * 100;
  if (raw >= 1000) return Math.round(raw / 10) * 10;
  return Math.max(1, Math.round(raw));
}

/**
 * Rounds earnings/payout amounts neatly per currency:
 * - High-multiplier currencies (factor >= 100, e.g. IDR, VND, KRW, JPY) use integer rounding.
 * - High-value currencies (factor < 100, e.g. BND, SGD, USD, EUR) keep up to 2 decimals so small
 *   shift/trip amounts (e.g. 0.43 BND) are never collapsed into 1 BND.
 */
export function roundPayNominal(raw: number, currencyCode: string): number {
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  const factor = getCurrencyFactor(currencyCode);
  if (factor >= 100) {
    return roundCurrencyNominal(raw);
  }
  return Math.max(0.01, Math.round(raw * 100) / 100);
}

/** Preserves up to 2 decimal places when storing wallet balances without altering integer balances. */
export function roundWalletAmount(raw: number, currencyCode?: string): number {
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  if (currencyCode && getCurrencyFactor(currencyCode) >= 100) {
    return Math.round(raw);
  }
  const rounded = Math.round(raw * 100) / 100;
  return Math.abs(rounded - Math.round(rounded)) < 0.001 ? Math.round(rounded) : rounded;
}

export function formatWalletAmount(amount: number, currencyCode: string): string {
  const raw = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const code = (currencyCode || 'USD').toUpperCase();
  const hasFraction = Math.abs(raw - Math.round(raw)) > 0.001;
  const formatted = hasFraction
    ? (Math.round(raw * 100) / 100).toLocaleString('id-ID', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : Math.round(raw).toLocaleString('id-ID');
  return `${formatted} ${code}`;
}

export function getCareerLevelFromShifts(totalShift: number): number {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalShift) ? totalShift : 0));
  let lvl = 1;
  for (let i = 0; i < CAREER_LEVEL_THRESHOLDS.length; i++) {
    if (safe >= CAREER_LEVEL_THRESHOLDS[i]) {
      lvl = i + 1;
    }
  }
  return Math.min(MAX_CAREER_LEVEL, lvl);
}

export function getNextLevelThreshold(level: number): number | null {
  if (level >= MAX_CAREER_LEVEL) return null;
  return CAREER_LEVEL_THRESHOLDS[Math.max(1, level)] ?? null;
}

export interface ShiftStageInfo {
  totalCompletedShifts: number;
  nextShiftNumber: number;
  durationMin: number;
  efficiency: number;
  efficiencyPct: number;
  nextStageAtShift: number | null;
  nextDurationMin: number | null;
}

export function getTotalCompletedShifts(jobSkills: JobSkillsMap | null | undefined): number {
  if (!jobSkills || typeof jobSkills !== 'object') return 0;
  let total = 0;
  for (const entry of Object.values(jobSkills)) {
    if (entry && typeof entry.totalShift === 'number' && Number.isFinite(entry.totalShift)) {
      total += Math.max(0, Math.floor(entry.totalShift));
    }
  }
  return total;
}

/**
 * Tahapan durasi & efisiensi gaji per menit berdasarkan nomor shift berikutnya
 * dari TOTAL shift semua pekerjaan yang sudah pernah diambil gajinya:
 * - Shift ke-1 s/d 5:   1 menit, efisiensi 100%
 * - Shift ke-6 s/d 10:  2 menit, efisiensi 95%
 * - Shift ke-11 s/d 20: 3 menit, efisiensi 90%
 * - Shift ke-21 s/d 40: 5 menit, efisiensi 85%
 * - Shift ke-41 ke atas: 10 menit, efisiensi 80%
 */
export function getGlobalShiftStage(totalCompletedShifts: number): ShiftStageInfo {
  const safeTotal = Math.max(0, Math.floor(Number.isFinite(totalCompletedShifts) ? totalCompletedShifts : 0));
  const nextShiftNumber = safeTotal + 1;

  if (nextShiftNumber <= 5) {
    return {
      totalCompletedShifts: safeTotal,
      nextShiftNumber,
      durationMin: 1,
      efficiency: 1.0,
      efficiencyPct: 100,
      nextStageAtShift: 6,
      nextDurationMin: 2,
    };
  }
  if (nextShiftNumber <= 10) {
    return {
      totalCompletedShifts: safeTotal,
      nextShiftNumber,
      durationMin: 2,
      efficiency: 0.95,
      efficiencyPct: 95,
      nextStageAtShift: 11,
      nextDurationMin: 3,
    };
  }
  if (nextShiftNumber <= 20) {
    return {
      totalCompletedShifts: safeTotal,
      nextShiftNumber,
      durationMin: 3,
      efficiency: 0.9,
      efficiencyPct: 90,
      nextStageAtShift: 21,
      nextDurationMin: 5,
    };
  }
  if (nextShiftNumber <= 40) {
    return {
      totalCompletedShifts: safeTotal,
      nextShiftNumber,
      durationMin: 5,
      efficiency: 0.85,
      efficiencyPct: 85,
      nextStageAtShift: 41,
      nextDurationMin: 10,
    };
  }
  return {
    totalCompletedShifts: safeTotal,
    nextShiftNumber,
    durationMin: 10,
    efficiency: 0.8,
    efficiencyPct: 80,
    nextStageAtShift: null,
    nextDurationMin: null,
  };
}

export function getShiftDurationMinutes(totalCompletedShifts: number): number {
  return getGlobalShiftStage(totalCompletedShifts).durationMin;
}

export function getDurationPayMultiplier(durationMin: number): number {
  switch (durationMin) {
    case 1:
      return 1.0; // 100%
    case 2:
      return 2 * 0.95; // 95%
    case 3:
      return 3 * 0.9; // 90%
    case 5:
      return 5 * 0.85; // 85%
    case 10:
      return 10 * 0.8; // 80%
    default:
      return Math.max(1, durationMin * 0.8);
  }
}

export function getHouseSalaryBonusPct(house: PlayerHouse | null): number {
  if (!house) return 0;
  const tierBonus =
    typeof house.incomeBonusPct === 'number' && Number.isFinite(house.incomeBonusPct)
      ? house.incomeBonusPct
      : getHouseTier(house.baseAreaM2).incomeBonusPct;
  const categoryBonus =
    typeof house.categoryIncomeBonusPct === 'number' && Number.isFinite(house.categoryIncomeBonusPct)
      ? house.categoryIncomeBonusPct
      : 0;
  const total = Math.max(0, Math.round(tierBonus + categoryBonus));
  return Math.min(HOUSE_BONUS_CAP_PCT, total);
}

export function isCountryFeaturedJob(countryCode: string | null | undefined, jobId: JobId): boolean {
  if (!countryCode) return false;
  const list = COUNTRY_FEATURED_JOBS[countryCode.toUpperCase()];
  if (!list) return false;
  return list.includes(jobId);
}

export function getJobSkillEntry(jobSkills: JobSkillsMap | null | undefined, jobId: JobId): JobSkillEntry {
  const raw = jobSkills?.[jobId];
  const totalShift =
    raw && typeof raw.totalShift === 'number' && Number.isFinite(raw.totalShift)
      ? Math.max(0, Math.floor(raw.totalShift))
      : 0;
  return {
    totalShift,
    level: getCareerLevelFromShifts(totalShift),
  };
}

export function calculateJobOffer(params: {
  job: JobDefinition;
  countryCode: string;
  currencyCode: string;
  jobSkill: JobSkillEntry;
  house: PlayerHouse | null;
  totalCompletedShifts: number;
  educationLevel?: EducationLevel;
  playerStatus?: { energy: number; mood: number };
  dailyMultiplier?: number;
}): CalculatedJobOffer {
  const {
    job,
    countryCode,
    currencyCode,
    jobSkill,
    totalCompletedShifts,
    educationLevel = 'SD',
    dailyMultiplier = 1,
  } = params;
  const factor = getCurrencyFactor(currencyCode);
  const totalShift = Math.max(0, Math.floor(jobSkill.totalShift || 0));
  const careerLevel = getCareerLevelFromShifts(totalShift);
  const stage = getGlobalShiftStage(totalCompletedShifts);
  const durationMin = stage.durationMin;

  // Rumus baru: (gaji bulanan profesi / 30 / 10) × indeks upah negara × bonus pendidikan.
  // Tahap durasi shift tetap mengikuti getGlobalShiftStage. Kurs hanya dikali sekali lewat factor.
  const wageIndex = getCountryWageIndex(countryCode);
  const rawBasePay = ((job.basePayBnd * factor) / 30 / 10) * wageIndex;
  const basePay = roundPayNominal(rawBasePay, currencyCode);
  const educationPct = getEducationBonusPct(educationLevel);
  const featured = isCountryFeaturedJob(countryCode, job.id);

  const rawAfterEducation = rawBasePay * (1 + educationPct / 100);
  const fullShiftPay = roundPayNominal(rawAfterEducation, currencyCode);
  const safeDailyMult =
    Number.isFinite(dailyMultiplier) && dailyMultiplier > 0 ? dailyMultiplier : 1;
  const finalPay = roundPayNominal(rawAfterEducation * safeDailyMult, currencyCode);
  const payPerMinute = roundPayNominal(finalPay / durationMin, currencyCode);
  const isLocked = !hasEducationAtLeast(educationLevel, job.requiredEducation);

  return {
    job,
    currencyCode: currencyCode.toUpperCase(),
    durationMin,
    basePay,
    skillPct: 0,
    educationPct,
    countryBonusPct: 0,
    houseBonusPct: 0,
    totalBonusPct: educationPct,
    moodBonusPct: 0,
    lowEnergyPenaltyApplied: false,
    finalPay,
    fullShiftPay,
    dailyMultiplier: safeDailyMult,
    dailyPct: Math.round(safeDailyMult * 100),
    wageIndex,
    payPerMinute,
    careerLevel,
    totalShift,
    nextLevelAt: getNextLevelThreshold(careerLevel),
    isFeaturedCountryJob: featured,
    isLocked,
  };
}

export function getSortedJobOffers(params: {
  countryCode: string;
  currencyCode: string;
  jobSkills: JobSkillsMap;
  house: PlayerHouse | null;
  educationLevel?: EducationLevel;
  playerStatus?: { energy: number; mood: number };
  dailyMultiplier?: number;
}): CalculatedJobOffer[] {
  const {
    countryCode,
    currencyCode,
    jobSkills,
    house,
    educationLevel = 'SD',
    playerStatus,
    dailyMultiplier = 1,
  } = params;
  const totalCompletedShifts = getTotalCompletedShifts(jobSkills);
  return ALL_JOBS.map((job) =>
    calculateJobOffer({
      job,
      countryCode,
      currencyCode,
      jobSkill: getJobSkillEntry(jobSkills, job.id),
      house,
      totalCompletedShifts,
      educationLevel,
      playerStatus,
      dailyMultiplier,
    }),
  ).sort((a, b) => {
    if (a.isLocked !== b.isLocked) return a.isLocked ? 1 : -1;
    if (b.payPerMinute !== a.payPerMinute) return b.payPerMinute - a.payPerMinute;
    return b.finalPay - a.finalPay;
  });
}

export function formatShiftCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
