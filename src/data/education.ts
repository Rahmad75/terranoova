import { ALL_COUNTRIES, getContinentById, type Country } from './countries';
import { getCountryPriceIndex } from './countryEconomy';

export type EducationLevel = 'SD' | 'SMP' | 'SMA' | 'Diploma' | 'S1' | 'S2' | 'S3';
export type StudyingLevel = 'SMP' | 'SMA' | 'Diploma' | 'S1' | 'S2' | 'S3';
export type EducationDisplayLevel = EducationLevel;

export type EducationMajorId =
  | 'kesehatan'
  | 'teknik'
  | 'ekonomi'
  | 'hukum'
  | 'pendidikan'
  | 'pertanian'
  | 'teknologi'
  | 'seni';

export interface EducationMajorDef {
  id: EducationMajorId;
  label: string;
  emoji: string;
  trait: string;
}

export const EDUCATION_MAJORS: ReadonlyArray<EducationMajorDef> = [
  {
    id: 'kesehatan',
    label: 'Kesehatan',
    emoji: '🩺',
    trait: 'membuka jalan profesi medis',
  },
  {
    id: 'teknik',
    label: 'Teknik',
    emoji: '🏗️',
    trait: 'membuka jalan profesi insinyur dan konstruksi',
  },
  {
    id: 'ekonomi',
    label: 'Ekonomi',
    emoji: '📊',
    trait: 'membuka jalan profesi bisnis dan keuangan',
  },
  {
    id: 'hukum',
    label: 'Hukum',
    emoji: '⚖️',
    trait: 'membuka jalan profesi hukum dan pemerintahan',
  },
  {
    id: 'pendidikan',
    label: 'Pendidikan',
    emoji: '📚',
    trait: 'membuka jalan profesi guru dan dosen',
  },
  {
    id: 'pertanian',
    label: 'Pertanian',
    emoji: '🌾',
    trait: 'membuka jalan profesi pangan dan perkebunan',
  },
  {
    id: 'teknologi',
    label: 'Teknologi',
    emoji: '💻',
    trait: 'membuka jalan profesi digital dan data',
  },
  {
    id: 'seni',
    label: 'Seni',
    emoji: '🎨',
    trait: 'membuka jalan profesi kreatif dan hiburan',
  },
];

export const EDUCATION_MAJOR_BY_ID: Record<EducationMajorId, EducationMajorDef> =
  EDUCATION_MAJORS.reduce(
    (acc, major) => {
      acc[major.id] = major;
      return acc;
    },
    {} as Record<EducationMajorId, EducationMajorDef>,
  );

export function normalizeEducationMajor(raw: unknown): EducationMajorId | null {
  if (typeof raw !== 'string') return null;
  if (raw in EDUCATION_MAJOR_BY_ID) return raw as EducationMajorId;
  return null;
}

export function getEducationMajorLabel(major: EducationMajorId | null | undefined): string | null {
  if (!major) return null;
  return EDUCATION_MAJOR_BY_ID[major]?.label ?? null;
}

export function buildAlmamaterName(country: Country | null): string {
  const capital = country?.capital?.trim();
  if (!capital) return 'Universitas Terranoova';
  return `Universitas ${capital}`;
}

export interface EducationLevelDef {
  id: EducationLevel;
  label: string;
  bonusPct: number;
  targetPoints: number;
  durationHours: number;
  lessonPointsPerCorrect: number;
  /** Biaya pendaftaran dalam patokan setara BND (0 = gratis) */
  costBnd: number;
  prerequisite?: EducationLevel;
  unlockSummary: string;
}

export interface EducationState {
  educationLevel: EducationLevel;
  studyingLevel: StudyingLevel | null;
  studyStartedAt: number | null;
  studyPointsFromLessons: number;
  lastLessonAt: number | null;
  educationMajor: EducationMajorId | null;
  almamater: string | null;
}

export interface StudyProgressInfo {
  targetPoints: number;
  timePoints: number;
  lessonPoints: number;
  totalPoints: number;
  remainingPoints: number;
  progressPct: number;
  estimatedRemainingMs: number;
  canGraduate: boolean;
  cooldownRemainingMs: number;
}

