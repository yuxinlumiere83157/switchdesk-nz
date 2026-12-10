import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Code2,
  ShieldAlert
} from 'lucide-react';
import { KB_CATALOG } from '../data/kbCatalog';
import type { KbArticle } from '../data/kbCatalog';
import { formatDurationMinutes } from '../engine';
import type { TriagedTicket } from '../engine';

interface TicketInspectorProps {
  item: TriagedTicket | null;
  onOpenKb: (article: KbArticle) => void;
}

export const TicketInspector: React.FC<TicketInspectorProps> = ({ item, onOpenKb }) => {
  const [showRawJson, setShowRawJson] = useState(false);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});

  if (!item) {
    return (
      <aside className="inspector-panel" aria-label="Ticket Triage Inspector">
        <p style={{ color: '#64748b' }}>
          No ticket selected. Adjust the filters or select a ticket from the queue to inspect deterministic triage
          evidence.
        </p>
      </aside>
    );
  }

  const { ticket, triage } = item;
  const { sla, escalation } = triage;

  const toggleStep = (idx: number) => {
    const key = `${ticket.id}-${idx}`;
    setCheckedSteps((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const slaHeadline =
    sla.status === 'PAUSED_EXTERNAL'
      ? `Clock Paused (External)`
      : sla.status === 'BREACHED'
        ? `Breached by ${formatDurationMinutes(sla.remainingMinutes)}`
        : `${formatDurationMinutes(sla.remainingMinutes)} remaining`;

  return (
    <aside className="inspector-panel" aria-label="Ticket Triage Inspector">
      <div className="inspector-top">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span className="mono" style={{ fontWeight: 700, fontSize: 13 }}>
              {ticket.id}
            </span>
            <span className={`badge badge-${triage.priority}`}>{triage.priority}</span>
            <span className={`badge badge-${escalation.tier}`}>{escalation.tier}</span>
            {ticket.medicallyDependentCustomer && (
              <span className="badge badge-mdc">MDC PROTECTED</span>
            )}
          </div>
          <h2 className="inspector-title">{ticket.summary}</h2>
        </div>
      </div>

      <p className="inspector-desc">{ticket.description}</p>

      <div className="meta-chips">
        <span className="meta-chip">
          ICP: <strong className="mono">{ticket.icp}</strong>
        </span>
        <span className="meta-chip">
          Region: <strong>{ticket.region}</strong>
        </span>
        <span className="meta-chip">
          Meter: <strong className="mono">{ticket.meterType}</strong>
        </span>
        <span className="meta-chip">
          MEP: <strong className="mono">{ticket.mepCode}</strong>
        </span>
        <span className="meta-chip">
          Network: <strong className="mono">{ticket.distributorCode}</strong>
        </span>
        {ticket.losingTraderCode && (
          <span className="meta-chip">
            Losing Trader: <strong className="mono">{ticket.losingTraderCode}</strong>
          </span>
        )}
      </div>

      {/* SLA Gauge Card */}
      <div className="section-card">
        <div className="section-heading">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Clock size={14} /> SLA Remaining & Target
          </span>
          <span className={`sla-pill ${sla.status}`}>{slaHeadline}</span>
        </div>
        <div className="sla-bar-track">
          <div
            className={`sla-bar-fill ${sla.status}`}
            style={{ width: `${Math.min(100, Math.max(4, sla.percentUsed))}%` }}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#475569' }}>
          <span>
            Target: <strong className="mono">{formatDurationMinutes(sla.resolutionTargetMinutes)}</strong> (1st resp{' '}
            {formatDurationMinutes(sla.firstResponseTargetMinutes)})
          </span>
          <span>
            Elapsed: <strong className="mono">{formatDurationMinutes(sla.elapsedMinutes)}</strong>
          </span>
        </div>
        {sla.pauseReason && (
          <div style={{ marginTop: 6, fontSize: 11.5, color: '#334155' }}>
            <strong>External Wait:</strong> {sla.pauseReason}
          </div>
        )}
        {sla.pauseReason && sla.status === 'BREACHED' && (
          <div style={{ marginTop: 6, fontSize: 11.5, color: '#991b1b' }}>
            <strong>Pause Not Applied:</strong> resolution deadline has passed; an external wait does not hide an
            SLA breach.
          </div>
        )}
        {ticket.signals.externalWaitReason && triage.priority === 'P1' && (
          <div style={{ marginTop: 6, fontSize: 11.5, color: '#991b1b' }}>
            <strong>SLA Pause Blocked:</strong> P1 Critical tickets cannot pause for external waits.
          </div>
        )}
      </div>

      {/* Priority Modifiers Banner (if applied) */}
      {triage.modifiersApplied.length > 0 && (
        <div className="section-card modifier-alert">
          <div className="section-heading" style={{ color: '#6d28d9' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <ShieldAlert size={14} /> Safety / Priority Override Applied
            </span>
          </div>
          {triage.modifiersApplied.map((mod) => (
            <div key={mod.id} style={{ fontSize: 12.5 }}>
              <div style={{ fontWeight: 700, color: '#5b21b6' }}>
                <span className="mono">{mod.id}</span> · {mod.label} ({mod.fromPriority} → {mod.toPriority})
              </div>
              <div style={{ color: '#4c1d95', marginTop: 2 }}>{mod.reason}</div>
            </div>
          ))}
        </div>
      )}

      {/* Deterministic Rule & Evidence Trace */}
      <div className="section-card">
        <div className="section-heading">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <CheckCircle2 size={14} /> Deterministic Root Cause
          </span>
          <span className="badge badge-rule">{triage.ruleId}</span>
        </div>
        <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 4 }}>{triage.ruleName}</div>
        <div style={{ fontSize: 12.5, color: '#334155', marginBottom: 6 }}>{triage.rootCauseSummary}</div>
        <div style={{ fontSize: 11.5, color: '#64748b' }}>
          <strong>Priority Rationale:</strong> {triage.priorityRationale} (evaluated {triage.rulesEvaluatedCount} rule
          {triage.rulesEvaluatedCount === 1 ? '' : 's'} in order)
        </div>

        <div className="evidence-list">
          {triage.matchedEvidence.map((ev, idx) => (
            <div className="evidence-item" key={`${ev.field}-${idx}`}>
              <div className="evidence-head">
                <span className="evidence-field">{ev.field}</span>
                <span>=</span>
                <span className="evidence-val">{ev.observedValue}</span>
                <span className="evidence-cond">({ev.condition})</span>
              </div>
              <p className="evidence-explain">{ev.explanation}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Escalation Advice & Handoff Checklist */}
      <div className="section-card">
        <div className="section-heading">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <ArrowUpRight size={14} /> Escalation & Handoff Advice
          </span>
          <span className={`badge badge-${escalation.tier}`}>{escalation.tier} Route</span>
        </div>
        <div style={{ fontWeight: 700, fontSize: 13 }}>{escalation.targetTeam}</div>
        <div style={{ fontSize: 12.5, color: '#475569', marginTop: 3 }}>{escalation.reason}</div>
        <ul className="checklist">
          {escalation.handoffChecklist.map((step, idx) => {
            const key = `${ticket.id}-${idx}`;
            const isChecked = Boolean(checkedSteps[key]);
            return (
              <li key={key} className={isChecked ? 'checked' : ''}>
                <label>
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleStep(idx)}
                  />
                  <span>{step}</span>
                </label>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Recommended KB Articles */}
      <div className="section-card">
        <div className="section-heading">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <BookOpen size={14} /> Recommended Knowledge Base
          </span>
        </div>
        <div className="kb-row">
          {triage.recommendedKbIds.map((kbId) => {
            const article = KB_CATALOG[kbId];
            if (!article) return null;
            return (
              <button
                key={kbId}
                type="button"
                className="kb-btn"
                onClick={() => onOpenKb(article)}
              >
                <BookOpen size={13} />
                <span className="mono">{article.id}</span>
                <span>{article.category}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Raw Telemetry Signals */}
      <div>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ width: '100%', justifyContent: 'center' }}
          onClick={() => setShowRawJson((v) => !v)}
        >
          <Code2 size={14} />
          {showRawJson ? 'Hide Raw Telemetry JSON' : 'Inspect Raw Telemetry JSON'}
        </button>
        {showRawJson && (
          <pre className="raw-json">
            {JSON.stringify(
              {
                id: ticket.id,
                icp: ticket.icp,
                medicallyDependentCustomer: ticket.medicallyDependentCustomer,
                disconnectionRisk: ticket.disconnectionRisk,
                signals: ticket.signals
              },
              null,
              2
            )}
          </pre>
        )}
      </div>

      {triage.ruleId === 'RULE-999' && (
        <div
          style={{
            marginTop: 10,
            padding: 8,
            borderRadius: 6,
            background: '#fffbeb',
            border: '1px solid #fcd34d',
            fontSize: 12,
            color: '#92400e',
            display: 'flex',
            gap: 6
          }}
        >
          <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            Fallback <strong>RULE-999</strong> ensures ambiguous tickets are never guessed by a black-box model.
          </span>
        </div>
      )}
    </aside>
  );
};
