import { existsSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import ticketsData from '../src/data/tickets.json';
import {
  DEFAULT_SNAPSHOT_CLOCK_ISO,
  triageQueue,
  TRIAGE_RULES
} from '../src/engine';
import type { SupportTicket } from '../src/engine';

const tickets = ticketsData as SupportTicket[];

// Guard list of real NZ electricity retailers, distributors, MEPs, and real Registry codes that must NEVER appear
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
  /\bbluecurrent\b/i,
  /\bSMRT\b/,
  /\bMTRN\b/,
  /\bSMCO\b/,
  /\bMERI\b/,
  /\bGENE\b/,
  /\bCTCT\b/,
  /\bMEEN\b/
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
      expect(ticket.icp).toMatch(/^999\d{7}(Z1|Z2|Z3|Z4)[0-9A-F]{3}$/);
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

  it('links every recommended KB ID to an existing markdown file in docs/kb/ and validates walkthrough tickets', () => {
    const kbDir = resolve(dirname(fileURLToPath(import.meta.url)), '../docs/kb');
    expect(existsSync(kbDir)).toBe(true);
    const kbFiles = readdirSync(kbDir);

    const results = triageQueue(tickets, DEFAULT_SNAPSHOT_CLOCK_ISO);
    const allKbIds = new Set<string>();
    for (const item of results) {
      for (const kbId of item.triage.recommendedKbIds) {
        allKbIds.add(kbId);
      }
    }

    for (const kbId of allKbIds) {
      expect(kbFiles.some((file) => file.startsWith(`${kbId}-`) && file.endsWith('.md'))).toBe(true);
    }

    const byId = new Map(results.map((r) => [r.ticket.id, r]));
    expect(byId.get('SD-1001')?.triage.ruleId).toBe('RULE-001');
    expect(byId.get('SD-1001')?.triage.priority).toBe('P1');
    expect(byId.get('SD-1011')?.triage.ruleId).toBe('RULE-002');
    expect(byId.get('SD-1011')?.triage.modifiersApplied.some((m) => m.id === 'MOD-MDC-01')).toBe(
      true
    );
    expect(byId.get('SD-1045')?.triage.ruleId).toBe('RULE-004');
    expect(byId.get('SD-1045')?.triage.priority).toBe('P1');
    expect(byId.get('SD-1117')?.triage.ruleId).toBe('RULE-999');
  });
});