export interface QuizQuestion {
  id: string;
  category: string;
  prompt: string;
  options: string[];
  correctIndex: number;
}

export const DEFAULT_EDUCATION_STATE: EducationState = {
  educationLevel: 'SD',
  studyingLevel: null,
  studyStartedAt: null,
  studyPointsFromLessons: 0,
  lastLessonAt: null,
  educationMajor: null,
  almamater: null,
};

export const LESSON_COOLDOWN_MS = 30 * 60 * 1000; // 30 menit
export const QUIZ_QUESTION_COUNT = 5;

export const EDUCATION_ORDER: Record<EducationLevel, number> = {
  SD: 1,
  SMP: 2,
  SMA: 3,
  Diploma: 4,
  S1: 5,
  S2: 6,
  S3: 7,
};

export const EDUCATION_BONUS_BY_LEVEL: Record<EducationLevel, number> = {
  SD: 0,
  SMP: 3,
  SMA: 6,
  Diploma: 10,
  S1: 15,
  S2: 25,
  S3: 35,
};

export const EDUCATION_LEVELS: EducationLevelDef[] = [
  {
    id: 'SD',
    label: 'SD',
    bonusPct: EDUCATION_BONUS_BY_LEVEL.SD,
    targetPoints: 100,
    durationHours: 12,
    lessonPointsPerCorrect: 2,
    costBnd: 0,
    unlockSummary: 'Membuka 12 pekerjaan awal. Sudah dimiliki sejak awal.',
  },
  {
    id: 'SMP',
    label: 'SMP',
    bonusPct: EDUCATION_BONUS_BY_LEVEL.SMP,
    targetPoints: 150,
    durationHours: 24,
    lessonPointsPerCorrect: 2,
    costBnd: 0,
    prerequisite: 'SD',
    unlockSummary:
      'Membuka 12 pekerjaan baru: Sopir Bus, Juru Masak, Montir, Satpam, Tukang Roti, Penjahit, Penjual Bunga, Tukang Daging, Peternak Lebah, Penambang, Sopir Truk, Pelaut.',
  },
  {
    id: 'SMA',
    label: 'SMA',
    bonusPct: EDUCATION_BONUS_BY_LEVEL.SMA,
    targetPoints: 250,
    durationHours: 48,
    lessonPointsPerCorrect: 3,
    costBnd: 50,
    prerequisite: 'SMP',
    unlockSummary: 'Menaikkan bonus upah pendidikan menjadi +6% dan membuka jalan menuju Diploma.',
  },
  {
    id: 'Diploma',
    label: 'Diploma',
    bonusPct: EDUCATION_BONUS_BY_LEVEL.Diploma,
    targetPoints: 400,
    durationHours: 72,
    lessonPointsPerCorrect: 4,
    costBnd: 300,
    prerequisite: 'SMA',
    unlockSummary: 'Pendidikan vokasi yang menaikkan bonus upah pendidikan menjadi +10%.',
  },
  {
    id: 'S1',
    label: 'S1',
    bonusPct: EDUCATION_BONUS_BY_LEVEL.S1,
    targetPoints: 800,
    durationHours: 120,
    lessonPointsPerCorrect: 5,
    costBnd: 1500,
    prerequisite: 'Diploma',
    unlockSummary:
      'Pilih satu rumpun jurusan dan raih status alumni universitas ibu kota negaramu. Bonus upah +15%.',
  },
  {
    id: 'S2',
    label: 'S2',
    bonusPct: EDUCATION_BONUS_BY_LEVEL.S2,
    targetPoints: 1200,
    durationHours: 168,
    lessonPointsPerCorrect: 6,
    costBnd: 6000,
    prerequisite: 'S1',
    unlockSummary: 'Program magister di jurusan yang sama. Bonus upah naik menjadi +25%.',
  },
  {
    id: 'S3',
    label: 'S3',
    bonusPct: EDUCATION_BONUS_BY_LEVEL.S3,
    targetPoints: 2000,
    durationHours: 240,
    lessonPointsPerCorrect: 8,
    costBnd: 20000,
    prerequisite: 'S2',
    unlockSummary:
      'Pendidikan tertinggi (Doktor) di jurusan yang sama. Bonus upah maksimal +35%.',
  },
];

