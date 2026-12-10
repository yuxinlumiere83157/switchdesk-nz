import { describe, expect, it } from 'vitest';
import ticketsData from '../src/data/tickets.json';
import {
  DEFAULT_SNAPSHOT_CLOCK_ISO,
  triageQueue,
  TRIAGE_RULES
} from '../src/engine';
import type { SupportTicket } from '../src/engine';

const tickets = ticketsData as SupportTicket[];

// Guard list of real NZ electricity retailers, distributors, and MEPs that must NEVER appear
const FORBIDDEN_REAL_ENTITIES = [
  /\bgenesis\b/i,
  /\bmercury\b/i,
  /\bmeridian\b/i,
  /\bcontact energy\b/i,
  /\boctopus energy\b/i,
  /\bflick electric\b/i,
  /\bfrank energy\b/i,
  /\bpowershop\b/i,
  /\belectric kiwi\b/i,
  /\btrustpower\b/i,
  /\bnova energy\b/i,
  /\bvector\b/i,
  /\bpowerco\b/i,
  /\borion\b/i,
  /\bunison\b/i,
  /\bintellihub\b/i,
  /\bbluecurrent\b/i
];

describe('Synthetic 120-ticket dataset integrity & transparency guards', () => {
  it('contains exactly 120 synthetic tickets with unique IDs and 999-prefixed synthetic ICPs', () => {
    expect(tickets.length).toBe(120);
    const ids = new Set(tickets.map((t) => t.id));
    const icps = new Set(tickets.map((t) => t.icp));
    expect(ids.size).toBe(120);
    expect(icps.size).toBe(120);

    for (const ticket of tickets) {
      expect(ticket.id).toMatch(/^SD-\d{4}$/);
      expect(ticket.icp).toMatch(/^999\d{7}(WL|CS|PD|SG)[0-9A-F]{3}$/);
    }
  });

  it('contains zero real New Zealand electricity company names', () => {
    const serialized = JSON.stringify(tickets);
    for (const pattern of FORBIDDEN_REAL_ENTITIES) {
      expect(serialized).not.toMatch(pattern);
    }
  });

  it('exercises every deterministic rule, fallback RULE-999, MDC override, all priorities, tiers, and SLA states', () => {
    const results = triageQueue(tickets, DEFAULT_SNAPSHOT_CLOCK_ISO);

    const hitRules = new Set(results.map((r) => r.triage.ruleId));
    for (const rule of TRIAGE_RULES) {
      expect(hitRules.has(rule.id)).toBe(true);
    }
    expect(hitRules.has('RULE-999')).toBe(true);

    const priorities = new Set(results.map((r) => r.triage.priority));
    expect(priorities).toEqual(new Set(['P1', 'P2', 'P3', 'P4']));

    const tiers = new Set(results.map((r) => r.triage.escalation.tier));
    expect(tiers).toEqual(new Set(['L1', 'L2', 'L3']));

    const slaStates = new Set(results.map((r) => r.triage.sla.status));
    expect(slaStates).toEqual(new Set(['BREACHED', 'AT_RISK', 'ON_TRACK', 'PAUSED_EXTERNAL']));

    const mdcOverrides = results.filter((r) =>
      r.triage.modifiersApplied.some((m) => m.id === 'MOD-MDC-01')
    );
    expect(mdcOverrides.length).toBeGreaterThanOrEqual(3);

    // Every single ticket must have explainable evidence and at least one recommended KB
    for (const item of results) {
      expect(item.triage.matchedEvidence.length).toBeGreaterThan(0);
      expect(item.triage.recommendedKbIds.length).toBeGreaterThan(0);
      expect(item.triage.escalation.handoffChecklist.length).toBeGreaterThanOrEqual(3);
    }
  });
});
