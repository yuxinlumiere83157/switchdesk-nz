import { TRIAGE_RULES } from './rules';
import { DEFAULT_SNAPSHOT_CLOCK_ISO, evaluateSla, PRIORITY_RANK } from './sla';
import type {
  EvidenceItem,
  Priority,
  PriorityModifier,
  SupportTicket,
  TriagedTicket,
  TriageResult
} from './types';

function upgradePriority(current: Priority, target: Priority): Priority {
  return PRIORITY_RANK[target] < PRIORITY_RANK[current] ? target : current;
}

/**
 * Applies cross-cutting deterministic NZ regulatory and operational safety overrides
 * after a root-cause rule matches.
 */
function applyPriorityModifiers(
  ticket: SupportTicket,
  basePriority: Priority
): { finalPriority: Priority; modifiers: PriorityModifier[] } {
  let finalPriority: Priority = basePriority;
  const modifiers: PriorityModifier[] = [];

  // MOD-MDC-01: Operational safety override inspired by the precautionary approach
  // in Part 11A (Consumer Care Obligations) of the Electricity Industry Participation Code 2010.
  // Elevating to P1 and disabling SLA pause are this workbench's own design choices.
  const mdcHighRiskContext =
    ticket.disconnectionRisk ||
    ticket.signals.dunningNoticeActive ||
    ticket.signals.switchStage === 'NT_SENT' ||
    ticket.signals.switchStage === 'AN_RECEIVED' ||
    // Same gateway-fault predicate as RULE-001: a stalled batch blocks the MDC's switch
    // file just as a failed one does.
    ticket.signals.sftpBatchStatus === 'FAILED' ||
    ticket.signals.sftpBatchStatus === 'STALLED';

  if (ticket.medicallyDependentCustomer && mdcHighRiskContext && finalPriority !== 'P1') {
    const next = upgradePriority(finalPriority, 'P1');
    modifiers.push({
      id: 'MOD-MDC-01',
      label: 'Medically Dependent Customer (MDC) Safety Override',
      fromPriority: finalPriority,
      toPriority: next,
      reason:
        'Workbench policy inspired by Part 11A Consumer Care Obligations (precautionary MDC protection): active switching, a failed or stalled Registry SFTP batch, dunning, or disconnection risk on an MDC ICP elevates priority to P1 and disables external SLA pause.'
    });
    finalPriority = next;
  }

  // MOD-DISC-02: Disconnection risk on a non-MDC account elevates P3/P4 to P2.
  if (
    !ticket.medicallyDependentCustomer &&
    ticket.disconnectionRisk &&
    PRIORITY_RANK[finalPriority] > PRIORITY_RANK.P2
  ) {
    const next = upgradePriority(finalPriority, 'P2');
    modifiers.push({
      id: 'MOD-DISC-02',
      label: 'Active Disconnection Risk Elevation',
      fromPriority: finalPriority,
      toPriority: next,
      reason:
        'Pending disconnection risk elevates standard issues to P2 High so supply continuity is protected before cut-off.'
    });
    finalPriority = next;
  }

  return { finalPriority, modifiers };
}

function collectFallbackEvidence(ticket: SupportTicket): EvidenceItem[] {
  const s = ticket.signals;
  const clues: EvidenceItem[] = [];

  if (s.switchStage && s.switchStage !== 'NONE') {
    clues.push({
      field: 'signals.switchStage',
      observedValue: `${s.switchStage} (${s.switchAgeBusinessDays ?? 0} BD)`,
      condition: 'Below automated rule breach threshold',
      explanation: 'Switch activity recorded, but age/codes have not crossed Schedule 11.3 breach criteria.'
    });
  }
  if (typeof s.missingReadDays === 'number' && s.missingReadDays > 0) {
    clues.push({
      field: 'signals.missingReadDays',
      observedValue: `${s.missingReadDays} days (${s.mepCommsStatus ?? 'UNKNOWN'})`,
      condition: 'Below >= 5 days + unhealthy comms rule',
      explanation: 'Partial read delay observed; verify whether delayed MEP/MDM read file arrives in next overnight batch.'
    });
  }
  if (typeof s.invoiceVariancePct === 'number' && s.invoiceVariancePct > 0) {
    clues.push({
      field: 'signals.invoiceVariancePct',
      observedValue: `${s.invoiceVariancePct}%`,
      condition: 'Below >= 200% anomaly threshold',
      explanation: 'Moderate bill change; could reflect seasonal winter usage rather than billing defect.'
    });
  }

  if (clues.length === 0) {
    clues.push({
      field: 'signals.*',
      observedValue: 'No automated threshold triggered',
      condition: 'Fallback RULE-999',
      explanation:
        'Structured telemetry did not match any deterministic fault signature; requires manual L2 log inspection.'
    });
  }

  return clues;
}

