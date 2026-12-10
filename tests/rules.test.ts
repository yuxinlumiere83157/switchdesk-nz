import { describe, expect, it } from 'vitest';
import { classifyTicket, DEFAULT_SNAPSHOT_CLOCK_ISO, TRIAGE_RULES } from '../src/engine';
import type { SupportTicket } from '../src/engine';

function makeTicket(overrides: Partial<SupportTicket> = {}): SupportTicket {
  return {
    id: 'SD-TEST-001',
    icp: '9990012345WL4A2',
    createdAt: '2026-03-18T12:00:00+13:00',
    summary: 'Synthetic test ticket',
    description: 'Synthetic test description for deterministic rule verification.',
    region: 'Auckland',
    customerSegment: 'Residential',
    medicallyDependentCustomer: false,
    disconnectionRisk: false,
    meterType: 'AMI_HHR',
    losingTraderCode: 'KAKA',
    mepCode: 'MTRN',
    distributorCode: 'AKDN',
    signals: {},
    ...overrides
  };
}

describe('Deterministic L2 triage rule engine', () => {
  it('maintains unique rule IDs in strictly ascending evaluation order', () => {
    const ids = TRIAGE_RULES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (let i = 1; i < TRIAGE_RULES.length; i += 1) {
      expect(TRIAGE_RULES[i].order).toBeGreaterThan(TRIAGE_RULES[i - 1].order);
    }
  });

  it('RULE-001: classifies systemic Registry SFTP failure as P1 L3 Integration Engineering', () => {
    const ticket = makeTicket({
      signals: {
        sftpBatchStatus: 'FAILED',
        registryAckCode: 'E014_SCHEMA_INVALID',
        affectedIcpCount: 14
      }
    });

    const result = classifyTicket(ticket, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(result.ruleId).toBe('RULE-001');
    expect(result.priority).toBe('P1');
    expect(result.escalation.tier).toBe('L3');
    expect(result.recommendedKbIds).toContain('KB-102');
    expect(result.matchedEvidence.length).toBeGreaterThanOrEqual(3);
  });

  it('RULE-001: classifies single-ICP Registry rejection as P2 L3', () => {
    const ticket = makeTicket({
      signals: {
        registryAckCode: 'E027_PARTICIPANT_LOCK',
        affectedIcpCount: 1
      }
    });

    const result = classifyTicket(ticket, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(result.ruleId).toBe('RULE-001');
    expect(result.priority).toBe('P2');
    expect(result.escalation.tier).toBe('L3');
  });

  it('RULE-002: classifies stuck NT switch >= 3 BD as L2 Registry & Switching', () => {
    const ticket = makeTicket({
      signals: {
        switchStage: 'NT_SENT',
        switchAgeBusinessDays: 5
      }
    });

    const result = classifyTicket(ticket, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(result.ruleId).toBe('RULE-002');
    expect(result.priority).toBe('P3');
    expect(result.escalation.tier).toBe('L2');
    expect(result.recommendedKbIds).toEqual(['KB-101']);
  });

  it('RULE-002: elevates overdue AN_RECEIVED switch >= 12 BD to P2', () => {
    const ticket = makeTicket({
      signals: {
        switchStage: 'AN_RECEIVED',
        switchAgeBusinessDays: 13,
        anResponseCode: 'PD'
      }
    });

    const result = classifyTicket(ticket, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(result.ruleId).toBe('RULE-002');
    expect(result.priority).toBe('P2');
    expect(result.matchedEvidence.some((e) => e.field === 'signals.anResponseCode')).toBe(true);
  });

  it('RULE-003: classifies completed switch read dispute >= 250 kWh and upgrades high-value to P2', () => {
    const ticket = makeTicket({
      signals: {
        switchStage: 'RR_SENT',
        switchReadVarianceKwh: 1180,
        rrStatus: 'REJECTED_AC',
        invoiceAmountNzd: 615
      }
    });

    const result = classifyTicket(ticket, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(result.ruleId).toBe('RULE-003');
    expect(result.priority).toBe('P2');
    expect(result.escalation.tier).toBe('L2');
    expect(result.recommendedKbIds).toContain('KB-103');
  });

  it('RULE-004: classifies register rollover spike with imminent >= $1000 direct debit as P1', () => {
    const ticket = makeTicket({
      signals: {
        registerRolloverDetected: true,
        invoiceVariancePct: 480,
        invoiceAmountNzd: 1420,
        directDebitDueWithin24h: true
      }
    });

    const result = classifyTicket(ticket, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(result.ruleId).toBe('RULE-004');
    expect(result.priority).toBe('P1');
    expect(result.escalation.tier).toBe('L2');
    expect(result.recommendedKbIds).toContain('KB-105');
  });

  it('RULE-004: escalates multi-ICP multiplier mismatch to L3 Rating Engine', () => {
    const ticket = makeTicket({
      signals: {
        multiplierMismatch: true,
        invoiceVariancePct: 900,
        invoiceAmountNzd: 2100,
        affectedIcpCount: 6
      }
    });

    const result = classifyTicket(ticket, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(result.ruleId).toBe('RULE-004');
    expect(result.priority).toBe('P1');
    expect(result.escalation.tier).toBe('L3');
  });

  it('RULE-005: classifies duplicate overlapping billing period', () => {
    const ticket = makeTicket({
      signals: {
        duplicateBillingPeriod: true,
        directDebitDueWithin24h: true
      }
    });

    const result = classifyTicket(ticket, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(result.ruleId).toBe('RULE-005');
    expect(result.priority).toBe('P2');
    expect(result.escalation.tier).toBe('L2');
  });

  it('RULE-006: classifies missing AMI interval reads due to MEP comms fault', () => {
    const ticket = makeTicket({
      meterType: 'AMI_HHR',
      customerSegment: 'Commercial',
      signals: {
        missingReadDays: 8,
        mepCommsStatus: 'MODEM_FAULT'
      }
    });

    const result = classifyTicket(ticket, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(result.ruleId).toBe('RULE-006');
    expect(result.priority).toBe('P2'); // Commercial HHR elevates to P2
    expect(result.escalation.tier).toBe('L2');
    expect(result.recommendedKbIds).toContain('KB-104');
  });

  it('RULE-007: routes legacy NHH physical access issue back to L1 Customer Care', () => {
    const ticket = makeTicket({
      meterType: 'NHH_LEGACY',
      signals: {
        consecutiveEstimatedBills: 4,
        meterAccessIssue: true
      }
    });

    const result = classifyTicket(ticket, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(result.ruleId).toBe('RULE-007');
    expect(result.priority).toBe('P4');
    expect(result.escalation.tier).toBe('L1');
  });

  it('RULE-008: identifies unmapped solar export tariff on DG ICP', () => {
    const ticket = makeTicket({
      signals: {
        hasDistributedGenSolar: true,
        exportRegisterPresent: true,
        exportTariffMapped: false
      }
    });

    const result = classifyTicket(ticket, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(result.ruleId).toBe('RULE-008');
    expect(result.priority).toBe('P3');
    expect(result.escalation.tier).toBe('L2');
    expect(result.recommendedKbIds).toContain('KB-106');
  });

  it('RULE-009: differentiates L2 payment allocation failure from L3 bank file parser failure', () => {
    const single = makeTicket({
      signals: {
        paymentStatus: 'ALLOCATION_FAILED',
        dunningNoticeActive: true
      }
    });
    const singleResult = classifyTicket(single, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(singleResult.ruleId).toBe('RULE-009');
    expect(singleResult.priority).toBe('P2');
    expect(singleResult.escalation.tier).toBe('L2');

    const batch = makeTicket({
      signals: {
        bankFileParserError: true,
        affectedIcpCount: 19
      }
    });
    const batchResult = classifyTicket(batch, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(batchResult.ruleId).toBe('RULE-009');
    expect(batchResult.priority).toBe('P1');
    expect(batchResult.escalation.tier).toBe('L3');
  });

  it('RULE-010: splits portal MFA lockout (L1 P4), ICP unlinked (L2 P3), and SSO 503 outage (L3 P1)', () => {
    const mfa = classifyTicket(
      makeTicket({ signals: { portalErrorCode: 'MFA_LOCKOUT' } }),
      DEFAULT_SNAPSHOT_CLOCK_ISO
    );
    expect(mfa.ruleId).toBe('RULE-010');
    expect(mfa.priority).toBe('P4');
    expect(mfa.escalation.tier).toBe('L1');

    const unlinked = classifyTicket(
      makeTicket({ signals: { portalErrorCode: 'AUTH_401_ICP_UNLINKED' } }),
      DEFAULT_SNAPSHOT_CLOCK_ISO
    );
    expect(unlinked.ruleId).toBe('RULE-010');
    expect(unlinked.priority).toBe('P3');
    expect(unlinked.escalation.tier).toBe('L2');

    const outage = classifyTicket(
      makeTicket({ signals: { portalErrorCode: 'SSO_503_GATEWAY', widespreadOutageAlert: true } }),
      DEFAULT_SNAPSHOT_CLOCK_ISO
    );
    expect(outage.ruleId).toBe('RULE-010');
    expect(outage.priority).toBe('P1');
    expect(outage.escalation.tier).toBe('L3');
  });

  it('RULE-999: falls back cleanly to manual L2 triage without fabricating a root cause', () => {
    const ambiguous = makeTicket({
      signals: {
        switchStage: 'NT_SENT',
        switchAgeBusinessDays: 1, // Below 3 BD threshold
        invoiceVariancePct: 35 // Below 200% threshold
      }
    });

    const result = classifyTicket(ambiguous, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(result.ruleId).toBe('RULE-999');
    expect(result.category).toBe('UNCLASSIFIED');
    expect(result.priority).toBe('P3');
    expect(result.escalation.tier).toBe('L2');
    expect(result.matchedEvidence.length).toBeGreaterThanOrEqual(1);
  });

  it('MOD-MDC-01: automatically elevates Medically Dependent Customer stuck switch to P1 and blocks SLA pause', () => {
    const mdcTicket = makeTicket({
      createdAt: '2026-03-18T09:00:00+13:00',
      medicallyDependentCustomer: true,
      signals: {
        switchStage: 'NT_SENT',
        switchAgeBusinessDays: 4,
        externalWaitReason: 'Awaiting losing trader WEKA AN file'
      }
    });

    const result = classifyTicket(mdcTicket, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(result.ruleId).toBe('RULE-002');
    expect(result.basePriority).toBe('P3');
    expect(result.priority).toBe('P1');
    expect(result.modifiersApplied.some((m) => m.id === 'MOD-MDC-01')).toBe(true);
    expect(result.sla.status).toBe('BREACHED'); // P1 cannot pause external SLA
    expect(result.sla.pauseReason).toBeNull();
  });

  it('MOD-DISC-02: elevates non-MDC disconnection risk on P3/P4 ticket to P2', () => {
    const ticket = makeTicket({
      disconnectionRisk: true,
      signals: {
        paymentStatus: 'DISHONOURED'
      }
    });

    const result = classifyTicket(ticket, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(result.basePriority).toBe('P3');
    expect(result.priority).toBe('P2');
    expect(result.modifiersApplied.some((m) => m.id === 'MOD-DISC-02')).toBe(true);
  });

  it('enforces deterministic rule precedence: RULE-001 (SFTP fault) beats RULE-002 (stuck NT switch)', () => {
    const dualSignal = makeTicket({
      signals: {
        sftpBatchStatus: 'FAILED',
        registryAckCode: 'E014_SCHEMA_INVALID',
        switchStage: 'NT_SENT',
        switchAgeBusinessDays: 6
      }
    });

    const result = classifyTicket(dualSignal, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(result.ruleId).toBe('RULE-001');
    expect(result.rulesEvaluatedCount).toBe(1);
  });
});
