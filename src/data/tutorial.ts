import { getCurrencyFactor, roundCurrencyNominal } from './jobs';

export type TutorialStepId =
  | 'welcome'
  | 'ktp'
  | 'house'
  | 'house_panel'
  | 'work'
  | 'status'
  | 'study'
  | 'expedition'
  | 'closing';

export interface TutorialStepDef {
  id: TutorialStepId;
  index: number;
  title: string;
  body: string;
  /** Whether the step allows a manual "Lanjut"/"Selesai" button. */
  allowManualAdvance: boolean;
  /** Label shown on manual advance button when allowManualAdvance is true. */
  manualLabel?: string;
  /** Short status hint telling the player what action finishes this step automatically. */
  actionHint?: string;
}

export const TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    id: 'welcome',
    index: 0,
    title: 'Selamat Datang di Terranoova!',
    body: 'Terranoova adalah dunia 195 negara yang bisa kamu jelajahi. Sebentar lagi kamu akan menjadi warga salah satunya!',
    allowManualAdvance: true,
    manualLabel: 'Lanjut',
  },
  {
    id: 'ktp',
    index: 1,
    title: 'Buat KTP Pertamamu',
    body: 'Pilih negara kewarganegaraan dan isi username unikmu di formulir ini. Setelah siap, tekan Terbitkan KTP.',
    allowManualAdvance: false,
    actionHint: 'Terbitkan KTP',
  },
  {
    id: 'house',
    index: 2,
    title: 'Klaim Rumah Pertama',
    body: 'Cari bangunan kecil di peta untuk diklaim dan dikembangkan, atau pakai Saran Rumah di menu Rumah kalau sulit. Selesaikan sampai rumah pertamamu berdiri!',
    allowManualAdvance: false,
    actionHint: 'Klaim 1 rumah',
  },
  {
    id: 'house_panel',
    index: 3,
    title: 'Kenali Panel Rumah',
    body: 'Buka menu Rumah untuk melihat level rumahmu saat ini. Coba tekan tombol Terbang ke Rumah agar kamera langsung kembali ke sana.',
    allowManualAdvance: false,
    actionHint: 'Tekan Terbang ke Rumah',
  },
  {
    id: 'work',
    index: 4,
    title: 'Mulai Shift Pertama',
    body: 'Buka menu Kerja dari panel Diri lalu mulai satu shift pertama. Gaji masuk ke Dompet dalam mata uang negara KTP, bukan Gold.',
    allowManualAdvance: false,
    actionHint: 'Mulai 1 shift kerja',
  },
  {
    id: 'status',
    index: 5,
    title: 'Pantau Status Harian',
    body: 'Energi, Kesehatan, dan Mood turun saat beraktivitas dan memengaruhi upah kerja. Buka menu Diri lalu coba Istirahat di Rumah untuk memulihkannya.',
    allowManualAdvance: false,
    actionHint: 'Coba Istirahat di Rumah',
  },
  {
    id: 'study',
    index: 6,
    title: 'Tingkatkan Pendidikan',
    body: 'Pendidikan di menu Belajar membuka pekerjaan dan gelar yang lebih baik. Buka halaman Belajar untuk melihat jenjang dan bonusnya.',
    allowManualAdvance: false,
    actionHint: 'Buka halaman Belajar',
  },
  {
    id: 'expedition',
    index: 7,
    title: 'Ambil Order Ekspedisi',
    body: 'Buka papan Order Ekspedisi di sisi peta lalu ambil order pertamamu. Truk akan berangkat langsung dari rumahmu sebagai garasi.',
    allowManualAdvance: false,
    actionHint: 'Ambil 1 order',
  },
  {
    id: 'closing',
    index: 8,
    title: 'Selamat, Kamu Sudah Siap!',
    body: 'Semua dasar Terranoova sudah kamu kuasai dan hadiah uang minum menantimu di Dompet. Ketuk Bagikan untuk mengajak teman ikut bermain!',
    allowManualAdvance: true,
    manualLabel: 'Selesai',
  },
];

export const TUTORIAL_TOTAL_STEPS = TUTORIAL_STEPS.length;

/** Patokan hadiah selesai tutorial (cukup untuk beli minum, bukan Gold/Diamond) */
export const TUTORIAL_REWARD_BND = 5;

export function getTutorialRewardLocal(currencyCode: string): number {
  const factor = getCurrencyFactor(currencyCode || 'USD');
  return Math.max(1, roundCurrencyNominal(TUTORIAL_REWARD_BND * factor));
}

export interface TutorialState {
  step: number;
  completedSteps: string[];
  skipped: boolean;
  completed: boolean;
  rewardClaimed: boolean;
  dismissed: boolean;
  updatedAt: number;
}