export function classifyTicket(
  ticket: SupportTicket,
  nowIso: string = DEFAULT_SNAPSHOT_CLOCK_ISO
): TriageResult {
  const orderedRules = [...TRIAGE_RULES].sort((a, b) => a.order - b.order);
  let evaluated = 0;

  for (const rule of orderedRules) {
    evaluated += 1;
    const match = rule.evaluate(ticket);
    if (match) {
      const { finalPriority, modifiers } = applyPriorityModifiers(ticket, match.basePriority);
      const sla = evaluateSla(
        ticket.createdAt,
        finalPriority,
        nowIso,
        ticket.signals.externalWaitReason ?? null
      );

      // If MDC override triggered on an L1-routed ticket, ensure L2 owns active oversight
      const escalation =
        modifiers.some((m) => m.id === 'MOD-MDC-01') && match.escalation.tier === 'L1'
          ? {
              ...match.escalation,
              tier: 'L2' as const,
              targetTeam: 'L2 Priority Care & Duty Escalation',
              reason: `Escalated from L1 to L2 due to MOD-MDC-01 safety override. (${match.escalation.reason})`
            }
          : match.escalation;

      return {
        ticketId: ticket.id,
        ruleId: rule.id,
        ruleName: rule.name,
        category: rule.category,
        rootCauseSummary: match.rootCauseSummary,
        basePriority: match.basePriority,
        priority: finalPriority,
        priorityRationale:
          modifiers.length > 0
            ? `${match.priorityRationale} Overridden to ${finalPriority} by ${modifiers.map((m) => m.id).join(', ')}.`
            : match.priorityRationale,
        modifiersApplied: modifiers,
        matchedEvidence: match.matchedEvidence,
        rulesEvaluatedCount: evaluated,
        escalation,
        recommendedKbIds: match.recommendedKbIds,
        sla
      };
    }
  }

  // Deterministic fallback rule RULE-999: never hallucinate or guess a root cause.
  const basePriority: Priority = 'P3';
  const { finalPriority, modifiers } = applyPriorityModifiers(ticket, basePriority);
  const sla = evaluateSla(
    ticket.createdAt,
    finalPriority,
    nowIso,
    ticket.signals.externalWaitReason ?? null
  );

  return {
    ticketId: ticket.id,
    ruleId: 'RULE-999',
    ruleName: 'Unclassified — Manual L2 Investigation Required',
    category: 'UNCLASSIFIED',
    rootCauseSummary:
      'No deterministic rule matched all required evidence thresholds; routed for manual L2 log & Registry review.',
    basePriority,
    priority: finalPriority,
    priorityRationale:
      modifiers.length > 0
        ? `Default manual triage priority (P3) overridden to ${finalPriority} by ${modifiers.map((m) => m.id).join(', ')}.`
        : 'Default P3 Medium SLA assigned for unclassified tickets pending L2 triage.',
    modifiersApplied: modifiers,
    matchedEvidence: collectFallbackEvidence(ticket),
    rulesEvaluatedCount: evaluated,
    escalation: {
      tier: 'L2',
      targetTeam: 'L2 General Application Support Triage',
      reason:
        'Structured signals are ambiguous or below automated thresholds; analyst must inspect raw application logs before escalating.',
      handoffChecklist: [
        'Inspect CRM timeline, Registry ICP events, and MDM read log for missing context',
        'Verify whether a new recurring failure mode warrants a new deterministic rule',
        'Update ticket telemetry fields and re-classify or assign to specialist queue'
      ]
    },
    recommendedKbIds: ['KB-101', 'KB-105'],
    sla
  };
}

export function triageQueue(
  tickets: SupportTicket[],
  nowIso: string = DEFAULT_SNAPSHOT_CLOCK_ISO
): TriagedTicket[] {
  return tickets.map((ticket) => ({
    ticket,
    triage: classifyTicket(ticket, nowIso)
  }));
}
