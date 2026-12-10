export type Priority = 'P1' | 'P2' | 'P3' | 'P4';

export type EscalationTier = 'L1' | 'L2' | 'L3';

export type SlaStatus = 'BREACHED' | 'AT_RISK' | 'ON_TRACK' | 'PAUSED_EXTERNAL';

export type RootCauseCategory =
  | 'ICP_SWITCHING'
  | 'REGISTRY_INTEGRATION'
  | 'METERING_READS'
  | 'BILLING_RATING'
  | 'SOLAR_DG_TARIFF'
  | 'PAYMENTS_RECONCILIATION'
  | 'CUSTOMER_PORTAL'
  | 'UNCLASSIFIED';

export type SwitchStage =
  | 'NONE'
  | 'NT_SENT'
  | 'AN_RECEIVED'
  | 'CS_COMPLETED'
  | 'RR_SENT'
  | 'NW_REQUESTED';

export type MeterType = 'AMI_HHR' | 'NHH_LEGACY' | 'AMI_NHH';

export type CustomerSegment = 'Residential' | 'Small Business' | 'Commercial';

export type FictionalRegion =
  | 'Auckland'
  | 'Wellington'
  | 'Canterbury'
  | 'Waikato'
  | 'Otago'
  | 'Bay of Plenty';

/**
 * Structured telemetry and operational signals captured from Rimu Energy's
 * simulated Registry gateway, MDM/MEP feed, Billing Engine, Payments, and Portal.
 * All classification decisions are strictly derived from these deterministic fields.
 */
export interface TicketSignals {
  switchStage?: SwitchStage;
  switchAgeBusinessDays?: number;
  anResponseCode?: string | null;
  sftpBatchStatus?: 'OK' | 'FAILED' | 'STALLED';
  registryAckCode?: string | null;
  affectedIcpCount?: number;
  switchReadVarianceKwh?: number;
  rrStatus?: 'NONE' | 'PENDING_AC' | 'REJECTED_AC' | 'ACCEPTED_AC';
  missingReadDays?: number;
  mepCommsStatus?: 'HEALTHY' | 'NO_SIGNAL' | 'INTERMITTENT' | 'MODEM_FAULT';
  consecutiveEstimatedBills?: number;
  meterAccessIssue?: boolean;
  invoiceVariancePct?: number;
  invoiceAmountNzd?: number;
  registerRolloverDetected?: boolean;
  multiplierMismatch?: boolean;
  duplicateBillingPeriod?: boolean;
  directDebitDueWithin24h?: boolean;
  hasDistributedGenSolar?: boolean;
  exportRegisterPresent?: boolean;
  exportTariffMapped?: boolean;
  paymentStatus?: 'SETTLED' | 'ALLOCATION_FAILED' | 'DISHONOURED' | 'PENDING';
  dunningNoticeActive?: boolean;
  bankFileParserError?: boolean;
  portalErrorCode?: string | null;
  widespreadOutageAlert?: boolean;
  externalWaitReason?: string | null;
}

export interface SupportTicket {
  id: string;
  icp: string;
  createdAt: string;
  summary: string;
  description: string;
  region: FictionalRegion;
  customerSegment: CustomerSegment;
  medicallyDependentCustomer: boolean;
  disconnectionRisk: boolean;
  meterType: MeterType;
  losingTraderCode: 'KAKA' | 'WEKA' | 'PUKE' | 'TAKA' | null;
  mepCode: 'MTRN' | 'SMRT' | 'KMET';
  distributorCode: 'AKDN' | 'WGDN' | 'CHDN' | 'OTDN';
  signals: TicketSignals;
}

export interface EvidenceItem {
  field: string;
  observedValue: string;
  condition: string;
  explanation: string;
}

export interface PriorityModifier {
  id: string;
  label: string;
  fromPriority: Priority;
  toPriority: Priority;
  reason: string;
}

export interface EscalationAdvice {
  tier: EscalationTier;
  targetTeam: string;
  reason: string;
  handoffChecklist: string[];
}

export interface SlaPolicy {
  priority: Priority;
  label: string;
  firstResponseMinutes: number;
  resolutionMinutes: number;
  atRiskThresholdRatio: number;
}

export interface SlaEvaluation {
  firstResponseTargetMinutes: number;
  resolutionTargetMinutes: number;
  elapsedMinutes: number;
  remainingMinutes: number;
  percentUsed: number;
  status: SlaStatus;
  deadlineIso: string;
  pauseReason: string | null;
}

export interface RuleDefinition {
  id: string;
  name: string;
  category: RootCauseCategory;
  order: number;
  description: string;
  conditionSummary: string;
  defaultPriority: Priority;
  defaultEscalationTier: EscalationTier;
  recommendedKbIds: string[];
  evaluate: (ticket: SupportTicket) => RuleMatch | null;
}

export interface RuleMatch {
  rootCauseSummary: string;
  basePriority: Priority;
  priorityRationale: string;
  matchedEvidence: EvidenceItem[];
  escalation: EscalationAdvice;
  recommendedKbIds: string[];
}

export interface TriageResult {
  ticketId: string;
  ruleId: string;
  ruleName: string;
  category: RootCauseCategory;
  rootCauseSummary: string;
  basePriority: Priority;
  priority: Priority;
  priorityRationale: string;
  modifiersApplied: PriorityModifier[];
  matchedEvidence: EvidenceItem[];
  rulesEvaluatedCount: number;
  escalation: EscalationAdvice;
  recommendedKbIds: string[];
  sla: SlaEvaluation;
}

export interface TriagedTicket {
  ticket: SupportTicket;
  triage: TriageResult;
}