const VALID_STEP_IDS = new Set<string>(TUTORIAL_STEPS.map((s) => s.id));
const LOCAL_TUTORIAL_KEY_PREFIX = 'terranoova_tutorial_v1_';

export function createInitialTutorialState(nowMs = Date.now()): TutorialState {
  return {
    step: 0,
    completedSteps: [],
    skipped: false,
    completed: false,
    rewardClaimed: false,
    dismissed: false,
    updatedAt: Math.max(0, Math.floor(nowMs)),
  };
}

export function createLegacyCompletedTutorialState(
  autoCompletedIds: string[],
  nowMs = Date.now(),
): TutorialState {
  const unique = Array.from(new Set(autoCompletedIds.filter((id) => VALID_STEP_IDS.has(id))));
  return {
    step: TUTORIAL_TOTAL_STEPS - 1,
    completedSteps: unique,
    skipped: false,
    completed: true,
    rewardClaimed: false,
    dismissed: true,
    updatedAt: Math.max(0, Math.floor(nowMs)),
  };
}

export function sanitizeTutorialState(raw: unknown): TutorialState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const t = raw as Record<string, unknown>;
  const stepRaw = typeof t.step === 'number' && Number.isFinite(t.step) ? Math.floor(t.step) : 0;
  const step = Math.max(0, Math.min(TUTORIAL_TOTAL_STEPS - 1, stepRaw));
  const rawList = Array.isArray(t.completedSteps) ? t.completedSteps : [];
  const completedSteps = Array.from(
    new Set(rawList.filter((item): item is string => typeof item === 'string' && VALID_STEP_IDS.has(item))),
  ).slice(0, 12);
  const updatedAtRaw =
    typeof t.updatedAt === 'number' && Number.isFinite(t.updatedAt) && t.updatedAt >= 0
      ? Math.floor(t.updatedAt)
      : Date.now();
  return {
    step,
    completedSteps,
    skipped: Boolean(t.skipped),
    completed: Boolean(t.completed),
    rewardClaimed: Boolean(t.rewardClaimed),
    dismissed: Boolean(t.dismissed),
    updatedAt: updatedAtRaw,
  };
}

export function loadLocalTutorialState(uid: string | null | undefined): TutorialState | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.localStorage.getItem(`${LOCAL_TUTORIAL_KEY_PREFIX}${uid}`);
    if (!raw) return null;
    return sanitizeTutorialState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveLocalTutorialState(uid: string | null | undefined, state: TutorialState): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${LOCAL_TUTORIAL_KEY_PREFIX}${uid}`, JSON.stringify(state));
  } catch {
    // ignore storage quota / privacy errors
  }
}

export function computeAutoCompletedStepIds(ctx: {
  hasKtp: boolean;
  hasHouse: boolean;
  hasWorked: boolean;
  hasStudied: boolean;
  hasExpedition: boolean;
}): TutorialStepId[] {
  const done: TutorialStepId[] = [];
  if (ctx.hasKtp) {
    done.push('welcome', 'ktp');
  }
  if (ctx.hasHouse) {
    done.push('house');
  }
  if (ctx.hasWorked) {
    done.push('work');
  }
  if (ctx.hasStudied) {
    done.push('study');
  }
  if (ctx.hasExpedition) {
    done.push('expedition');
  }
  return done;
}

export function getNextIncompleteStepIndex(fromIndex: number, completedSteps: string[]): number {
  const doneSet = new Set(completedSteps);
  for (let i = Math.max(0, fromIndex); i < TUTORIAL_STEPS.length; i++) {
    if (!doneSet.has(TUTORIAL_STEPS[i].id)) return i;
  }
  return TUTORIAL_STEPS.length - 1;
}

export function mergeCompletedStep(
  state: TutorialState,
  stepId: TutorialStepId,
  nowMs = Date.now(),
): TutorialState {
  const completedSet = new Set(state.completedSteps);
  const alreadyHas = completedSet.has(stepId);
  completedSet.add(stepId);
  const nextCompletedSteps = Array.from(completedSet);
  const stepIdx = TUTORIAL_STEPS.findIndex((s) => s.id === stepId);
  const nextStep =
    stepIdx >= state.step
      ? getNextIncompleteStepIndex(stepIdx + 1, nextCompletedSteps)
      : state.step;
  if (alreadyHas && nextStep === state.step) return state;
  return {
    ...state,
    step: nextStep,
    completedSteps: nextCompletedSteps,
    updatedAt: Math.max(0, Math.floor(nowMs)),
  };
}