export const STUDY_LEVEL_CONFIG: Record<
  StudyingLevel,
  {
    targetPoints: number;
    durationHours: number;
    durationMs: number;
    lessonPointsPerCorrect: number;
    costBnd: number;
    prerequisite: EducationLevel;
    bonusPct: number;
  }
> = {
  SMP: {
    targetPoints: 150,
    durationHours: 24,
    durationMs: 24 * 60 * 60 * 1000,
    lessonPointsPerCorrect: 2,
    costBnd: 0,
    prerequisite: 'SD',
    bonusPct: EDUCATION_BONUS_BY_LEVEL.SMP,
  },
  SMA: {
    targetPoints: 250,
    durationHours: 48,
    durationMs: 48 * 60 * 60 * 1000,
    lessonPointsPerCorrect: 3,
    costBnd: 50,
    prerequisite: 'SMP',
    bonusPct: EDUCATION_BONUS_BY_LEVEL.SMA,
  },
  Diploma: {
    targetPoints: 400,
    durationHours: 72,
    durationMs: 72 * 60 * 60 * 1000,
    lessonPointsPerCorrect: 4,
    costBnd: 300,
    prerequisite: 'SMA',
    bonusPct: EDUCATION_BONUS_BY_LEVEL.Diploma,
  },
  S1: {
    targetPoints: 800,
    durationHours: 120,
    durationMs: 120 * 60 * 60 * 1000,
    lessonPointsPerCorrect: 5,
    costBnd: 1500,
    prerequisite: 'Diploma',
    bonusPct: EDUCATION_BONUS_BY_LEVEL.S1,
  },
  S2: {
    targetPoints: 1200,
    durationHours: 168,
    durationMs: 168 * 60 * 60 * 1000,
    lessonPointsPerCorrect: 6,
    costBnd: 6000,
    prerequisite: 'S1',
    bonusPct: EDUCATION_BONUS_BY_LEVEL.S2,
  },
  S3: {
    targetPoints: 2000,
    durationHours: 240,
    durationMs: 240 * 60 * 60 * 1000,
    lessonPointsPerCorrect: 8,
    costBnd: 20000,
    prerequisite: 'S2',
    bonusPct: EDUCATION_BONUS_BY_LEVEL.S3,
  },
};

export function normalizeEducationLevel(raw: unknown): EducationLevel {
  if (
    raw === 'S3' ||
    raw === 'S2' ||
    raw === 'S1' ||
    raw === 'Diploma' ||
    raw === 'SMA' ||
    raw === 'SMP' ||
    raw === 'SD'
  ) {
    return raw;
  }
  return 'SD';
}

export function normalizeStudyingLevel(raw: unknown): StudyingLevel | null {
  if (
    raw === 'SMP' ||
    raw === 'SMA' ||
    raw === 'Diploma' ||
    raw === 'S1' ||
    raw === 'S2' ||
    raw === 'S3'
  ) {
    return raw;
  }
  return null;
}

export function getEducationBonusPct(level: EducationLevel | null | undefined): number {
  if (!level) return EDUCATION_BONUS_BY_LEVEL.SD;
  return EDUCATION_BONUS_BY_LEVEL[level] ?? EDUCATION_BONUS_BY_LEVEL.SD;
}

export function getNextEducationLevelDef(
  current: EducationLevel | null | undefined,
): EducationLevelDef | null {
  const safeCurrent = normalizeEducationLevel(current);
  const idx = EDUCATION_LEVELS.findIndex((lvl) => lvl.id === safeCurrent);
  if (idx < 0 || idx >= EDUCATION_LEVELS.length - 1) return null;
  return EDUCATION_LEVELS[idx + 1];
}

export function getEducationCostLocal(
  costBnd: number,
  currencyFactor: number,
  countryCode?: string,
): number {
  if (!Number.isFinite(costBnd) || costBnd <= 0) return 0;
  const safeFactor =
    Number.isFinite(currencyFactor) && currencyFactor > 0 ? currencyFactor : 1;
  const priceIndex = countryCode ? getCountryPriceIndex(countryCode) : 1;
  return Math.max(1, Math.round(costBnd * safeFactor * priceIndex));
}

