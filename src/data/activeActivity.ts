import { computeStudyProgress, type EducationState } from './education';
import type { ActiveExpedition } from './expedition';
import { JOB_BY_ID, type ActiveShift } from './jobs';

export type ActivityKind = 'work' | 'study' | 'expedition';

export interface ActiveActivityInfo {
  kind: ActivityKind;
  name: string;
  startedAt: number;
  endsAt: number;
  remainingMs: number;
  isFinished: boolean;
}

export function getActiveActivity(params: {
  activeShift?: ActiveShift | null;
  education?: EducationState | null;
  activeExpedition?: ActiveExpedition | null;
  nowMs?: number;
}): ActiveActivityInfo | null {
  const nowMs = params.nowMs ?? Date.now();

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

  if (params.education?.studyingLevel) {
    const lvl = params.education.studyingLevel;
    const label = lvl;
    const progress = computeStudyProgress(params.education, nowMs);
    const remainingMs = progress ? Math.max(0, progress.estimatedRemainingMs) : 0;
    const startedAt = params.education.studyStartedAt ?? nowMs;
    const isFinished = Boolean(progress?.canGraduate);
    return {
      kind: 'study',
      name: label,
      startedAt,
      endsAt: nowMs + remainingMs,
      remainingMs,
      isFinished,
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

export function formatActivityLockReason(activity: ActiveActivityInfo): string {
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
    return `Sedang belajar ${activity.name}, selesai ${timeText}.`;
  }
  return `Sedang Ekspedisi ${activity.name}, selesai ${timeText}.`;
}

export function getActivityKindLabel(kind: ActivityKind): string {
  if (kind === 'work') return 'Shift Kerja';
  if (kind === 'study') return 'Belajar';
  return 'Ekspedisi';
}
