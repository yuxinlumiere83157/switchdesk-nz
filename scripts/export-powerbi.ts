import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_SNAPSHOT_CLOCK_ISO,
  SLA_POLICIES,
  TRIAGE_RULES,
  classifyTicket
} from '../src/engine';
import type { Priority, RootCauseCategory, SupportTicket } from '../src/engine';

/**
 * Exports the synthetic ticket data as flat CSV files for the Power BI report in /powerbi.
 *
 * The workbench dataset (src/data/tickets.json) is a snapshot of the open queue, so it has no
 * resolution times. To give the report a resolution trend, this script adds a SIMULATED history
 * of resolved tickets for the twelve weeks before the snapshot. Every history ticket reuses the
 * attributes of a snapshot ticket and is classified by the same rule engine; only its timestamps
 * are generated here. All output is synthetic and reproducible from the fixed seed below.
 */

const HISTORY_SEED = 20251222;
const HISTORY_START_ISO = '2025-12-22T00:00:00+13:00'; // Monday, twelve full weeks before the snapshot week
const NZDT_OFFSET = '+13:00';
const NZDT_OFFSET_MS = 13 * 60 * 60000;
const MINUTE_MS = 60000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** Typical share of the resolution target a ticket takes to resolve (median of a log-normal). */
const MEDIAN_TARGET_SHARE: Record<Priority, number> = { P1: 0.5, P2: 0.45, P3: 0.4, P4: 0.3 };
const TARGET_SHARE_SIGMA = 0.6;

/** The hand-built snapshot queue is heavy on critical edge cases; day-to-day history is not. */
const TEMPLATE_WEIGHT: Record<Priority, number> = { P1: 0.3, P2: 0.8, P3: 1, P4: 3 };

/** Tickets waiting on a third party take longer to close. */
const EXTERNAL_WAIT_FACTOR = 1.5;

/**
 * Switching and Registry tickets raised during the backlog that followed the fictional
 * INC-2026-014 (docs/postmortems) take longer, so the trend has a visible event to explain.
 */
const INCIDENT_BACKLOG_START_ISO = '2026-03-04T00:00:00+13:00';
const INCIDENT_BACKLOG_END_ISO = '2026-03-07T00:00:00+13:00';
const INCIDENT_BACKLOG_FACTOR = 2.2;
const INCIDENT_CATEGORIES: readonly RootCauseCategory[] = ['ICP_SWITCHING', 'REGISTRY_INTEGRATION'];

const CATEGORY_LABELS: Record<RootCauseCategory, string> = {
  ICP_SWITCHING: 'ICP switching',
  REGISTRY_INTEGRATION: 'Registry integration',
  METERING_READS: 'Metering reads',
  BILLING_RATING: 'Billing and rating',
  SOLAR_DG_TARIFF: 'Solar and DG tariff',
  PAYMENTS_RECONCILIATION: 'Payments reconciliation',
  CUSTOMER_PORTAL: 'Customer portal',
  UNCLASSIFIED: 'Unclassified'
};

const PRIORITIES: readonly Priority[] = ['P1', 'P2', 'P3', 'P4'];

/** Deterministic PRNG (Mulberry32), the same generator the ticket dataset uses. */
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

const rng = createRng(HISTORY_SEED);

