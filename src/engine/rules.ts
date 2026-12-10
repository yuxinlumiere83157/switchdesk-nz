import type { EvidenceItem, Priority, RuleDefinition, SupportTicket } from './types';

function ev(
  field: string,
  observedValue: unknown,
  condition: string,
  explanation: string
): EvidenceItem {
  return {
    field,
    observedValue: String(observedValue),
    condition,
    explanation
  };
}

/**
 * Ordered list of deterministic L2 support classification rules for Rimu Energy (Fictional).
 * Rules are evaluated strictly in ascending `order` (highest specificity / systemic risk first).
 * Every rule is pure, explainable, and free of non-deterministic model calls.
 */
export const TRIAGE_RULES: RuleDefinition[] = [
  {
    id: 'RULE-001',
    name: 'Registry SFTP Batch Failure / Rejected Switch File',
    category: 'REGISTRY_INTEGRATION',
    order: 10,
    description:
      'Detects failed or stalled SFTP switch file transfers and Registry acknowledgement rejections (schema errors, participant locks, or expired SFTP credentials).',
    conditionSummary:
      'sftpBatchStatus in [FAILED, STALLED] OR registryAckCode present',
    defaultPriority: 'P2',
    defaultEscalationTier: 'L3',
    recommendedKbIds: ['KB-102', 'KB-101'],
    evaluate: (ticket: SupportTicket) => {
      const s = ticket.signals;
      const hasSftpFailure = s.sftpBatchStatus === 'FAILED' || s.sftpBatchStatus === 'STALLED';
      const hasAckError = Boolean(s.registryAckCode);

      if (!hasSftpFailure && !hasAckError) {
        return null;
      }

      const evidence: EvidenceItem[] = [];
      if (hasSftpFailure) {
        evidence.push(
          ev(
            'signals.sftpBatchStatus',
            s.sftpBatchStatus,
            'in ["FAILED", "STALLED"]',
            'Outbound/inbound Registry SFTP gateway batch did not complete cleanly.'
          )
        );
      }
      if (hasAckError) {
        evidence.push(
          ev(
            'signals.registryAckCode',
            s.registryAckCode,
            'non-empty error code',
            'Electricity Registry returned a file-level or record-level rejection code.'
          )
        );
      }

      const affectedCount = s.affectedIcpCount ?? 1;
      const isSystemic = affectedCount >= 5 || s.registryAckCode === 'SIM_E041_AUTH';
      if (affectedCount > 1) {
        evidence.push(
          ev(
            'signals.affectedIcpCount',
            affectedCount,
            affectedCount >= 5 ? '>= 5 (P1 systemic threshold met)' : '< 5 (below P1 systemic threshold)',
            `Batch fault affects ${affectedCount} synthetic ICPs in the same queue.`
          )
        );
      }

      const faultLabel = s.registryAckCode ?? s.sftpBatchStatus;
      const basePriority: Priority = isSystemic ? 'P1' : 'P2';
      return {
        rootCauseSummary: isSystemic
          ? `Systemic Registry SFTP gateway fault (${faultLabel}) blocking ${affectedCount} ICP switch files.`
          : affectedCount > 1
            ? `Registry file rejection (${faultLabel}) halting automated switch progression for ${affectedCount} ICPs.`
            : `Single-ICP Registry file rejection (${faultLabel}) halting automated switch progression.`,
        basePriority,
        priorityRationale: isSystemic
          ? 'Five or more ICPs or shared SFTP auth credentials blocked; triggers P1 systemic incident SLA.'
          : 'Switch file rejected at simulated Registry interface (fewer than 5 ICPs); requires P2 intervention to investigate before Schedule 11.3 timeframes elapse.',
        matchedEvidence: evidence,
        escalation: {
          tier: 'L3',
          targetTeam: 'L3 Integration Engineering (Registry Gateway)',
          reason:
            'SFTP transport, credential rotation, or outbound file schema generation sits outside L2 UI tooling.',
          handoffChecklist: [
            'Attach rejected NT/AN/CS batch filename and Registry ACK payload',
            'Verify whether SFTP dead-letter queue is growing over last 30 minutes',
            'List all affected ICPs and note any Medically Dependent Customers (MDC)',
            'Confirm last successful Registry heartbeat timestamp'
          ]
        },
        recommendedKbIds: ['KB-102', 'KB-101']
      };
    }
  },
  {
    id: 'RULE-002',
    name: 'ICP Switch Stuck Past Schedule 11.3 Window',
    category: 'ICP_SWITCHING',
    order: 20,
    description:
      'Identifies customer switches stalled at NT_SENT (>= 3 business days without AN) or AN_RECEIVED (>= 10 business days without CS, or blocked by losing trader advisory code).',
    conditionSummary:
      '(switchStage == NT_SENT && age >= 3 BD) OR (switchStage == AN_RECEIVED && (age >= 10 BD || anResponseCode in [PD, OC, MU]))',
    defaultPriority: 'P3',
    defaultEscalationTier: 'L2',
    recommendedKbIds: ['KB-101'],
    evaluate: (ticket: SupportTicket) => {
      const s = ticket.signals;
      const age = s.switchAgeBusinessDays ?? 0;
      const ntOverdue = s.switchStage === 'NT_SENT' && age >= 3;
      const anOverdue = s.switchStage === 'AN_RECEIVED' && age >= 10;
      const anBlockedCode =
        s.switchStage === 'AN_RECEIVED' &&
        Boolean(s.anResponseCode && ['PD', 'OC', 'MU'].includes(s.anResponseCode));

      if (!ntOverdue && !anOverdue && !anBlockedCode) {
        return null;
      }

      const evidence: EvidenceItem[] = [
        ev(
          'signals.switchStage',
          s.switchStage,
          'in ["NT_SENT", "AN_RECEIVED"]',
          'Switch has not reached CS_COMPLETED status in the Registry.'
        )
      ];

      // Only claim an age threshold when it was actually crossed; a blocking AN code
      // can trigger this rule on its own for a young switch.
      if (ntOverdue || anOverdue) {
        evidence.push(
          ev(
            'signals.switchAgeBusinessDays',
            age,
            ntOverdue ? '>= 3 business days' : '>= 10 business days',
            `Switch has remained open for ${age} business days against Schedule 11.3 turnaround windows.`
          )
        );
      }

      if (s.anResponseCode) {
        evidence.push(
          ev(
            'signals.anResponseCode',
            s.anResponseCode,
            anBlockedCode ? 'in ["PD", "OC", "MU"] (blocking advisory code)' : 'advisory code recorded',
            `Losing trader (${ticket.losingTraderCode ?? 'UNKNOWN'}) returned AN response code ${s.anResponseCode} after ${age} business days.`
          )
        );
      }

      const ageEscalation = age >= 12;
      const basePriority: Priority = ageEscalation || ticket.disconnectionRisk ? 'P2' : 'P3';

      const rootCauseSummary = ntOverdue
        ? `Losing trader (${ticket.losingTraderCode ?? 'N/A'}) has not returned AN advice notice after ${age} business days.`
        : anOverdue
          ? `Switch stalled post-AN (${s.anResponseCode ?? 'no CS'}) for ${age} business days; completion file (CS) overdue.`
          : `Switch blocked by losing trader AN advisory code ${s.anResponseCode} after ${age} business days; CS cannot proceed until the code is resolved.`;

      const priorityRationale = ageEscalation
        ? 'Switch exceeds this workbench’s 12-business-day L2 escalation threshold; elevated to P2.'
        : ticket.disconnectionRisk
          ? 'Open switch on an account with disconnection risk; elevated to P2.'
          : anBlockedCode && !ntOverdue && !anOverdue
            ? 'Blocking AN advisory code requires L2 follow-up with the losing trader (P3).'
            : 'Switch exceeds this workbench’s simplified Schedule 11.3 follow-up threshold and requires L2 chase.';

      return {
        rootCauseSummary,
        basePriority,
        priorityRationale,
        matchedEvidence: evidence,
        escalation: {
          tier: 'L2',
          targetTeam: 'L2 Registry & Switching Operations',
          reason:
            'Requires L2 Registry portal inspection, losing trader escalation notice, or NW withdrawal coordination.',
          handoffChecklist: [
            'Check Registry ICP event history for duplicate NT or pending NW files',
            'Confirm losing trader participant code and send formal Schedule 11.3 chase email',
            'Verify customer move-in date and confirm whether interim billing hold is needed',
            'Document external wait reason if awaiting losing trader CS file'
          ]
        },
        recommendedKbIds: ['KB-101']
      };
    }
  },
  {
    id: 'RULE-003',
    name: 'Switch Read Dispute — RR/AC Renegotiation Mismatch',
    category: 'ICP_SWITCHING',
    order: 30,
    description:
      'Flags completed switches (CS_COMPLETED or RR_SENT) where either the opening/closing meter read variance is >= 200 kWh (inspired by Schedule 11.3 read-dispute threshold) or the losing trader has rejected an RR (Replacement Reading) via AC. Either trigger alone is enough.',
    conditionSummary:
      'switchStage in [CS_COMPLETED, RR_SENT] && (switchReadVarianceKwh >= 200 || rrStatus == REJECTED_AC)',
    defaultPriority: 'P3',
    defaultEscalationTier: 'L2',
    recommendedKbIds: ['KB-103', 'KB-101'],
    evaluate: (ticket: SupportTicket) => {
      const s = ticket.signals;
      const validStage = s.switchStage === 'CS_COMPLETED' || s.switchStage === 'RR_SENT';
      const variance = s.switchReadVarianceKwh ?? 0;
      const rrRejected = s.rrStatus === 'REJECTED_AC';

      if (!validStage || (variance < 200 && !rrRejected)) {
        return null;
      }

      const evidence: EvidenceItem[] = [
        ev(
          'signals.switchStage',
          s.switchStage,
          'in ["CS_COMPLETED", "RR_SENT"]',
          'ICP switch is complete and subject to post-switch read reconciliation.'
        )
      ];

      // Only claim the variance threshold when it was actually met; a rejected AC
      // can trigger this rule on its own with a sub-threshold variance.
      if (variance >= 200) {
        evidence.push(
          ev(
            'signals.switchReadVarianceKwh',
            `${variance} kWh`,
            '>= 200 kWh threshold',
            'Material variance between losing trader CS closing read and verified opening read.'
          )
        );
      }

      // Never fabricate a 0 kWh figure when the variance was not supplied.
      const varianceText =
        typeof s.switchReadVarianceKwh === 'number' ? `${s.switchReadVarianceKwh} kWh` : 'unquantified';

      if (rrRejected) {
        evidence.push(
          ev(
            'signals.rrStatus',
            s.rrStatus,
            '== "REJECTED_AC"',
            `Losing trader rejected the Replacement Reading (RR) via AC; read variance (${varianceText}) remains disputed.`
          )
        );
      } else if (s.rrStatus && s.rrStatus !== 'NONE') {
        evidence.push(
          ev(
            'signals.rrStatus',
            s.rrStatus,
            'RR workflow state',
            `Replacement Reading (RR) workflow currently in state ${s.rrStatus}.`
          )
        );
      }

      const highValue = (s.invoiceAmountNzd ?? 0) >= 500 || variance >= 1000;
      const basePriority: Priority = highValue ? 'P2' : 'P3';

      let nextStep: string;
      switch (s.rrStatus) {
        case 'ACCEPTED_AC':
          nextStep = 'Use the accepted RR to update the opening read and rebill the account.';
          break;
        case 'REJECTED_AC':
          nextStep = 'Escalate the rejected RR to the losing trader dispute contact with supporting reads.';
          break;
        case 'PENDING_AC':
          nextStep = 'Await the losing trader AC and track the five-business-day response window.';
          break;
        default:
          nextStep = s.switchStage === 'RR_SENT'
            ? 'Check the Registry for the AC response to the RR already sent.'
            : 'Submit an RR with the validated opening read.';
      }

      return {
        rootCauseSummary: `Post-switch read variance (${varianceText}). ${nextStep}`,
        basePriority,
        priorityRationale: highValue
          ? 'High-value billing impact (>= $500 NZD or >= 1,000 kWh variance); elevated to P2.'
          : 'Standard post-switch read renegotiation within RR window.',
        matchedEvidence: evidence,
        escalation: {
          tier: 'L2',
          targetTeam: 'L2 Switching & Billing Reconciliation',
          reason:
            'L2 reconciles the switch reads and coordinates any billing adjustment with the losing trader.',
          handoffChecklist: [
            'Compare CS closing read against first actual MEP or customer photo read',
            'Calculate daily average kWh burn to validate proposed RR figure',
            'Review collection holds on the disputed amount before adjusting the account',
            nextStep
          ]
        },
        recommendedKbIds: ['KB-103', 'KB-101']
      };
    }
  },
  {
    id: 'RULE-004',
    name: 'Billing Anomaly — Register Rollover or Multiplier Spike',
    category: 'BILLING_RATING',
    order: 40,
    description:
      'Catches billing anomalies from any one of three independent triggers: a meter register rollover flag, a CT/register multiplier mismatch flag, or an invoice spike of >= 200% above baseline.',
    conditionSummary:
      '(registerRolloverDetected == true || multiplierMismatch == true) || invoiceVariancePct >= 200',
    defaultPriority: 'P2',
    defaultEscalationTier: 'L2',
    recommendedKbIds: ['KB-105'],
    evaluate: (ticket: SupportTicket) => {
      const s = ticket.signals;
      const hasRollover = Boolean(s.registerRolloverDetected);
      const hasMultiplier = Boolean(s.multiplierMismatch);
      const variancePct = s.invoiceVariancePct ?? 0;

      if (!hasRollover && !hasMultiplier && variancePct < 200) {
        return null;
      }

      const evidence: EvidenceItem[] = [];
      if (hasRollover) {
        evidence.push(
          ev(
            'signals.registerRolloverDetected',
            true,
            '== true',
            'Meter dial rollover (e.g. 99999 -> 00042) misread as negative or massive positive delta.'
          )
        );
      }
      if (hasMultiplier) {
        evidence.push(
          ev(
            'signals.multiplierMismatch',
            true,
            '== true',
            'Billing register multiplier differs from Registry MEP metering configuration.'
          )
        );
      }
      if (variancePct >= 200) {
        evidence.push(
          ev(
            'signals.invoiceVariancePct',
            `${variancePct}%`,
            '>= 200% above 3-month baseline',
            typeof s.invoiceAmountNzd === 'number'
              ? `Invoice amount ($${s.invoiceAmountNzd} NZD) exceeds normal consumption envelope.`
              : 'Invoice exceeds normal consumption envelope (invoice amount not supplied).'
          )
        );
      }

      const imminentHighDebit =
        Boolean(s.directDebitDueWithin24h) && (s.invoiceAmountNzd ?? 0) >= 1000;
      if (imminentHighDebit) {
        evidence.push(
          ev(
            'signals.directDebitDueWithin24h',
            true,
            'true with invoice >= $1,000 NZD',
            'Auto-debit scheduled within 24 hours; immediate payment hold required to prevent financial harm.'
          )
        );
      }

      const isRatingEngineDefect = hasMultiplier && (s.affectedIcpCount ?? 1) >= 3;
      const basePriority: Priority = imminentHighDebit || isRatingEngineDefect ? 'P1' : 'P2';

      const confirmedMeterFault = hasRollover || hasMultiplier;
      const varianceDetail = variancePct > 0 ? ` (+${variancePct}%)` : '';
      let summary = `Invoice variance${varianceDetail} against baseline; billing cause requires investigation.`;
      if (hasMultiplier) {
        summary = `Billing register multiplier differs from Registry MEP metadata${varianceDetail}.`;
      } else if (hasRollover) {
        summary = `Meter register rollover detected on customer bill${varianceDetail}.`;
      }

      return {
        rootCauseSummary: summary,
        basePriority,
        priorityRationale: imminentHighDebit
          ? 'Imminent direct debit >= $1,000 NZD within 24h requires P1 urgent payment suppression.'
          : isRatingEngineDefect
            ? 'Multi-ICP rating multiplier defect requires P1 L3 billing engineering intervention.'
            : 'Billing anomaly requires P2 review before the invoice due date.',
        matchedEvidence: evidence,
        escalation: isRatingEngineDefect
          ? {
              tier: 'L3',
              targetTeam: 'L3 Billing & Rating Engine Engineering',
              reason:
                'Tariff/multiplier sync defect impacts multiple ICPs and requires batch rating table patch.',
              handoffChecklist: [
                'Place affected customer invoices on immediate direct debit hold',
                'Export Registry MEP channel multiplier vs billing DB multiplier diff',
                'Provide sample invoice IDs and affected ICP list to L3 Billing',
                'Prepare batch credit & rebill validation criteria'
              ]
            }
          : {
              tier: 'L2',
              targetTeam: 'L2 Billing Exceptions & Revenue Assurance',
              reason:
                'L2 Billing reviews meter evidence and verifies whether the invoice needs adjustment.',
              handoffChecklist: [
                'Suppress pending Direct Debit / dunning workflow immediately',
                'Verify physical register dials & multiplier against Registry MEP record',
                confirmedMeterFault
                  ? 'Confirm the billing impact, correct any erroneous invoice, and verify the rebill'
                  : 'Compare billed usage with validated reads and confirm a billing error before any rebill',
                'Notify L1 and the customer of the verified balance'
              ]
            },
        recommendedKbIds: ['KB-105']
      };
    }
  },
  {
    id: 'RULE-005',
    name: 'Billing Anomaly — Duplicate Charge / Overlapping Bill Period',
    category: 'BILLING_RATING',
    order: 50,
    description:
      'Detects overlapping billing start/end dates or duplicate daily fixed charges following a tariff change, meter swap, or switch withdrawal reversal.',
    conditionSummary: 'duplicateBillingPeriod == true',
    defaultPriority: 'P3',
    defaultEscalationTier: 'L2',
    recommendedKbIds: ['KB-105'],
    evaluate: (ticket: SupportTicket) => {
      const s = ticket.signals;
      if (!s.duplicateBillingPeriod) {
        return null;
      }

      const evidence: EvidenceItem[] = [
        ev(
          'signals.duplicateBillingPeriod',
          true,
          '== true',
          'Two active invoices share overlapping service dates on the same ICP.'
        )
      ];

      if (s.directDebitDueWithin24h) {
        evidence.push(
          ev(
            'signals.directDebitDueWithin24h',
            true,
            '== true',
            'Duplicate charge scheduled for direct debit within 24 hours.'
          )
        );
      }

      const basePriority: Priority = s.directDebitDueWithin24h ? 'P2' : 'P3';

      return {
        rootCauseSummary:
          'Overlapping invoice date range generated duplicate daily fixed/usage charges on ICP.',
        basePriority,
        priorityRationale: s.directDebitDueWithin24h
          ? 'Upcoming direct debit requires P2 priority to suppress duplicate collection.'
          : 'Requires P3 invoice reversal and single clean rebill.',
        matchedEvidence: evidence,
        escalation: {
          tier: 'L2',
          targetTeam: 'L2 Billing Exceptions & Revenue Assurance',
          reason:
            'L2 must audit invoice period boundaries, reverse the overlapping invoice, and verify tariff effective dates.',
          handoffChecklist: [
            'Pull last 3 invoice headers and highlight overlapping service dates',
            'Hold pending direct debit if duplicate invoice is unpaid',
            'Issue credit note for overlapping period and regenerate clean invoice',
            'Check whether a recent NW withdrawal or tariff effective-date edit caused overlap'
          ]
        },
        recommendedKbIds: ['KB-105']
      };
    }
  },
  {
    id: 'RULE-006',
    name: 'Missing AMI / HHR Interval Reads — MEP Comms Fault',
    category: 'METERING_READS',
    order: 60,
    description:
      'Identifies smart meters (AMI/HHR) with missing interval reads (>= 5 days) linked to MEP communications loss, cellular blackspot, or modem fault.',
    conditionSummary:
      'meterType in [AMI_HHR, AMI_NHH] && missingReadDays >= 5 && mepCommsStatus in [NO_SIGNAL, INTERMITTENT, MODEM_FAULT]',
    defaultPriority: 'P3',
    defaultEscalationTier: 'L2',
    recommendedKbIds: ['KB-104'],
    evaluate: (ticket: SupportTicket) => {
      const s = ticket.signals;
      const isSmartMeter = ticket.meterType === 'AMI_HHR' || ticket.meterType === 'AMI_NHH';
      const missingDays = s.missingReadDays ?? 0;
      const commsUnhealthy = Boolean(s.mepCommsStatus && s.mepCommsStatus !== 'HEALTHY');

      if (!isSmartMeter || missingDays < 5 || !commsUnhealthy) {
        return null;
      }

      const evidence: EvidenceItem[] = [
        ev(
          'ticket.meterType',
          ticket.meterType,
          'in ["AMI_HHR", "AMI_NHH"]',
          'ICP is provisioned with an automated AMI/smart meter managed by MEP.'
        ),
        ev(
          'signals.missingReadDays',
          `${missingDays} days`,
          '>= 5 consecutive days',
          `Zero validated MEP/MDM interval read files received for ${missingDays} days.`
        ),
        ev(
          'signals.mepCommsStatus',
          s.mepCommsStatus,
          'in ["NO_SIGNAL", "INTERMITTENT", "MODEM_FAULT"]',
          `MEP (${ticket.mepCode}) telemetry reports comms fault state: ${s.mepCommsStatus}.`
        )
      ];

      const severeGap = missingDays >= 14 || ticket.customerSegment === 'Commercial';
      const basePriority: Priority = severeGap ? 'P2' : 'P3';

      return {
        rootCauseSummary: `Smart meter comms outage (${s.mepCommsStatus}) with MEP ${ticket.mepCode}; ${missingDays} days of missing interval reads.`,
        basePriority,
        priorityRationale: severeGap
          ? 'Missing read window >= 14 days or Commercial ICP jeopardises monthly billing and reconciliation.'
          : 'AMI comms dropout requires MEP service request before next billing cycle.',
        matchedEvidence: evidence,
        escalation: {
          tier: 'L2',
          targetTeam: `L2 Metering Operations -> MEP ${ticket.mepCode} Service Desk`,
          reason:
            'L2 must verify MDM ingestion logs first, then lodge a formal MEP field/comms investigation request.',
          handoffChecklist: [
            'Verify MDM SFTP inbox has no quarantined/unparsed files from MEP',
            'Check whether neighbouring ICPs on same distributor feeder share outage',
            'Raise MEP comms fault service request with last-good-read timestamp',
            'Log external wait reason if awaiting MEP technician site visit'
          ]
        },
        recommendedKbIds: ['KB-104']
      };
    }
  },
  {
    id: 'RULE-007',
    name: 'Stale Estimated Reads — Physical Access Issue on Legacy NHH Meter',
    category: 'METERING_READS',
    order: 70,
    description:
      'Routes legacy non-half-hour (NHH) meters with repeated estimated bills due to locked gates, dogs, or obstructed meter boxes back to L1 Customer Care for access coordination.',
    conditionSummary:
      'meterType == NHH_LEGACY && consecutiveEstimatedBills >= 3 && meterAccessIssue == true',
    defaultPriority: 'P4',
    defaultEscalationTier: 'L1',
    recommendedKbIds: ['KB-104'],
    evaluate: (ticket: SupportTicket) => {
      const s = ticket.signals;
      const estimates = s.consecutiveEstimatedBills ?? 0;

      if (ticket.meterType !== 'NHH_LEGACY' || estimates < 3 || !s.meterAccessIssue) {
        return null;
      }

      const evidence: EvidenceItem[] = [
        ev(
          'ticket.meterType',
          ticket.meterType,
          '== "NHH_LEGACY"',
          'Legacy manual-read meter requires physical reader visit or customer self-read.'
        ),
        ev(
          'signals.consecutiveEstimatedBills',
          estimates,
          '>= 3 consecutive bills',
          `Account has received ${estimates} consecutive estimated invoices.`
        ),
        ev(
          'signals.meterAccessIssue',
          true,
          '== true',
          'Field reader notes indicate physical access obstruction (no system defect).'
        )
      ];

      const basePriority: Priority = estimates >= 6 ? 'P3' : 'P4';

      return {
        rootCauseSummary: `No platform fault: legacy NHH meter has ${estimates} consecutive estimates due to physical site access barrier.`,
        basePriority,
        priorityRationale:
          estimates >= 6
            ? 'Extended estimation streak (>= 6 cycles) increases catch-up bill shock risk; set to P3.'
            : 'Routine customer access / self-read follow-up handled by L1 Customer Care (P4).',
        matchedEvidence: evidence,
        escalation: {
          tier: 'L1',
          targetTeam: 'L1 Customer Care (Self-Read & Access Coordination)',
          reason:
            'Confirmed non-technical access issue; L1 can collect a photo read and update site access notes without L2 intervention.',
          handoffChecklist: [
            'Send customer photo-read submission link via email/SMS',
            'Update property access instructions (gate code / dog warning / appointment)',
            'Offer optional AMI smart meter upgrade referral if eligible'
          ]
        },
        recommendedKbIds: ['KB-104']
      };
    }
  },
  {
    id: 'RULE-008',
    name: 'Solar / Distributed Generation Export Tariff Unmapped',
    category: 'SOLAR_DG_TARIFF',
    order: 80,
    description:
      'Detects solar/DG ICPs where Registry confirms an active export register (I-flow) but the retail billing plan lacks an export buy-back tariff mapping.',
    conditionSummary:
      'hasDistributedGenSolar == true && exportRegisterPresent == true && exportTariffMapped == false',
    defaultPriority: 'P3',
    defaultEscalationTier: 'L2',
    recommendedKbIds: ['KB-106'],
    evaluate: (ticket: SupportTicket) => {
      const s = ticket.signals;
      if (
        !s.hasDistributedGenSolar ||
        !s.exportRegisterPresent ||
        s.exportTariffMapped !== false
      ) {
        return null;
      }

      const evidence: EvidenceItem[] = [
        ev(
          'signals.hasDistributedGenSolar',
          true,
          '== true',
          'Customer ICP has active Distributed Generation (solar PV) on Registry.'
        ),
        ev(
          'signals.exportRegisterPresent',
          true,
          '== true',
          'MEP meter configuration includes an active export (injection) register.'
        ),
        ev(
          'signals.exportTariffMapped',
          false,
          '== false',
          'Billing tariff plan has no export buy-back rate mapped to the injection channel.'
        )
      ];

      return {
        rootCauseSummary:
          'Active solar export register present on Registry/MEP, but billing plan is missing buy-back tariff mapping.',
        basePriority: 'P3',
        priorityRationale:
          'Customer is not receiving solar export credits; requires P3 tariff backfill and credit adjustment.',
        matchedEvidence: evidence,
        escalation: {
          tier: 'L2',
          targetTeam: 'L2 Implementation & Tariff Configuration',
          reason:
            'Requires L2 tariff mapping update effective from DG commissioning/switch date plus retrospective export credit calculation.',
          handoffChecklist: [
            'Confirm export register serial & channel code in Registry metering tab',
            'Attach solar buy-back rate plan effective from switch/commissioning date',
            'Calculate missed export kWh from MDM interval history and apply bill credit',
            'Verify next draft invoice displays Export Credit line item'
          ]
        },
        recommendedKbIds: ['KB-106']
      };
    }
  },
  {
    id: 'RULE-009',
    name: 'Direct Debit / Payment Allocation Failure',
    category: 'PAYMENTS_RECONCILIATION',
    order: 90,
    description:
      'Catches failed bank file allocations, dishonoured direct debits triggering premature dunning notices, or payment gateway bank-file parser errors.',
    conditionSummary:
      'paymentStatus in [ALLOCATION_FAILED, DISHONOURED] || bankFileParserError == true',
    defaultPriority: 'P3',
    defaultEscalationTier: 'L2',
    recommendedKbIds: ['KB-105'],
    evaluate: (ticket: SupportTicket) => {
      const s = ticket.signals;
      const paymentFailed =
        s.paymentStatus === 'ALLOCATION_FAILED' || s.paymentStatus === 'DISHONOURED';
      const parserError = Boolean(s.bankFileParserError);

      if (!paymentFailed && !parserError) {
        return null;
      }

      const evidence: EvidenceItem[] = [];
      if (paymentFailed) {
        evidence.push(
          ev(
            'signals.paymentStatus',
            s.paymentStatus,
            'in ["ALLOCATION_FAILED", "DISHONOURED"]',
            'Customer payment failed to post cleanly to account ledger.'
          )
        );
      }
      if (parserError) {
        evidence.push(
          ev(
            'signals.bankFileParserError',
            true,
            '== true',
            'Overnight NZ bank reconciliation file parser raised a batch exception.'
          )
        );
      }
      if (s.dunningNoticeActive) {
        evidence.push(
          ev(
            'signals.dunningNoticeActive',
            true,
            '== true',
            'Automated overdue/disconnection warning workflow triggered despite payment attempt.'
          )
        );
      }

      const isParserOutage = parserError && (s.affectedIcpCount ?? 1) >= 5;
      const basePriority: Priority = isParserOutage
        ? 'P1'
        : s.dunningNoticeActive || parserError
          ? 'P2'
          : 'P3';

      return {
        rootCauseSummary: parserError
          ? 'Overnight bank settlement file parser failure left customer payments unallocated.'
          : `Payment ledger status ${s.paymentStatus} with${s.dunningNoticeActive ? ' active dunning notice' : 'out active dunning'}.`,
        basePriority,
        priorityRationale: isParserOutage
          ? 'Bank file parser outage impacting 5 or more accounts; escalated as P1.'
          : parserError
            ? 'Bank file parser fault affecting fewer than 5 accounts; P2 with L3 Payments engineering fix.'
            : s.dunningNoticeActive
              ? 'Active dunning/disconnection warning requires P2 suppression and manual ledger reconciliation.'
              : 'Single-account payment allocation exception handled under P3 SLA.',
        matchedEvidence: evidence,
        escalation: parserError
          ? {
              tier: 'L3',
              targetTeam: 'L3 Payments & Gateway Engineering',
              reason:
                'Bank settlement file parser schema error requires engineering hotfix and safe batch replay.',
              handoffChecklist: [
                'Pause automated dunning batch until settlement file is reprocessed',
                'Capture failing bank file batch ID and parser stack trace',
                'Confirm zero duplicate debits before replay',
                'Reconcile posted totals against bank settlement control sum'
              ]
            }
          : {
              tier: 'L2',
              targetTeam: 'L2 Payments & Account Reconciliation',
              reason:
                'L2 can trace suspense-account remittance references, reallocate funds, and suppress erroneous dunning.',
              handoffChecklist: [
                'Search payment suspense ledger by bank reference and NZD amount',
                'Pause automated dunning / disconnection notice for 7 days',
                'Post manual allocation to customer account and confirm balance',
                'Advise L1 to confirm receipt with customer'
              ]
            },
        recommendedKbIds: ['KB-105']
      };
    }
  },
  {
    id: 'RULE-010',
    name: 'Customer Portal Auth / Post-Switch ICP Link Failure',
    category: 'CUSTOMER_PORTAL',
    order: 100,
    description:
      'Differentiates routine L1 MFA lockouts from L2 post-switch ICP account-link sync bugs and L3 widespread SSO gateway outages.',
    conditionSummary: 'portalErrorCode present OR widespreadOutageAlert == true',
    defaultPriority: 'P4',
    defaultEscalationTier: 'L1',
    recommendedKbIds: ['KB-106'],
    evaluate: (ticket: SupportTicket) => {
      const s = ticket.signals;
      if (!s.portalErrorCode && !s.widespreadOutageAlert) {
        return null;
      }

      const evidence: EvidenceItem[] = [];
      if (s.portalErrorCode) {
        evidence.push(
          ev(
            'signals.portalErrorCode',
            s.portalErrorCode,
            'non-empty portal error code',
            `Customer portal returned deterministic error code ${s.portalErrorCode}.`
          )
        );
      }
      if (s.widespreadOutageAlert) {
        evidence.push(
          ev(
            'signals.widespreadOutageAlert',
            true,
            '== true',
            'Synthetic monitoring detected elevated 5xx error rates across multiple customer sessions.'
          )
        );
      }

      if (s.widespreadOutageAlert || s.portalErrorCode === 'SSO_503_GATEWAY') {
        return {
          rootCauseSummary:
            'Customer portal SSO gateway outage (503) blocking logins across active sessions.',
          basePriority: 'P1',
          priorityRationale:
            'Widespread customer-facing authentication outage triggers P1 platform incident response.',
          matchedEvidence: evidence,
          escalation: {
            tier: 'L3',
            targetTeam: 'L3 Digital Platform & Identity Engineering',
            reason:
              'Upstream SSO identity provider / API gateway 503 failure requires L3 infrastructure recovery.',
            handoffChecklist: [
              'Correlate synthetic probe timestamps and HTTP 503 error rate',
              'Post internal L1 service advisory banner for incoming calls',
              'Capture trace IDs from 2–3 failing customer login attempts',
              'Track status page updates until login success rate > 99.5%'
            ]
          },
          recommendedKbIds: ['KB-106']
        };
      }

      if (s.portalErrorCode === 'AUTH_401_ICP_UNLINKED') {
        return {
          rootCauseSummary:
            'Post-switch CRM-to-Portal ICP link sync failed (AUTH_401_ICP_UNLINKED); customer cannot view usage or bills.',
          basePriority: 'P3',
          priorityRationale:
            'Single-account integration sync mismatch requires L2 resync without blocking electricity supply.',
          matchedEvidence: evidence,
          escalation: {
            tier: 'L2',
            targetTeam: 'L2 Application Support (Digital & CRM Sync)',
            reason:
              'Requires L2 account-to-ICP mapping resync between billing database and customer portal identity store.',
            handoffChecklist: [
              'Verify ICP is Active in billing system and matches customer account ID',
              'Trigger manual CRM -> Portal account link resync job',
              'Confirm customer can load ICP dashboard and latest bill PDF',
              'Log pattern if occurring for > 3 newly switched accounts in 24h'
            ]
          },
          recommendedKbIds: ['KB-106']
        };
      }

      return {
        rootCauseSummary: `Single-user portal authentication issue (${s.portalErrorCode ?? 'MFA_LOCKOUT'}); no platform outage detected.`,
        basePriority: 'P4',
        priorityRationale:
          'Standard single-user MFA/password lockout handled directly by L1 Service Desk.',
        matchedEvidence: evidence,
        escalation: {
          tier: 'L1',
          targetTeam: 'L1 Customer Service Desk',
          reason:
            'Routine identity verification and MFA/token reset; does not require L2 engineering privileges.',
          handoffChecklist: [
            'Complete customer identity verification (2-factor account check)',
            'Clear MFA lockout or issue password reset link in admin console',
            'Confirm customer can log in on web/mobile before closing ticket'
          ]
        },
        recommendedKbIds: ['KB-106']
      };
    }
  }
];
