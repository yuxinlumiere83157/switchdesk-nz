import { describe, expect, it } from 'vitest';
import { classifyTicket, DEFAULT_SNAPSHOT_CLOCK_ISO, TRIAGE_RULES } from '../src/engine';
import type { SupportTicket } from '../src/engine';

function makeTicket(overrides: Partial<SupportTicket> = {}): SupportTicket {
  return {
    id: 'SD-TEST-001',
    icp: '9990012345Z14A2',
    createdAt: '2026-03-18T12:00:00+13:00',
    summary: 'Synthetic test ticket',
    description: 'Synthetic test description for deterministic rule verification.',
    region: 'Auckland',
    customerSegment: 'Residential',
    medicallyDependentCustomer: false,
    disconnectionRisk: false,
    meterType: 'AMI_HHR',
    losingTraderCode: 'ZTR1',
    mepCode: 'ZMP1',
    distributorCode: 'ZDN1',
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
        registryAckCode: 'SIM_E014_SCHEMA',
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
        registryAckCode: 'SIM_E027_LOCK',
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

  it('RULE-003: classifies completed switch read dispute >= 200 kWh and upgrades high-value to P2', () => {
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
        externalWaitReason: 'Awaiting losing trader ZTR2 AN file'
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

  it('MOD-MDC-01: a STALLED SFTP batch protects an MDC exactly like a FAILED one', () => {
    for (const sftpBatchStatus of ['FAILED', 'STALLED'] as const) {
      const result = classifyTicket(
        makeTicket({
          createdAt: '2026-03-18T13:30:00+13:00',
          medicallyDependentCustomer: true,
          signals: {
            sftpBatchStatus,
            affectedIcpCount: 1,
            externalWaitReason: 'Awaiting Registry gateway retry window'
          }
        }),
        DEFAULT_SNAPSHOT_CLOCK_ISO
      );

      expect(result.ruleId, sftpBatchStatus).toBe('RULE-001');
      expect(result.basePriority, sftpBatchStatus).toBe('P2');
      expect(result.priority, sftpBatchStatus).toBe('P1');
      expect(result.escalation.tier, sftpBatchStatus).toBe('L3');
      expect(result.modifiersApplied.map((m) => m.id), sftpBatchStatus).toEqual(['MOD-MDC-01']);
      expect(result.sla.status, sftpBatchStatus).not.toBe('PAUSED_EXTERNAL');
      expect(result.sla.pauseReason, sftpBatchStatus).toBeNull();
    }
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

  it('keeps Rule Catalog default priority/tier metadata in sync with each rule’s minimal match', () => {
    // The smallest ticket that satisfies each rule (no escalating signals) must produce
    // exactly the defaultPriority / defaultEscalationTier shown in the Rule Catalog UI.
    const minimalMatches: Record<string, Partial<SupportTicket>> = {
      'RULE-001': { signals: { registryAckCode: 'SIM_E027_LOCK' } },
      'RULE-002': { signals: { switchStage: 'NT_SENT', switchAgeBusinessDays: 3 } },
      'RULE-003': { signals: { switchStage: 'CS_COMPLETED', switchReadVarianceKwh: 250 } },
      'RULE-004': { signals: { registerRolloverDetected: true } },
      'RULE-005': { signals: { duplicateBillingPeriod: true } },
      'RULE-006': { signals: { missingReadDays: 5, mepCommsStatus: 'NO_SIGNAL' } },
      'RULE-007': {
        meterType: 'NHH_LEGACY',
        signals: { consecutiveEstimatedBills: 3, meterAccessIssue: true }
      },
      'RULE-008': {
        signals: { hasDistributedGenSolar: true, exportRegisterPresent: true, exportTariffMapped: false }
      },
      'RULE-009': { signals: { paymentStatus: 'ALLOCATION_FAILED' } },
      'RULE-010': { signals: { portalErrorCode: 'MFA_LOCKOUT' } }
    };

    expect(Object.keys(minimalMatches).sort()).toEqual(TRIAGE_RULES.map((r) => r.id).sort());

    for (const rule of TRIAGE_RULES) {
      const result = classifyTicket(makeTicket(minimalMatches[rule.id]), DEFAULT_SNAPSHOT_CLOCK_ISO);
      expect(result.ruleId, rule.id).toBe(rule.id);
      expect(result.basePriority, `${rule.id} defaultPriority`).toBe(rule.defaultPriority);
      expect(result.escalation.tier, `${rule.id} defaultEscalationTier`).toBe(
        rule.defaultEscalationTier
      );
      expect(result.recommendedKbIds, `${rule.id} recommendedKbIds`).toEqual(rule.recommendedKbIds);
    }
  });

  it('RULE-003: a rejected AC below 200 kWh does not claim the variance threshold was met', () => {
    const result = classifyTicket(
      makeTicket({
        signals: { switchStage: 'CS_COMPLETED', switchReadVarianceKwh: 80, rrStatus: 'REJECTED_AC' }
      }),
      DEFAULT_SNAPSHOT_CLOCK_ISO
    );

    expect(result.ruleId).toBe('RULE-003');
    expect(result.matchedEvidence.some((e) => e.field === 'signals.switchReadVarianceKwh')).toBe(false);
    const rr = result.matchedEvidence.find((e) => e.field === 'signals.rrStatus');
    expect(rr?.observedValue).toBe('REJECTED_AC');
    expect(rr?.condition).toBe('== "REJECTED_AC"');
  });

  it('RULE-004: a rollover flag without a variance figure does not report a +0% spike', () => {
    const result = classifyTicket(
      makeTicket({ signals: { registerRolloverDetected: true } }),
      DEFAULT_SNAPSHOT_CLOCK_ISO
    );

    expect(result.ruleId).toBe('RULE-004');
    expect(result.rootCauseSummary).not.toContain('+0%');
    expect(result.rootCauseSummary).toContain('rollover');
  });

  it('RULE-001: a 3-ICP rejection names the ICP count and does not claim the P1 threshold', () => {
    const result = classifyTicket(
      makeTicket({ signals: { sftpBatchStatus: 'FAILED', affectedIcpCount: 3 } }),
      DEFAULT_SNAPSHOT_CLOCK_ISO
    );

    expect(result.ruleId).toBe('RULE-001');
    expect(result.priority).toBe('P2');
    expect(result.rootCauseSummary).not.toContain('Single-ICP');
    expect(result.rootCauseSummary).toContain('3 ICPs');
    const count = result.matchedEvidence.find((e) => e.field === 'signals.affectedIcpCount');
    expect(count?.condition).toContain('below P1 systemic threshold');
  });

  it('RULE-002: a blocking AN code alone (day 1) matches without claiming an age threshold', () => {
    const result = classifyTicket(
      makeTicket({
        signals: { switchStage: 'AN_RECEIVED', switchAgeBusinessDays: 1, anResponseCode: 'PD' }
      }),
      DEFAULT_SNAPSHOT_CLOCK_ISO
    );

    expect(result.ruleId).toBe('RULE-002');
    expect(result.priority).toBe('P3');
    expect(result.matchedEvidence.some((e) => e.field === 'signals.switchAgeBusinessDays')).toBe(false);
    expect(result.rootCauseSummary).toContain('blocked');
    expect(result.rootCauseSummary).not.toContain('overdue');

    // Same young switch without a blocking code is not a RULE-002 match.
    const noCode = classifyTicket(
      makeTicket({ signals: { switchStage: 'AN_RECEIVED', switchAgeBusinessDays: 1 } }),
      DEFAULT_SNAPSHOT_CLOCK_ISO
    );
    expect(noCode.ruleId).toBe('RULE-999');
  });

  it('RULE-002: disconnection risk raises a 3-day NT switch to base P2', () => {
    const result = classifyTicket(
      makeTicket({
        disconnectionRisk: true,
        signals: { switchStage: 'NT_SENT', switchAgeBusinessDays: 3 }
      }),
      DEFAULT_SNAPSHOT_CLOCK_ISO
    );

    expect(result.ruleId).toBe('RULE-002');
    expect(result.basePriority).toBe('P2');
    expect(result.priorityRationale).toContain('disconnection risk');
  });

  it('RULE-003: never reports 0 kWh when the variance is missing', () => {
    const result = classifyTicket(
      makeTicket({ signals: { switchStage: 'RR_SENT', rrStatus: 'REJECTED_AC' } }),
      DEFAULT_SNAPSHOT_CLOCK_ISO
    );

    expect(result.ruleId).toBe('RULE-003');
    const text = JSON.stringify([result.rootCauseSummary, result.matchedEvidence]);
    expect(text).not.toContain('0 kWh');
    expect(text).toContain('unquantified');
  });

  it.each([
    ['CS_COMPLETED', 'NONE', /submit/i],
    ['RR_SENT', undefined, /check.*AC/i],
    ['RR_SENT', 'NONE', /check.*AC/i],
    ['RR_SENT', 'PENDING_AC', /await/i],
    ['RR_SENT', 'REJECTED_AC', /dispute contact/i],
    ['RR_SENT', 'ACCEPTED_AC', /rebill/i]
  ] as const)('RULE-003: %s with RR status %s gives consistent handoff advice', (switchStage, rrStatus, action) => {
    const result = classifyTicket(makeTicket({
      signals: { switchStage, rrStatus, switchReadVarianceKwh: 250 }
    }));

    expect(result.ruleId).toBe('RULE-003');
    expect(result.rootCauseSummary).toMatch(action);
    expect(result.escalation.handoffChecklist.at(-1)).toMatch(action);
    if (switchStage === 'RR_SENT') {
      expect([result.rootCauseSummary, result.escalation.reason, ...result.escalation.handoffChecklist].join(' '))
        .not.toMatch(/transmit|requiring RR file submission|submit an RR/i);
    }
  });

  it('RULE-004: never reports a $0 invoice when the amount is missing', () => {
    const result = classifyTicket(
      makeTicket({ signals: { invoiceVariancePct: 200, affectedIcpCount: 3 } }),
      DEFAULT_SNAPSHOT_CLOCK_ISO
    );

    expect(result.ruleId).toBe('RULE-004');
    expect(JSON.stringify(result.matchedEvidence)).not.toContain('$0');
    expect(result.rootCauseSummary).toContain('200%');
    expect(result.rootCauseSummary).not.toMatch(/rollover|multiplier/i);
    expect(result.escalation.reason).not.toContain('Single-ICP');
    expect(result.escalation.handoffChecklist.join(' ')).not.toContain('Cancel erroneous invoice');
  });

  it('RULE-009: a parser fault on fewer than 5 ICPs is explained as P2 / L3, not a P3 single account', () => {
    const result = classifyTicket(
      makeTicket({ signals: { bankFileParserError: true, affectedIcpCount: 2 } }),
      DEFAULT_SNAPSHOT_CLOCK_ISO
    );

    expect(result.ruleId).toBe('RULE-009');
    expect(result.priority).toBe('P2');
    expect(result.escalation.tier).toBe('L3');
    expect(result.priorityRationale).not.toContain('P3');
    expect(result.priorityRationale).toContain('fewer than 5');
  });

  it('enforces deterministic rule precedence: RULE-001 (SFTP fault) beats RULE-002 (stuck NT switch)', () => {
    const dualSignal = makeTicket({
      signals: {
        sftpBatchStatus: 'FAILED',
        registryAckCode: 'SIM_E014_SCHEMA',
        switchStage: 'NT_SENT',
        switchAgeBusinessDays: 6
      }
    });

    const result = classifyTicket(dualSignal, DEFAULT_SNAPSHOT_CLOCK_ISO);
    expect(result.ruleId).toBe('RULE-001');
    expect(result.rulesEvaluatedCount).toBe(1);
  });
});
