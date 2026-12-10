import React from 'react';
import { BookOpen, Filter, ShieldAlert } from 'lucide-react';
import { KB_CATALOG } from '../data/kbCatalog';
import type { KbArticle } from '../data/kbCatalog';
import { TRIAGE_RULES } from '../engine';
import type { TriagedTicket } from '../engine';

interface RuleCatalogViewProps {
  triaged: TriagedTicket[];
  onFilterByRule: (ruleId: string) => void;
  onOpenKb: (article: KbArticle) => void;
}

export const RuleCatalogView: React.FC<RuleCatalogViewProps> = ({
  triaged,
  onFilterByRule,
  onOpenKb
}) => {
  const counts = new Map<string, number>();
  for (const item of triaged) {
    counts.set(item.triage.ruleId, (counts.get(item.triage.ruleId) ?? 0) + 1);
  }

  return (
    <div>
      <div className="section-card modifier-alert" style={{ marginBottom: 14 }}>
        <div className="section-heading" style={{ color: '#6d28d9' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <ShieldAlert size={15} /> Cross-Cutting Deterministic Safety Modifiers (Applied After Rule Match)
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 10 }}>
          <div style={{ background: '#ffffff', padding: 10, borderRadius: 6, border: '1px solid #d8b4fe' }}>
            <div className="mono" style={{ fontWeight: 700, fontSize: 12, color: '#6d28d9' }}>
              MOD-MDC-01 · Medically Dependent Customer (MDC) Override
            </div>
            <div style={{ fontSize: 12.5, color: '#334155', marginTop: 4 }}>
              Any MDC account facing active switching, SFTP failure, dunning, or disconnection risk is automatically
              upgraded to <strong>P1 Critical</strong>, blocks SLA external pause, and routes at least to <strong>L2</strong>.
            </div>
          </div>
          <div style={{ background: '#ffffff', padding: 10, borderRadius: 6, border: '1px solid #d8b4fe' }}>
            <div className="mono" style={{ fontWeight: 700, fontSize: 12, color: '#6d28d9' }}>
              MOD-DISC-02 · Active Disconnection Risk Elevation
            </div>
            <div style={{ fontSize: 12.5, color: '#334155', marginTop: 4 }}>
              Any non-MDC ticket with <code>disconnectionRisk == true</code> and base priority P3/P4 is automatically
              upgraded to <strong>P2 High</strong> to ensure payment/dunning hold before cut-off.
            </div>
          </div>
        </div>
      </div>

      <div className="rules-grid">
        {TRIAGE_RULES.map((rule) => {
          const hitCount = counts.get(rule.id) ?? 0;
          return (
            <article key={rule.id} className="rule-card">
              <div className="rule-card-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span className="badge badge-rule">
                    #{rule.order} · {rule.id}
                  </span>
                  <span className={`badge badge-${rule.defaultPriority}`}>
                    Default {rule.defaultPriority}
                  </span>
                  <span className={`badge badge-${rule.defaultEscalationTier}`}>
                    {rule.defaultEscalationTier}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={() => onFilterByRule(rule.id)}
                >
                  <Filter size={12} /> {hitCount} tickets
                </button>
              </div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{rule.name}</div>
              <div style={{ fontSize: 12.5, color: '#475569' }}>{rule.description}</div>
              <div className="rule-condition-code">{rule.conditionSummary}</div>
              <div className="kb-row">
                {rule.recommendedKbIds.map((kbId) => {
                  const article = KB_CATALOG[kbId];
                  if (!article) return null;
                  return (
                    <button
                      key={kbId}
                      type="button"
                      className="kb-btn"
                      style={{ padding: '4px 8px', fontSize: 11.5 }}
                      onClick={() => onOpenKb(article)}
                    >
                      <BookOpen size={12} /> {article.id}
                    </button>
                  );
                })}
              </div>
            </article>
          );
        })}

        {/* Fallback RULE-999 Card */}
        <article className="rule-card" style={{ borderStyle: 'dashed', background: '#fffdf7' }}>
          <div className="rule-card-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="badge badge-rule">#999 · RULE-999</span>
              <span className="badge badge-P3">Default P3</span>
              <span className="badge badge-L2">L2</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '4px 9px', fontSize: 11.5 }}
              onClick={() => onFilterByRule('RULE-999')}
            >
              <Filter size={12} /> {counts.get('RULE-999') ?? 0} tickets
            </button>
          </div>
          <div style={{ fontWeight: 700, fontSize: 14 }}>Unclassified — Manual L2 Investigation Fallback</div>
          <div style={{ fontSize: 12.5, color: '#475569' }}>
            Guarantees zero silent guesses when structured signals fall below deterministic rule thresholds. Surfaces
            partial near-miss signals to help the L2 analyst decide whether to inspect raw logs or add a new rule.
          </div>
          <div className="rule-condition-code">NO_PRIOR_RULE_MATCHED</div>
        </article>
      </div>
    </div>
  );
};
