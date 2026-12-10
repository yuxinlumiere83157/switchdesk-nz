import type { Priority, SlaEvaluation, SlaPolicy, SlaStatus } from './types';

/**
 * Deterministic reference snapshot clock (NZDT, UTC+13).
 * Using a fixed default snapshot ensures the static demo and automated tests
 * remain reproducible regardless of when a reviewer opens the workbench.
 */
export const DEFAULT_SNAPSHOT_CLOCK_ISO = '2026-03-18T14:30:00+13:00';

export const SLA_POLICIES: Record<Priority, SlaPolicy> = {
  P1: {
    priority: 'P1',
    label: 'Critical',
    firstResponseMinutes: 60,
    resolutionMinutes: 240, // 4 hours
    atRiskThresholdRatio: 0.75
  },
  P2: {
    priority: 'P2',
    label: 'High',
    firstResponseMinutes: 120,
    resolutionMinutes: 480, // 8 hours
    atRiskThresholdRatio: 0.75
  },
  P3: {
    priority: 'P3',
    label: 'Medium',
    firstResponseMinutes: 240,
    resolutionMinutes: 1440, // 24 hours
    atRiskThresholdRatio: 0.75
  },
  P4: {
    priority: 'P4',
    label: 'Low',
    firstResponseMinutes: 480,
    resolutionMinutes: 4320, // 72 hours
    atRiskThresholdRatio: 0.75
  }
};

export const PRIORITY_RANK: Record<Priority, number> = {
  P1: 1,
  P2: 2,
  P3: 3,
  P4: 4
};

export function evaluateSla(
  createdAtIso: string,
  priority: Priority,
  nowIso: string = DEFAULT_SNAPSHOT_CLOCK_ISO,
  externalWaitReason: string | null = null
): SlaEvaluation {
  const policy = SLA_POLICIES[priority];
  const createdMs = Date.parse(createdAtIso);
  const nowMs = Date.parse(nowIso);

  if (Number.isNaN(createdMs) || Number.isNaN(nowMs)) {
    throw new Error(`Invalid timestamp provided to evaluateSla: createdAt=${createdAtIso}, now=${nowIso}`);
  }

  const elapsedMinutes = Math.max(0, Math.round((nowMs - createdMs) / 60000));
  const resolutionTargetMinutes = policy.resolutionMinutes;
  const remainingMinutes = resolutionTargetMinutes - elapsedMinutes;
  const percentUsed = Math.min(200, Math.round((elapsedMinutes / resolutionTargetMinutes) * 100));
  const deadlineIso = new Date(createdMs + resolutionTargetMinutes * 60000).toISOString();

  // P1 Critical incidents (including MDC safety overrides) cannot pause their SLA clock
  // for third-party waits; L2 must maintain active escalation until mitigated.
  const canPause = Boolean(externalWaitReason) && priority !== 'P1';

  let status: SlaStatus;
  if (canPause) {
    status = 'PAUSED_EXTERNAL';
  } else if (remainingMinutes <= 0) {
    status = 'BREACHED';
  } else if (elapsedMinutes / resolutionTargetMinutes >= policy.atRiskThresholdRatio) {
    status = 'AT_RISK';
  } else {
    status = 'ON_TRACK';
  }

  return {
    firstResponseTargetMinutes: policy.firstResponseMinutes,
    resolutionTargetMinutes,
    elapsedMinutes,
    remainingMinutes,
    percentUsed,
    status,
    deadlineIso,
    pauseReason: canPause ? externalWaitReason : null
  };
}

export function formatDurationMinutes(minutes: number): string {
  const abs = Math.abs(Math.round(minutes));
  const days = Math.floor(abs / 1440);
  const hours = Math.floor((abs % 1440) / 60);
  const mins = abs % 60;

  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  return `${mins}m`;
}