export function hasEducationAtLeast(
  current: EducationLevel | null | undefined,
  required: EducationLevel,
): boolean {
  const safeCurrent = normalizeEducationLevel(current);
  return EDUCATION_ORDER[safeCurrent] >= EDUCATION_ORDER[required];
}

export function computeStudyProgress(
  state: EducationState,
  nowMs: number,
): StudyProgressInfo | null {
  if (!state.studyingLevel) return null;
  const config = STUDY_LEVEL_CONFIG[state.studyingLevel];
  const startedAt =
    typeof state.studyStartedAt === 'number' && Number.isFinite(state.studyStartedAt)
      ? Math.max(0, state.studyStartedAt)
      : nowMs;
  const elapsedMs = Math.max(0, nowMs - startedAt);
  const rawTimePoints = (elapsedMs / config.durationMs) * config.targetPoints;
  const lessonPoints = Math.max(0, Math.floor(state.studyPointsFromLessons || 0));

  const timePoints = Math.min(config.targetPoints, Math.max(0, Math.floor(rawTimePoints)));
  const totalPoints = Math.min(config.targetPoints, Math.floor(rawTimePoints + lessonPoints));
  const remainingPoints = Math.max(0, config.targetPoints - totalPoints);
  const progressPct = Math.min(100, Math.max(0, (totalPoints / config.targetPoints) * 100));

  const ratePerMs = config.targetPoints / config.durationMs;
  const rawRemainingPoints = Math.max(0, config.targetPoints - (rawTimePoints + lessonPoints));
  const estimatedRemainingMs = remainingPoints === 0 ? 0 : Math.ceil(rawRemainingPoints / ratePerMs);

  const cooldownRemainingMs =
    typeof state.lastLessonAt === 'number' && Number.isFinite(state.lastLessonAt)
      ? Math.max(0, state.lastLessonAt + LESSON_COOLDOWN_MS - nowMs)
      : 0;

  return {
    targetPoints: config.targetPoints,
    timePoints,
    lessonPoints,
    totalPoints,
    remainingPoints,
    progressPct,
    estimatedRemainingMs,
    canGraduate: totalPoints >= config.targetPoints,
    cooldownRemainingMs,
  };
}

export function formatStudyEta(ms: number): string {
  if (ms <= 0) return 'Siap diambil';
  const totalMin = Math.ceil(ms / 60000);
  if (totalMin < 60) return `± ${totalMin} menit`;
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return remHours > 0 ? `± ${days} hari ${remHours} jam` : `± ${days} hari`;
  }
  return mins > 0 ? `± ${hours} jam ${mins} menit` : `± ${hours} jam`;
}

export function formatLessonCooldown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickUniqueOptions(correct: string, pool: string[]): { options: string[]; correctIndex: number } {
  const distractors: string[] = [];
  const used = new Set<string>([correct.toLowerCase()]);
  for (const item of shuffleArray(pool)) {
    const clean = item.trim();
    if (!clean || used.has(clean.toLowerCase())) continue;
    used.add(clean.toLowerCase());
    distractors.push(clean);
    if (distractors.length >= 3) break;
  }
  const combined = shuffleArray([correct, ...distractors]);
  return {
    options: combined,
    correctIndex: combined.indexOf(correct),
  };
}

