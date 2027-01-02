import { computeStudyProgress, type EducationState, type StudyingLevel } from './education';
import type { ActiveExpedition } from './expedition';
import { JOB_BY_ID, type ActiveShift } from './jobs';

export type ActivityKind = 'work' | 'study' | 'expedition';

export type StudyActivityPhase =
  | 'idle'
  | 'cooldown'
  | 'quiz_ready'
  | 'quiz_active'
  | 'ready_to_graduate';

export type ActivityLockTarget = 'work' | 'expedition' | 'rest' | 'study';

export interface ActiveActivityInfo {
  kind: ActivityKind;
  name: string;
  startedAt: number;
  endsAt: number;
  remainingMs: number;
  isFinished: boolean;
  studyPhase?: 'quiz_ready' | 'quiz_active' | 'ready_to_graduate';
}

export interface StudyPhaseInfo {
  phase: StudyActivityPhase;
  level: StudyingLevel | null;
  cooldownRemainingMs: number;
  estimatedRemainingMs: number;
  cooldownEndsAt: number | null;
}

export function getStudyPhase(
  education: EducationState | null | undefined,
  options?: { isQuizActive?: boolean; nowMs?: number },
): StudyPhaseInfo {
  const nowMs = options?.nowMs ?? Date.now();
  if (!education?.studyingLevel) {
    return {
      phase: 'idle',
      level: null,
      cooldownRemainingMs: 0,
      estimatedRemainingMs: 0,
      cooldownEndsAt: null,
    };
  }

  const level = education.studyingLevel;
  const progress = computeStudyProgress(education, nowMs);
  if (!progress) {
    return {
      phase: 'idle',
      level: null,
      cooldownRemainingMs: 0,
      estimatedRemainingMs: 0,
      cooldownEndsAt: null,
    };
  }

  if (progress.canGraduate) {
    return {
      phase: 'ready_to_graduate',
      level,
      cooldownRemainingMs: 0,
      estimatedRemainingMs: 0,
      cooldownEndsAt: null,
    };
  }

  if (options?.isQuizActive) {
    return {
      phase: 'quiz_active',
      level,
      cooldownRemainingMs: 0,
      estimatedRemainingMs: Math.max(0, progress.estimatedRemainingMs),
      cooldownEndsAt: null,
    };
  }

  if (progress.cooldownRemainingMs > 0) {
    return {
      phase: 'cooldown',
      level,
      cooldownRemainingMs: progress.cooldownRemainingMs,
      estimatedRemainingMs: Math.max(0, progress.estimatedRemainingMs),
      cooldownEndsAt: nowMs + progress.cooldownRemainingMs,
    };
  }

  return {
    phase: 'quiz_ready',
    level,
    cooldownRemainingMs: 0,
    estimatedRemainingMs: Math.max(0, progress.estimatedRemainingMs),
    cooldownEndsAt: null,
  };
}

export function getActiveActivity(params: {
  activeShift?: ActiveShift | null;
  education?: EducationState | null;
  activeExpedition?: ActiveExpedition | null;
  isQuizActive?: boolean;
  nowMs?: number;
}): ActiveActivityInfo | null {
  const nowMs = params.nowMs ?? Date.now();

  // Active shift & active expedition ALWAYS take precedence so a quiz becoming ready
  // mid-shift or mid-expedition never cancels or interrupts the running activity.
  if (params.activeShift) {
    const jobName = JOB_BY_ID[params.activeShift.jobId]?.name ?? 'Kerja';
    const endsAt = params.activeShift.endsAt;
    const remainingMs = Math.max(0, endsAt - nowMs);
    return {
      kind: 'work',
      name: jobName,
      startedAt: params.activeShift.startedAt,
      endsAt,
      remainingMs,
      isFinished: nowMs >= endsAt,
    };
  }

  if (params.activeExpedition) {
    const exp = params.activeExpedition;
    const endsAt = exp.startedAt + exp.durationSec * 1000;
    const remainingMs = Math.max(0, endsAt - nowMs);
    return {
      kind: 'expedition',
      name: `${exp.cargo} (${exp.toCity})`,
      startedAt: exp.startedAt,
      endsAt,
      remainingMs,
      isFinished: nowMs >= endsAt,
    };
  }

  if (params.education?.studyingLevel) {
    const phaseInfo = getStudyPhase(params.education, {
      isQuizActive: params.isQuizActive,
      nowMs,
    });
    const lvl = params.education.studyingLevel;
    const startedAt = params.education.studyStartedAt ?? nowMs;

    // During quiz cooldown, studying does NOT lock Kerja, Ekspedisi, or Istirahat di Rumah.
    if (phaseInfo.phase === 'cooldown' || phaseInfo.phase === 'idle') {
      return null;
    }

    if (phaseInfo.phase === 'ready_to_graduate') {
      return {
        kind: 'study',
        name: lvl,
        startedAt,
        endsAt: nowMs,
        remainingMs: 0,
        isFinished: true,
        studyPhase: 'ready_to_graduate',
      };
    }

    if (phaseInfo.phase === 'quiz_active') {
      return {
        kind: 'study',
        name: lvl,
        startedAt,
        endsAt: nowMs + phaseInfo.estimatedRemainingMs,
        remainingMs: phaseInfo.estimatedRemainingMs,
        isFinished: false,
        studyPhase: 'quiz_active',
      };
    }

    // phaseInfo.phase === 'quiz_ready'
    return {
      kind: 'study',
      name: lvl,
      startedAt,
      endsAt: nowMs + phaseInfo.estimatedRemainingMs,
      remainingMs: phaseInfo.estimatedRemainingMs,
      isFinished: false,
      studyPhase: 'quiz_ready',
    };
  }

  return null;
}

