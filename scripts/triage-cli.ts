import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_SNAPSHOT_CLOCK_ISO,
  formatDurationMinutes,
  triageQueue
} from '../src/engine';
import type { SupportTicket } from '../src/engine';

const currentDir = dirname(fileURLToPath(import.meta.url));
const datasetPath = resolve(currentDir, '../src/data/tickets.json');
const tickets = JSON.parse(readFileSync(datasetPath, 'utf8')) as SupportTicket[];
const triaged = triageQueue(tickets, DEFAULT_SNAPSHOT_CLOCK_ISO);

const byPriority: Record<string, number> = { P1: 0, P2: 0, P3: 0, P4: 0 };
const bySla: Record<string, number> = {
  BREACHED: 0,
  AT_RISK: 0,
  ON_TRACK: 0,
  PAUSED_EXTERNAL: 0
};
const byTier: Record<string, number> = { L1: 0, L2: 0, L3: 0 };
const byRule = new Map<string, number>();

for (const { triage } of triaged) {
  byPriority[triage.priority] += 1;
  bySla[triage.sla.status] += 1;
  byTier[triage.escalation.tier] += 1;
  byRule.set(triage.ruleId, (byRule.get(triage.ruleId) ?? 0) + 1);
}

console.log('========================================================================');
console.log(' SwitchDesk NZ — Deterministic L2 Shift-Handover Triage Summary');
console.log(' Entity: Rimu Energy (Fictional NZ Electricity Retailer)');
console.log(` Snapshot Clock: ${DEFAULT_SNAPSHOT_CLOCK_ISO} | Synthetic Tickets: ${triaged.length}`);
console.log('========================================================================\n');

console.log('Priority Breakdown :', byPriority);
console.log('SLA Status         :', bySla);
console.log('Escalation Routing :', byTier);
console.log(
  'Rules Matched      :',
  Object.fromEntries([...byRule.entries()].sort((a, b) => a[0].localeCompare(b[0])))
);

const urgent = triaged
  .filter((t) => t.triage.sla.status === 'BREACHED' || t.triage.priority === 'P1')
  .sort((a, b) => a.triage.sla.remainingMinutes - b.triage.sla.remainingMinutes);

console.log(`\nTop Urgent Queue (P1 or SLA Breached — ${urgent.length} tickets):`);
for (const { ticket, triage } of urgent.slice(0, 12)) {
  const slaText =
    triage.sla.status === 'BREACHED'
      ? `BREACHED -${formatDurationMinutes(triage.sla.remainingMinutes)}`
      : `${triage.sla.status} ${formatDurationMinutes(triage.sla.remainingMinutes)}`;
  const mdcTag = ticket.medicallyDependentCustomer ? ' [MDC]' : '';
  console.log(
    `  ${ticket.id} | ${triage.priority} | ${triage.escalation.tier} | ${triage.ruleId} | ${slaText.padEnd(18)} | ${ticket.summary}${mdcTag}`
  );
}