export function generateLessonQuiz(homeCountry: Country | null): QuizQuestion[] {
  const fallbackCountry = ALL_COUNTRIES.find((c) => c.code === 'ID') ?? ALL_COUNTRIES[0];
  const home = homeCountry ?? fallbackCountry;
  const sameRegionCountries = ALL_COUNTRIES.filter(
    (c) => c.code !== home.code && c.continent === home.continent,
  );
  const otherCountries = ALL_COUNTRIES.filter((c) => c.code !== home.code);
  const poolForHome = sameRegionCountries.length >= 5 ? sameRegionCountries : otherCountries;

  // 1. Ibu kota negara tempat tinggal
  const q1 = pickUniqueOptions(
    home.capital,
    poolForHome.map((c) => c.capital),
  );

  // 2. Mata uang negara tempat tinggal
  const currencyLabel = `${home.currencyCode} (${home.currencyName})`;
  const q2 = pickUniqueOptions(
    currencyLabel,
    poolForHome.map((c) => `${c.currencyCode} (${c.currencyName})`),
  );

  // 3. Benua negara tempat tinggal
  const homeContinentName = getContinentById(home.continent)?.name ?? 'Asia';
  const q3 = pickUniqueOptions(
    homeContinentName,
    ['Afrika', 'Amerika', 'Asia', 'Eropa', 'Oseania'],
  );

  // 4. Tebak bendera emoji (bisa negara tempat tinggal atau negara acak)
  const flagTarget =
    Math.random() < 0.5
      ? home
      : otherCountries[Math.floor(Math.random() * otherCountries.length)] ?? home;
  const q4 = pickUniqueOptions(
    flagTarget.name,
    ALL_COUNTRIES.filter((c) => c.code !== flagTarget.code).map((c) => c.name),
  );

  // 5. Pengetahuan umum ringan (ibu kota negara acak atau pekerjaan Terranoova)
  const generalRoll = Math.random();
  let question5: QuizQuestion;
  if (generalRoll < 0.5) {
    const randomCountry = otherCountries[Math.floor(Math.random() * otherCountries.length)] ?? home;
    const q5 = pickUniqueOptions(
      randomCountry.capital,
      ALL_COUNTRIES.filter((c) => c.code !== randomCountry.code).map((c) => c.capital),
    );
    question5 = {
      id: 'q-general-capital',
      category: 'Pengetahuan Umum',
      prompt: `Apa ibu kota negara ${randomCountry.name}?`,
      ...q5,
    };
  } else {
    const jobPairs: Array<{ prompt: string; correct: string; pool: string[] }> = [
      {
        prompt: 'Pekerjaan manakah yang bekerja di laut menangkap ikan atau berlayar?',
        correct: 'Nelayan',
        pool: ['Penjahit', 'Tukang Cat', 'Penjaga Parkir', 'Montir', 'Tukang Roti'],
      },
      {
        prompt: 'Pekerjaan manakah yang bertugas memperbaiki mesin kendaraan?',
        correct: 'Montir',
        pool: ['Petani', 'Nelayan', 'Penjual Bunga', 'Pembersih', 'Kurir'],
      },
      {
        prompt: 'Pekerjaan manakah yang mengantar paket warga ke alamat tujuan?',
        correct: 'Kurir',
        pool: ['Pelaut', 'Peternak Lebah', 'Penambang', 'Tukang Daging', 'Satpam'],
      },
      {
        prompt: 'Pekerjaan manakah yang membuat kue dan roti hangat?',
        correct: 'Tukang Roti',
        pool: ['Sopir Bus', 'Penjaga Parkir', 'Tukang Kebun', 'Nelayan', 'Satpam'],
      },
    ];
    const picked = jobPairs[Math.floor(Math.random() * jobPairs.length)];
    const q5 = pickUniqueOptions(picked.correct, picked.pool);
    question5 = {
      id: 'q-general-job',
      category: 'Dunia Kerja',
      prompt: picked.prompt,
      ...q5,
    };
  }

  return shuffleArray([
    {
      id: 'q-capital',
      category: 'Ibu Kota',
      prompt: `Apa ibu kota negara ${home.name}?`,
      ...q1,
    },
    {
      id: 'q-currency',
      category: 'Mata Uang',
      prompt: `Mata uang resmi negara ${home.name} adalah?`,
      ...q2,
    },
    {
      id: 'q-continent',
      category: 'Geografi',
      prompt: `Di benua manakah ${home.name} berada?`,
      ...q3,
    },
    {
      id: 'q-flag',
      category: 'Bendera Dunia',
      prompt: `Negara manakah yang memiliki bendera ${flagTarget.flag}?`,
      ...q4,
    },
    question5,
  ]);
}