function randInt(min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

/** Standard normal draw (Box-Muller). */
function randNormal(): number {
  const u = Math.max(rng(), Number.EPSILON);
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

interface TicketRow {
  id: string;
  createdMs: number;
  resolvedMs: number | null;
  priority: Priority;
  ruleId: string;
  escalationTier: string;
  ticket: SupportTicket;
}

function toRow(ticket: SupportTicket, resolvedMs: number | null): TicketRow {
  const triage = classifyTicket(ticket, DEFAULT_SNAPSHOT_CLOCK_ISO);
  return {
    id: ticket.id,
    createdMs: Date.parse(ticket.createdAt),
    resolvedMs,
    priority: triage.priority,
    ruleId: triage.ruleId,
    escalationTier: triage.escalation.tier,
    ticket
  };
}

/** ISO timestamp in NZDT, to the minute, the format the snapshot dataset uses. */
function toNzdtIso(ms: number): string {
  return `${new Date(ms + NZDT_OFFSET_MS).toISOString().slice(0, 19)}${NZDT_OFFSET}`;
}

/** Local NZ wall-clock time without an offset, which Power BI reads as a plain date/time. */
function toLocalDateTime(ms: number): string {
  return new Date(ms + NZDT_OFFSET_MS).toISOString().slice(0, 19).replace('T', ' ');
}

function buildTemplatePool(snapshot: readonly TicketRow[]): { row: TicketRow; cumulative: number }[] {
  let cumulative = 0;
  return snapshot.map((row) => {
    cumulative += TEMPLATE_WEIGHT[row.priority];
    return { row, cumulative };
  });
}

function pickTemplate(pool: readonly { row: TicketRow; cumulative: number }[]): TicketRow {
  const target = rng() * pool[pool.length - 1].cumulative;
  return (pool.find((entry) => target < entry.cumulative) ?? pool[pool.length - 1]).row;
}

/** Most tickets are raised during the working day; the rest arrive at any hour. */
function randMinuteOfDay(): number {
  return rng() < 0.8 ? randInt(7 * 60, 19 * 60 - 1) : randInt(0, 24 * 60 - 1);
}

function simulateResolutionMinutes(template: TicketRow, createdMs: number): number {
  const targetMinutes = SLA_POLICIES[template.priority].resolutionMinutes;
  let share = MEDIAN_TARGET_SHARE[template.priority] * Math.exp(TARGET_SHARE_SIGMA * randNormal());

  if (template.ticket.signals.externalWaitReason) {
    share *= EXTERNAL_WAIT_FACTOR;
  }

  const category = TRIAGE_RULES.find((rule) => rule.id === template.ruleId)?.category;
  const inIncidentBacklog =
    createdMs >= Date.parse(INCIDENT_BACKLOG_START_ISO) && createdMs < Date.parse(INCIDENT_BACKLOG_END_ISO);
  if (inIncidentBacklog && category !== undefined && INCIDENT_CATEGORIES.includes(category)) {
    share *= INCIDENT_BACKLOG_FACTOR;
  }

  return Math.max(5, Math.round(targetMinutes * share));
}

function simulateResolvedHistory(snapshot: readonly TicketRow[], snapshotMs: number): TicketRow[] {
  const pool = buildTemplatePool(snapshot);
  const drafts: { template: TicketRow; createdMs: number; resolvedMs: number }[] = [];

  for (let dayStartMs = Date.parse(HISTORY_START_ISO); dayStartMs < snapshotMs; dayStartMs += DAY_MS) {
    const weekday = new Date(dayStartMs + NZDT_OFFSET_MS).getUTCDay();
    const isWeekend = weekday === 0 || weekday === 6;
    const volume = isWeekend ? randInt(8, 12) : randInt(25, 35);

    for (let i = 0; i < volume; i += 1) {
      const template = pickTemplate(pool);
      const createdMs = dayStartMs + randMinuteOfDay() * MINUTE_MS;
      const resolvedMs = createdMs + simulateResolutionMinutes(template, createdMs) * MINUTE_MS;

      // History holds resolved tickets only: anything still open at the snapshot is left out.
      if (resolvedMs < snapshotMs) {
        drafts.push({ template, createdMs, resolvedMs });
      }
    }
  }

  drafts.sort((a, b) => a.createdMs - b.createdMs);

  return drafts.map((draft, index) => {
    const ticket: SupportTicket = {
      ...draft.template.ticket,
      id: `SDH-${String(index + 1).padStart(4, '0')}`,
      createdAt: toNzdtIso(draft.createdMs)
    };
    return toRow(ticket, draft.resolvedMs);
  });
}

function csvCell(value: string | number | boolean): string {
  const text = typeof value === 'boolean' ? (value ? 'TRUE' : 'FALSE') : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function writeCsv(path: string, header: readonly string[], rows: readonly (string | number | boolean)[][]): void {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(','));
  // UTF-8 with a byte order mark so Power BI detects the encoding without manual settings.
  writeFileSync(path, `﻿${lines.join('\r\n')}\r\n`, 'utf8');
}

const currentDir = dirname(fileURLToPath(import.meta.url));
const datasetPath = resolve(currentDir, '../src/data/tickets.json');
const outDir = resolve(currentDir, '../powerbi/data');
mkdirSync(outDir, { recursive: true });

const snapshotMs = Date.parse(DEFAULT_SNAPSHOT_CLOCK_ISO);
const snapshotTickets = JSON.parse(readFileSync(datasetPath, 'utf8')) as SupportTicket[];

for (const ticket of snapshotTickets) {
  if (!ticket.createdAt.endsWith(NZDT_OFFSET)) {
    throw new Error(`Expected NZDT (${NZDT_OFFSET}) timestamps, got ${ticket.createdAt} on ${ticket.id}`);
  }
}

const openRows = snapshotTickets.map((ticket) => toRow(ticket, null));
const historyRows = simulateResolvedHistory(openRows, snapshotMs);
const allRows = [...historyRows, ...openRows];

writeCsv(
  resolve(outDir, 'tickets.csv'),
  [
    'Ticket ID',
    'Created At',
    'Resolved At',
    'Status',
    'Priority',
    'Rule ID',
    'Escalation Tier',
    'Region',
    'Customer Segment',
    'Meter Type',
    'Medically Dependent',
    'Disconnection Risk',
    'External Wait'
  ],
  allRows.map((row) => [
    row.id,
    toLocalDateTime(row.createdMs),
    row.resolvedMs === null ? '' : toLocalDateTime(row.resolvedMs),
    row.resolvedMs === null ? 'Open' : 'Resolved',
    row.priority,
    row.ruleId,
    row.escalationTier,
    row.ticket.region,
    row.ticket.customerSegment,
    row.ticket.meterType,
    row.ticket.medicallyDependentCustomer,
    row.ticket.disconnectionRisk,
    Boolean(row.ticket.signals.externalWaitReason)
  ])
);

writeCsv(
  resolve(outDir, 'priorities.csv'),
  ['Priority', 'Priority Label', 'Priority Order', 'First Response Target (min)', 'Resolution Target (min)'],
  PRIORITIES.map((priority, index) => {
    const policy = SLA_POLICIES[priority];
    return [
      priority,
      `${priority} ${policy.label}`,
      index + 1,
      policy.firstResponseMinutes,
      policy.resolutionMinutes
    ];
  })
);

writeCsv(
  resolve(outDir, 'rules.csv'),
  ['Rule ID', 'Rule Name', 'Category'],
  [
    ...[...TRIAGE_RULES]
      .sort((a, b) => a.order - b.order)
      .map((rule) => [rule.id, rule.name, CATEGORY_LABELS[rule.category]]),
    ['RULE-999', 'Unclassified (manual L2 investigation)', CATEGORY_LABELS.UNCLASSIFIED]
  ]
);

console.log(
  `[export-powerbi] Wrote ${allRows.length} tickets (${openRows.length} open snapshot, ${historyRows.length} simulated resolved history) to ${outDir}`
);
console.log(`[export-powerbi] Snapshot clock: ${DEFAULT_SNAPSHOT_CLOCK_ISO}`);
