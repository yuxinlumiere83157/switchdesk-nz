import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SNAPSHOT_CLOCK_ISO,
  evaluateSla,
  formatDurationMinutes,
  SLA_POLICIES
} from '../src/engine/sla';

describe('SLA evaluation engine', () => {
  it('marks a recently opened P2 ticket as ON_TRACK', () => {
    // 2 hours elapsed against 8 hour (480 min) P2 target => 25% used
    const res = evaluateSla('2026-03-18T12:30:00+13:00', 'P2', DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(res.status).toBe('ON_TRACK');
    expect(res.elapsedMinutes).toBe(120);
    expect(res.remainingMinutes).toBe(360);
    expect(res.resolutionTargetMinutes).toBe(SLA_POLICIES.P2.resolutionMinutes);
    expect(res.pauseReason).toBeNull();
  });

  it('marks a ticket at >= 75% of SLA window as AT_RISK', () => {
    // 3h 15m elapsed against 4h (240 min) P1 target => 81% used
    const res = evaluateSla('2026-03-18T11:15:00+13:00', 'P1', DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(res.status).toBe('AT_RISK');
    expect(res.remainingMinutes).toBe(45);
  });

  it('marks an overdue ticket as BREACHED with negative remaining minutes', () => {
    // 5h elapsed against 4h P1 target => -60m remaining
    const res = evaluateSla('2026-03-18T09:30:00+13:00', 'P1', DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(res.status).toBe('BREACHED');
    expect(res.remainingMinutes).toBe(-60);
  });

  it('allows PAUSED_EXTERNAL for P2–P4 tickets awaiting third-party action', () => {
    const res = evaluateSla(
      '2026-03-17T08:00:00+13:00',
      'P3',
      DEFAULT_SNAPSHOT_CLOCK_ISO,
      'Awaiting MEP MTRN field technician site visit'
    );
    expect(res.status).toBe('PAUSED_EXTERNAL');
    expect(res.pauseReason).toContain('MEP MTRN');
  });

  it('never pauses SLA clock for P1 Critical incidents even when externalWaitReason is set', () => {
    const res = evaluateSla(
      '2026-03-18T09:00:00+13:00',
      'P1',
      DEFAULT_SNAPSHOT_CLOCK_ISO,
      'Awaiting losing trader KAKA response'
    );
    expect(res.status).toBe('BREACHED');
    expect(res.pauseReason).toBeNull();
  });

  it('throws cleanly on invalid timestamps', () => {
    expect(() => evaluateSla('not-a-date', 'P2', DEFAULT_SNAPSHOT_CLOCK_ISO)).toThrow();
  });

  it('formats durations across minutes, hours, and days', () => {
    expect(formatDurationMinutes(42)).toBe('42m');
    expect(formatDurationMinutes(185)).toBe('3h 5m');
    expect(formatDurationMinutes(-1500)).toBe('1d 1h');
  });
});
