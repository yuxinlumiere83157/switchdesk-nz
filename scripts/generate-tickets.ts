import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SNAPSHOT_CLOCK_ISO } from '../src/engine/sla';
import type {
  CustomerSegment,
  FictionalRegion,
  MeterType,
  SupportTicket
} from '../src/engine/types';

/**
 * Deterministic PRNG (Mulberry32) so synthetic dataset generation is 100% reproducible.
 */
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = createRng(20260318);

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}

function randInt(min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

const REGIONS: readonly FictionalRegion[] = [
  'Auckland',
  'Wellington',
  'Canterbury',
  'Waikato',
  'Otago',
  'Bay of Plenty'
];

const DISTRIBUTOR_BY_REGION: Record<
  FictionalRegion,
  { code: SupportTicket['distributorCode']; icpTag: string }
> = {
  Auckland: { code: 'AKDN', icpTag: 'WL' },
  Waikato: { code: 'AKDN', icpTag: 'WL' },
  'Bay of Plenty': { code: 'AKDN', icpTag: 'WL' },
  Wellington: { code: 'WGDN', icpTag: 'CS' },
  Canterbury: { code: 'CHDN', icpTag: 'PD' },
  Otago: { code: 'OTDN', icpTag: 'SG' }
};

const LOSING_TRADERS: readonly NonNullable<SupportTicket['losingTraderCode']>[] = [
  'KAKA',
  'WEKA',
  'PUKE',
  'TAKA'
];

const MEPS: readonly SupportTicket['mepCode'][] = ['MTRN', 'SMRT', 'KMET'];

const SEGMENTS: readonly CustomerSegment[] = [
  'Residential',
  'Residential',
  'Residential',
  'Small Business',
  'Commercial'
];

const HEX_CHARS = '0123456789ABCDEF';

function makeSyntheticIcp(index: number, icpTag: string): string {
  // Always prefixed with 999 so synthetic ICPs can never collide with real NZ Registry ICPs
  const numericBody = String(100000 + index * 7919).slice(0, 7).padStart(7, '0');
  const checksum =
    HEX_CHARS[randInt(0, 15)] + HEX_CHARS[randInt(0, 15)] + HEX_CHARS[randInt(0, 15)];
  return `999${numericBody}${icpTag}${checksum}`;
}

const SNAPSHOT_MS = Date.parse(DEFAULT_SNAPSHOT_CLOCK_ISO);

function minutesAgoIso(minutesAgo: number): string {
  const date = new Date(SNAPSHOT_MS - minutesAgo * 60000);
  // Format explicitly in NZDT (+13:00) for readability
  const nzOffsetMs = 13 * 60 * 60 * 1000;
  const local = new Date(date.getTime() + nzOffsetMs);
  const yyyy = local.getUTCFullYear();
  const mm = String(local.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(local.getUTCDate()).padStart(2, '0');
  const hh = String(local.getUTCHours()).padStart(2, '0');
  const mi = String(local.getUTCMinutes()).padStart(2, '0');
  const ss = String(local.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}+13:00`;
}

function generateTickets(): SupportTicket[] {
  const tickets: SupportTicket[] = [];
  let seq = 1;

  const pushTicket = (
    partial: Omit<SupportTicket, 'id' | 'icp' | 'region' | 'distributorCode'> & {
      region?: FictionalRegion;
    }
  ) => {
    const region = partial.region ?? pick(REGIONS);
    const dist = DISTRIBUTOR_BY_REGION[region];
    const id = `SD-${1000 + seq}`;
    const icp = makeSyntheticIcp(seq, dist.icpTag);
    seq += 1;
    tickets.push({
      ...partial,
      id,
      icp,
      region,
      distributorCode: dist.code
    });
  };

  // 1) RULE-001: Registry SFTP Batch Failure / Rejected Switch File (10 tickets)
  const ackCodes = ['E014_SCHEMA_INVALID', 'E027_PARTICIPANT_LOCK', 'E041_AUTH_EXPIRED'] as const;
  for (let i = 0; i < 10; i += 1) {
    const systemic = i < 3;
    const ackCode = systemic ? (i === 0 ? 'E041_AUTH_EXPIRED' : 'E014_SCHEMA_INVALID') : pick(ackCodes.slice(0, 2));
    const affected = systemic ? randInt(7, 24) : 1;
    const ageMin = systemic
      ? i === 0
        ? 295 // P1 Breached
        : i === 1
          ? 205 // P1 At Risk
          : 75 // P1 On Track
      : i < 5
        ? 520 // P2 Breached
        : i < 7
          ? 395 // P2 At Risk
          : randInt(60, 260); // P2 On Track

    pushTicket({
      createdAt: minutesAgoIso(ageMin),
      summary: systemic
        ? `Registry SFTP outbound batch rejected (${ackCode}) across ${affected} ICPs`
        : `Outbound NT switch file rejected by Registry (${ackCode})`,
      description: systemic
        ? `Synthetic batch job switch-out-${20260318 + i} failed SFTP upload to the simulated Registry interface with ${ackCode}, stalling ${affected} customer switch files.`
        : `Single synthetic ICP switch file returned ${ackCode} from simulated Registry ACK processor; automated retry exhausted after 3 attempts.`,
      customerSegment: systemic ? 'Commercial' : pick(SEGMENTS),
      medicallyDependentCustomer: i === 2,
      disconnectionRisk: i === 0,
      meterType: 'AMI_HHR',
      losingTraderCode: pick(LOSING_TRADERS),
      mepCode: pick(MEPS),
      signals: {
        switchStage: 'NT_SENT',
        switchAgeBusinessDays: randInt(1, 5),
        sftpBatchStatus: i % 2 === 0 ? 'FAILED' : 'STALLED',
        registryAckCode: ackCode,
        affectedIcpCount: affected
      }
    });
  }

  // 2) RULE-002: ICP Switch Stuck Past Schedule 11.3 Window (22 tickets)
  const anCodes = ['PD', 'OC', 'MU', 'AA', null] as const;
  for (let i = 0; i < 22; i += 1) {
    const isMdc = i < 3; // 3 explicit MDC safety override cases (MOD-MDC-01 -> P1!)
    const isNtStage = i % 2 === 0;
    const switchAge = isNtStage ? randInt(3, 9) : randInt(10, 16);
    const anCode = isNtStage ? null : pick(anCodes);
    const trader = pick(LOSING_TRADERS);
    const pausedExternal = !isMdc && i >= 14 && i < 20;

    let ageMin: number;
    if (isMdc) {
      ageMin = i === 0 ? 275 : i === 1 ? 198 : 90; // Breached / At Risk / On Track P1
    } else if (switchAge >= 12) {
      ageMin = i === 3 || i === 5 ? 510 : i === 7 ? 385 : randInt(90, 310); // P2 mix
    } else {
      ageMin = i === 4 ? 1520 : i === 6 || i === 8 ? 1180 : randInt(140, 820); // P3 mix
    }

    pushTicket({
      createdAt: minutesAgoIso(ageMin),
      summary: isNtStage
        ? `ICP switch stalled at NT_SENT for ${switchAge} business days (losing trader ${trader})`
        : `ICP switch stuck post-AN (${anCode ?? 'no CS'}) for ${switchAge} business days`,
      description: isMdc
        ? `Medically Dependent Customer (MDC) move-in switch from fictional trader ${trader} has not progressed within Schedule 11.3 timelines; urgent continuity verification required.`
        : `Synthetic customer switch from fictional losing trader ${trader} has exceeded Schedule 11.3 business-day threshold without completion file (CS).`,
      customerSegment: isMdc ? 'Residential' : pick(SEGMENTS),
      medicallyDependentCustomer: isMdc,
      disconnectionRisk: isMdc || i === 5,
      meterType: pick(['AMI_HHR', 'AMI_NHH', 'NHH_LEGACY'] as const),
      losingTraderCode: trader,
      mepCode: pick(MEPS),
      signals: {
        switchStage: isNtStage ? 'NT_SENT' : 'AN_RECEIVED',
        switchAgeBusinessDays: switchAge,
        anResponseCode: anCode,
        sftpBatchStatus: 'OK',
        externalWaitReason: pausedExternal
          ? `Awaiting losing trader ${trader} Schedule 11.3 CS completion file`
          : isMdc && i === 0
            ? `Awaiting losing trader ${trader} response (cannot pause P1 MDC)`
            : null
      }
    });
  }

  // 3) RULE-003: Switch Read Dispute — RR/AC Renegotiation Mismatch (12 tickets)
  for (let i = 0; i < 12; i += 1) {
    const highValue = i < 4;
    const variance = highValue ? randInt(1050, 2400) : randInt(280, 890);
    const amount = highValue ? randInt(520, 980) : randInt(190, 460);
    const rrRejected = i % 3 === 0;
    const trader = pick(LOSING_TRADERS);
    const ageMin = highValue
      ? i === 0
        ? 505 // P2 Breached
        : i === 1
          ? 400 // P2 At Risk
          : randInt(95, 290)
      : i === 4
        ? 1190 // P3 At Risk
        : randInt(120, 760);

    pushTicket({
      createdAt: minutesAgoIso(ageMin),
      summary: rrRejected
        ? `Switch read dispute: ${trader} rejected RR via AC (${variance} kWh variance)`
        : `Post-switch opening read variance of ${variance} kWh requires RR submission`,
      description: `Completed synthetic switch from ${trader} shows ${variance} kWh discrepancy between CS closing read and verified opening MEP/photo read (invoice $${amount} NZD).`,
      customerSegment: pick(SEGMENTS),
      medicallyDependentCustomer: false,
      disconnectionRisk: false,
      meterType: pick(['AMI_NHH', 'NHH_LEGACY'] as const),
      losingTraderCode: trader,
      mepCode: pick(MEPS),
      signals: {
        switchStage: rrRejected ? 'RR_SENT' : 'CS_COMPLETED',
        switchReadVarianceKwh: variance,
        rrStatus: rrRejected ? 'REJECTED_AC' : i % 2 === 0 ? 'PENDING_AC' : 'NONE',
        invoiceAmountNzd: amount,
        externalWaitReason:
          !highValue && i >= 9 ? `Awaiting ${trader} AC response on submitted RR file` : null
      }
    });
  }

  // 4) RULE-004: Billing Anomaly — Register Rollover or Multiplier Spike (14 tickets)
  for (let i = 0; i < 14; i += 1) {
    const imminentDebitP1 = i < 2;
    const multiIcpL3 = i >= 2 && i < 4;
    const isMultiplier = multiIcpL3 || i % 2 === 1;
    const variancePct = randInt(240, 820);
    const amount = imminentDebitP1 ? randInt(1180, 2650) : randInt(480, 1450);

    const ageMin = imminentDebitP1
      ? i === 0
        ? 255 // P1 Breached
        : 190 // P1 At Risk
      : multiIcpL3
        ? i === 2
          ? 200 // P1 At Risk
          : 65 // P1 On Track
        : i === 4
          ? 515 // P2 Breached
          : i === 5 || i === 6
            ? 390 // P2 At Risk
            : randInt(60, 300);

    pushTicket({
      createdAt: minutesAgoIso(ageMin),
      summary: isMultiplier
        ? `Billing spike (+${variancePct}%): register multiplier mismatch ($${amount} NZD)`
        : `Billing spike (+${variancePct}%): register rollover wrap-around ($${amount} NZD)`,
      description: multiIcpL3
        ? `Synthetic rating check identified billing multiplier mismatch impacting ${randInt(4, 9)} ICPs synced from Registry MEP metadata.`
        : `Synthetic invoice of $${amount} NZD exceeds 3-month baseline by ${variancePct}% due to ${isMultiplier ? 'CT/register multiplier mismatch' : '5-dial register rollover miscalculation'}.`,
      customerSegment: multiIcpL3 ? 'Commercial' : pick(SEGMENTS),
      medicallyDependentCustomer: false,
      disconnectionRisk: false,
      meterType: isMultiplier ? 'AMI_HHR' : 'NHH_LEGACY',
      losingTraderCode: null,
      mepCode: pick(MEPS),
      signals: {
        registerRolloverDetected: !isMultiplier,
        multiplierMismatch: isMultiplier,
        invoiceVariancePct: variancePct,
        invoiceAmountNzd: amount,
        directDebitDueWithin24h: imminentDebitP1 || i === 5,
        affectedIcpCount: multiIcpL3 ? randInt(4, 9) : 1
      }
    });
  }

  // 5) RULE-005: Billing Anomaly — Duplicate Charge / Overlapping Bill Period (10 tickets)
  for (let i = 0; i < 10; i += 1) {
    const dueSoon = i < 4;
    const ageMin = dueSoon
      ? i === 0
        ? 410 // P2 At Risk
        : randInt(70, 300)
      : i === 4
        ? 1210 // P3 At Risk
        : randInt(120, 880);

    pushTicket({
      createdAt: minutesAgoIso(ageMin),
      summary: `Duplicate daily fixed/usage charges across overlapping invoice period`,
      description: `Synthetic billing run issued two overlapping invoices covering shared service dates following a mid-cycle tariff effective-date adjustment.`,
      customerSegment: pick(SEGMENTS),
      medicallyDependentCustomer: false,
      disconnectionRisk: false,
      meterType: pick(['AMI_HHR', 'AMI_NHH'] as const),
      losingTraderCode: null,
      mepCode: pick(MEPS),
      signals: {
        duplicateBillingPeriod: true,
        directDebitDueWithin24h: dueSoon,
        invoiceAmountNzd: randInt(210, 620)
      }
    });
  }

  // 6) RULE-006: Missing AMI / HHR Interval Reads — MEP Comms Fault (16 tickets)
  const commsStates = ['NO_SIGNAL', 'INTERMITTENT', 'MODEM_FAULT'] as const;
  for (let i = 0; i < 16; i += 1) {
    const severe = i < 6;
    const missingDays = severe ? randInt(14, 28) : randInt(5, 13);
    const comms = pick(commsStates);
    const mep = pick(MEPS);
    const pausedExternal = i >= 10 && i < 15;
    const ageMin = severe
      ? i === 0
        ? 530 // P2 Breached
        : i === 1 || i === 2
          ? 390 // P2 At Risk
          : randInt(80, 310)
      : i === 6
        ? 1220 // P3 At Risk
        : randInt(150, 960);

    pushTicket({
      createdAt: minutesAgoIso(ageMin),
      summary: `Missing AMI interval reads for ${missingDays} days — MEP ${mep} (${comms})`,
      description: `Zero validated EIEP1 interval read files received in MDM for ${missingDays} consecutive days; fictional MEP ${mep} diagnostics report ${comms}.`,
      customerSegment: severe && i % 2 === 0 ? 'Commercial' : pick(SEGMENTS),
      medicallyDependentCustomer: false,
      disconnectionRisk: false,
      meterType: i % 3 === 0 ? 'AMI_NHH' : 'AMI_HHR',
      losingTraderCode: null,
      mepCode: mep,
      signals: {
        missingReadDays: missingDays,
        mepCommsStatus: comms,
        externalWaitReason: pausedExternal
          ? `MEP ${mep} field technician comms check scheduled`
          : null
      }
    });
  }

  // 7) RULE-007: Stale Estimated Reads — Access Issue on Legacy NHH Meter (9 tickets)
  for (let i = 0; i < 9; i += 1) {
    const estimates = i < 2 ? randInt(6, 8) : randInt(3, 5);
    const ageMin = i < 2 ? randInt(240, 1150) : i === 2 ? 3600 : randInt(180, 2600);

    pushTicket({
      createdAt: minutesAgoIso(ageMin),
      summary: `${estimates} consecutive estimated bills on legacy NHH meter (locked access)`,
      description: `Synthetic meter reader field note reports locked side gate / obstructed meter board across ${estimates} billing cycles; no platform or MDM fault identified.`,
      customerSegment: 'Residential',
      medicallyDependentCustomer: false,
      disconnectionRisk: false,
      meterType: 'NHH_LEGACY',
      losingTraderCode: null,
      mepCode: pick(MEPS),
      signals: {
        consecutiveEstimatedBills: estimates,
        meterAccessIssue: true
      }
    });
  }

  // 8) RULE-008: Solar / Distributed Generation Export Tariff Unmapped (8 tickets)
  for (let i = 0; i < 8; i += 1) {
    const ageMin = i === 0 ? 1510 : i === 1 ? 1150 : randInt(120, 890);

    pushTicket({
      createdAt: minutesAgoIso(ageMin),
      summary: `Solar export credits missing on invoice — DG injection register unmapped`,
      description: `Synthetic Registry check confirms active solar PV export register (I-flow) on AMI meter, but customer retail plan lacks buy-back tariff mapping.`,
      customerSegment: i % 4 === 0 ? 'Small Business' : 'Residential',
      medicallyDependentCustomer: false,
      disconnectionRisk: false,
      meterType: 'AMI_HHR',
      losingTraderCode: null,
      mepCode: pick(MEPS),
      signals: {
        hasDistributedGenSolar: true,
        exportRegisterPresent: true,
        exportTariffMapped: false
      }
    });
  }

  // 9) RULE-009: Direct Debit / Payment Allocation Failure (8 tickets)
  for (let i = 0; i < 8; i += 1) {
    const parserOutage = i === 0;
    const singleParser = i === 1;
    const dunningActive = i >= 2 && i < 5;
    const mdcDunning = i === 2; // Triggers MOD-MDC-01 -> P1!

    const ageMin = parserOutage
      ? 210 // P1 At Risk
      : mdcDunning
        ? 195 // P1 At Risk
        : dunningActive || singleParser
          ? i === 3
            ? 500 // P2 Breached
            : randInt(90, 340)
          : randInt(150, 920);

    pushTicket({
      createdAt: minutesAgoIso(ageMin),
      summary: parserOutage
        ? `Overnight NZ bank settlement file parser failure (18 accounts unallocated)`
        : dunningActive
          ? `Payment unallocated in suspense ledger — automated dunning notice triggered`
          : `Direct debit dishonour / remittance reference allocation exception`,
      description: parserOutage
        ? `Synthetic overnight bank remittance batch parser failed schema validation, leaving 18 customer payments unposted prior to dunning run.`
        : `Synthetic customer payment failed automated ledger allocation; remittance trace required before collection reminders escalate.`,
      customerSegment: pick(SEGMENTS),
      medicallyDependentCustomer: mdcDunning,
      disconnectionRisk: dunningActive,
      meterType: 'AMI_HHR',
      losingTraderCode: null,
      mepCode: pick(MEPS),
      signals: {
        paymentStatus: parserOutage ? 'PENDING' : i % 2 === 0 ? 'ALLOCATION_FAILED' : 'DISHONOURED',
        dunningNoticeActive: dunningActive,
        bankFileParserError: parserOutage || singleParser,
        affectedIcpCount: parserOutage ? 18 : 1
      }
    });
  }

  // 10) RULE-010: Customer Portal Auth / Post-Switch ICP Link Failure (7 tickets)
  for (let i = 0; i < 7; i += 1) {
    const isOutage = i === 0;
    const isUnlinked = i >= 1 && i < 4;
    const errorCode = isOutage
      ? 'SSO_503_GATEWAY'
      : isUnlinked
        ? 'AUTH_401_ICP_UNLINKED'
        : i % 2 === 0
          ? 'MFA_LOCKOUT'
          : 'TOKEN_EXPIRED';
    const ageMin = isOutage ? 185 : isUnlinked ? randInt(120, 1180) : randInt(200, 2900);

    pushTicket({
      createdAt: minutesAgoIso(ageMin),
      summary: isOutage
        ? `Customer portal SSO gateway returning HTTP 503 across multiple logins`
        : isUnlinked
          ? `Post-switch customer cannot view ICP in portal (AUTH_401_ICP_UNLINKED)`
          : `Customer locked out of self-service portal (${errorCode})`,
      description: isOutage
        ? `Synthetic availability probes report HTTP 503 responses from simulated SSO gateway affecting customer web/app sign-in.`
        : isUnlinked
          ? `Synthetic switch completed cleanly in billing DB, but CRM-to-Portal ICP link record returned AUTH_401_ICP_UNLINKED.`
          : `Single synthetic residential user locked out after repeated MFA verification failures; no platform degradation observed.`,
      customerSegment: 'Residential',
      medicallyDependentCustomer: false,
      disconnectionRisk: false,
      meterType: 'AMI_HHR',
      losingTraderCode: isUnlinked ? pick(LOSING_TRADERS) : null,
      mepCode: pick(MEPS),
      signals: {
        portalErrorCode: errorCode,
        widespreadOutageAlert: isOutage
      }
    });
  }

  // 11) RULE-999: Unclassified / Edge Cases for Honest Manual L2 Investigation (4 tickets)
  const edgeCases: Array<{
    summary: string;
    description: string;
    signals: SupportTicket['signals'];
    ageMin: number;
  }> = [
    {
      summary: `Customer queries 42% winter bill increase — no rollover or multiplier anomaly`,
      description: `Synthetic residential customer queried higher winter bill (+42% vs autumn average). Meter reads are actual AMI reads and tariff matches plan; manual usage breakdown needed.`,
      signals: { invoiceVariancePct: 42, invoiceAmountNzd: 318, mepCommsStatus: 'HEALTHY' },
      ageMin: 340
    },
    {
      summary: `Switch initiated 1 business day ago — customer asking for early status confirmation`,
      description: `Synthetic NT file transmitted 1 business day ago (within normal Schedule 11.3 SLA window); customer requested manual confirmation of estimated completion date.`,
      signals: { switchStage: 'NT_SENT', switchAgeBusinessDays: 1, sftpBatchStatus: 'OK' },
      ageMin: 210
    },
    {
      summary: `2-day AMI interval read lag on newly commissioned meter — monitoring`,
      description: `Synthetic smart meter has a 2-day read lag (below 5-day MEP fault rule) while comms status still reports HEALTHY; manual MDM check requested.`,
      signals: { missingReadDays: 2, mepCommsStatus: 'HEALTHY' },
      ageMin: 480
    },
    {
      summary: `Intermittent PDF invoice layout truncation reported by commercial customer`,
      description: `Synthetic commercial account reported multi-ICP PDF summary table clipping on page 3; does not match rating, switching, or auth telemetry signatures.`,
      signals: {},
      ageMin: 615
    }
  ];

  for (const edge of edgeCases) {
    pushTicket({
      createdAt: minutesAgoIso(edge.ageMin),
      summary: edge.summary,
      description: edge.description,
      customerSegment: pick(SEGMENTS),
      medicallyDependentCustomer: false,
      disconnectionRisk: false,
      meterType: 'AMI_HHR',
      losingTraderCode: edge.signals.switchStage ? pick(LOSING_TRADERS) : null,
      mepCode: pick(MEPS),
      signals: edge.signals
    });
  }

  return tickets;
}

const currentDir = dirname(fileURLToPath(import.meta.url));
const outPath = resolve(currentDir, '../src/data/tickets.json');
mkdirSync(dirname(outPath), { recursive: true });

const generated = generateTickets();
writeFileSync(outPath, `${JSON.stringify(generated, null, 2)}\n`, 'utf8');
console.log(`[generate-tickets] Wrote ${generated.length} synthetic tickets to ${outPath}`);