export function formatActivityRemainingIndonesian(remainingMs: number): string {
  const safe = Math.max(0, remainingMs);
  if (safe <= 0) return 'sebentar lagi';
  const totalSeconds = Math.ceil(safe / 1000);
  if (totalSeconds < 60) {
    return `${totalSeconds} detik lagi`;
  }
  const totalMinutes = Math.ceil(safe / 60_000);
  if (totalMinutes < 60) {
    return `${totalMinutes} menit lagi`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (minutes === 0) return `${hours} jam lagi`;
  return `${hours} jam ${minutes} menit lagi`;
}

export function formatActivityLockReason(
  activity: ActiveActivityInfo,
  target: ActivityLockTarget = 'work',
): string {
  if (activity.kind === 'study') {
    if (activity.studyPhase === 'quiz_ready') {
      if (target === 'expedition') {
        return `Kuis ${activity.name} siap, kerjakan dulu sebelum mengambil order.`;
      }
      if (target === 'rest') {
        return `Kuis ${activity.name} siap, kerjakan dulu sebelum istirahat.`;
      }
      return `Kuis ${activity.name} siap, kerjakan dulu sebelum bekerja.`;
    }
    if (activity.studyPhase === 'quiz_active') {
      return `Kuis ${activity.name} sedang berjalan, selesaikan dulu.`;
    }
    if (activity.isFinished || activity.studyPhase === 'ready_to_graduate') {
      return `Belajar ${activity.name} sudah selesai — ambil ijazah dulu.`;
    }
  }

  if (activity.isFinished) {
    if (activity.kind === 'work') {
      return `Shift ${activity.name} sudah selesai — ambil gaji dulu.`;
    }
    if (activity.kind === 'study') {
      return `Belajar ${activity.name} sudah selesai — ambil ijazah dulu.`;
    }
    return `Ekspedisi ${activity.name} sudah tiba — selesaikan order dulu.`;
  }

  const timeText = formatActivityRemainingIndonesian(activity.remainingMs);
  if (activity.kind === 'work') {
    return `Sedang shift ${activity.name}, selesai ${timeText}.`;
  }
  if (activity.kind === 'study') {
    return `Kuis ${activity.name} siap, kerjakan dulu sebelum bekerja.`;
  }
  return `Sedang Ekspedisi ${activity.name}, selesai ${timeText}.`;
}

export function getLiveLockReason(
  activity: ActiveActivityInfo,
  nowMs: number,
  target: ActivityLockTarget = 'work',
): string {
  if (
    activity.kind === 'study' &&
    (activity.studyPhase === 'quiz_ready' || activity.studyPhase === 'quiz_active')
  ) {
    return formatActivityLockReason(activity, target);
  }
  return formatActivityLockReason(
    {
      ...activity,
      remainingMs: Math.max(0, activity.endsAt - nowMs),
      isFinished: activity.isFinished || nowMs >= activity.endsAt,
    },
    target,
  );
}

export function getActivityKindLabel(kind: ActivityKind): string {
  if (kind === 'work') return 'Shift Kerja';
  if (kind === 'study') return 'Belajar';
  return 'Ekspedisi';
}
