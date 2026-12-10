import React, { useCallback, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Clock,
  FlaskConical,
  ListFilter,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  Zap
} from 'lucide-react';
import { KB_CATALOG } from './data/kbCatalog';
import type { KbArticle } from './data/kbCatalog';
import ticketsRaw from './data/tickets.json';
import {
  DEFAULT_SNAPSHOT_CLOCK_ISO,
  formatDurationMinutes,
  PRIORITY_RANK,
  triageQueue,
  TRIAGE_RULES
} from './engine';
import type { EscalationTier, Priority, SlaStatus, SupportTicket } from './engine';
import { KbModal } from './components/KbModal';
import { RuleCatalogView } from './components/RuleCatalogView';
import { RuleSimulatorModal } from './components/RuleSimulatorModal';
import { TicketInspector } from './components/TicketInspector';
import { useEscapeKey } from './components/useEscapeKey';

const SYNTHETIC_TICKETS = ticketsRaw as SupportTicket[];

interface DemoStep {
  title: string;
  description: string;
  ticketId: string;
}

const DEMO_STEPS: DemoStep[] = [
  {
    title: 'Step 1/4: Breached P1 Registry SFTP Outage (L3)',
    description:
      'RULE-001 detects synthetic gateway error SIM_E041_AUTH blocking multiple ICPs, highlights SLA BREACHED in crimson, and provides an L3 handoff checklist + KB-102.',
    ticketId: 'SD-1001'
  },
  {
    title: 'Step 2/4: Medically Dependent Customer (MDC) Safety Override',
    description:
      'SD-1011 is a stuck NT switch with disconnection risk (base P2), elevated to P1 by workbench policy MOD-MDC-01 (inspired by Part 11A Consumer Care Obligations) with external SLA pause disabled.',
    ticketId: 'SD-1011'
  },
  {
    title: 'Step 3/4: Billing Rollover Spike + Imminent Direct Debit',
    description:
      'RULE-004 detects a 400%+ bill spike with a >= $1,000 NZD direct debit due within 24h, elevating to P1 so L2 suppresses collection immediately.',
    ticketId: 'SD-1045'
  },
  {
    title: 'Step 4/4: Honest Fallback (RULE-999) — No Hallucination',
    description:
      'SD-1117 has a 42% seasonal winter bill increase below defect thresholds. Rather than guessing, RULE-999 surfaces near-miss signals for manual L2 review.',
    ticketId: 'SD-1117'
  }
];

function shiftClockIso(baseIso: string, offsetMinutes: number): string {
  const shiftedMs = Date.parse(baseIso) + offsetMinutes * 60000;
  const nzOffsetMs = 13 * 60 * 60 * 1000;
  const local = new Date(shiftedMs + nzOffsetMs);
  const yyyy = local.getUTCFullYear();
  const mm = String(local.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(local.getUTCDate()).padStart(2, '0');
  const hh = String(local.getUTCHours()).padStart(2, '0');
  const mi = String(local.getUTCMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}:00+13:00`;
}

function formatClockDisplay(iso: string): string {
  return iso.replace('T', ' ').replace(':00+13:00', ' NZDT');
}

export const App: React.FC = () => {
  const params =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const initialTab = params?.get('tab') === 'rules' ? 'rules' : 'queue';
  // Deep-link params are untrusted input: accept only whole-number demo steps in range
  // and KB IDs that are the catalog's own keys (not inherited props like "constructor").
  const initialDemoParam = params?.get('demo') ?? null;
  const initialDemoIdx =
    initialDemoParam !== null && /^\d+$/.test(initialDemoParam) &&
    Number(initialDemoParam) < DEMO_STEPS.length
      ? Number(initialDemoParam)
      : null;
  const initialTicket =
    params?.get('ticket') ||
    (initialDemoIdx !== null ? DEMO_STEPS[initialDemoIdx].ticketId : 'SD-1001');
  const initialKbParam = params?.get('kb');
  const initialKb =
    initialKbParam && Object.hasOwn(KB_CATALOG, initialKbParam) ? KB_CATALOG[initialKbParam] : null;
  const initialSim = params?.get('sim') === 'open' || params?.get('sim') === 'mdc';
  const initialSimPreset = params?.get('sim') === 'mdc' ? 'mdc-switch' : undefined;

  const [activeTab, setActiveTab] = useState<'queue' | 'rules'>(initialTab);
  const [clockOffsetMin, setClockOffsetMin] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | Priority>('ALL');
  const [slaFilter, setSlaFilter] = useState<'ALL' | SlaStatus>('ALL');
  const [tierFilter, setTierFilter] = useState<'ALL' | EscalationTier>('ALL');
  const [ruleFilter, setRuleFilter] = useState<string>('ALL');
  const [mdcOnly, setMdcOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'sla_urgent' | 'priority' | 'id'>('sla_urgent');
  const [selectedId, setSelectedId] = useState<string>(initialTicket);
  const [activeKb, setActiveKb] = useState<KbArticle | null>(initialKb);
  const [simOpen, setSimOpen] = useState<boolean>(initialSim);
  const [demoStepIdx, setDemoStepIdx] = useState<number | null>(initialDemoIdx);

  const currentClockIso = useMemo(
    () => shiftClockIso(DEFAULT_SNAPSHOT_CLOCK_ISO, clockOffsetMin),
    [clockOffsetMin]
  );

  const triagedAll = useMemo(
    () => triageQueue(SYNTHETIC_TICKETS, currentClockIso),
    [currentClockIso]
  );

  const kpis = useMemo(() => {
    let p1 = 0;
    let breached = 0;
    let atRisk = 0;
    let l3 = 0;
    let mdc = 0;
    for (const item of triagedAll) {
      if (item.triage.priority === 'P1') p1 += 1;
      if (item.triage.sla.status === 'BREACHED') breached += 1;
      if (item.triage.sla.status === 'AT_RISK') atRisk += 1;
      if (item.triage.escalation.tier === 'L3') l3 += 1;
      if (item.ticket.medicallyDependentCustomer) mdc += 1;
    }
    return { total: triagedAll.length, p1, breached, atRisk, l3, mdc };
  }, [triagedAll]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = triagedAll.filter(({ ticket, triage }) => {
      if (priorityFilter !== 'ALL' && triage.priority !== priorityFilter) return false;
      if (slaFilter !== 'ALL' && triage.sla.status !== slaFilter) return false;
      if (tierFilter !== 'ALL' && triage.escalation.tier !== tierFilter) return false;
      if (ruleFilter !== 'ALL' && triage.ruleId !== ruleFilter) return false;
      if (mdcOnly && !ticket.medicallyDependentCustomer) return false;
      if (q) {
        const haystack = [
          ticket.id,
          ticket.icp,
          ticket.summary,
          ticket.region,
          triage.ruleId,
          triage.ruleName,
          triage.escalation.targetTeam
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const slaOrder: Record<SlaStatus, number> = {
      BREACHED: 0,
      AT_RISK: 1,
      ON_TRACK: 2,
      PAUSED_EXTERNAL: 3
    };

    return [...list].sort((a, b) => {
      if (sortBy === 'id') {
        return a.ticket.id.localeCompare(b.ticket.id);
      }
      if (sortBy === 'priority') {
        const pr = PRIORITY_RANK[a.triage.priority] - PRIORITY_RANK[b.triage.priority];
        if (pr !== 0) return pr;
        return a.triage.sla.remainingMinutes - b.triage.sla.remainingMinutes;
      }
      // Default: Most urgent SLA first (BREACHED -> AT_RISK -> ON_TRACK -> PAUSED), then remaining time
      const sDiff = slaOrder[a.triage.sla.status] - slaOrder[b.triage.sla.status];
      if (sDiff !== 0) return sDiff;
      return a.triage.sla.remainingMinutes - b.triage.sla.remainingMinutes;
    });
  }, [triagedAll, searchQuery, priorityFilter, slaFilter, tierFilter, ruleFilter, mdcOnly, sortBy]);

  const selectedItem = useMemo(() => {
    const inFiltered = filtered.find((item) => item.ticket.id === selectedId);
    if (inFiltered) return inFiltered;
    // Never show an unrelated ticket's evidence when the filters match nothing.
    return filtered[0] ?? null;
  }, [filtered, selectedId]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    priorityFilter !== 'ALL' ||
    slaFilter !== 'ALL' ||
    tierFilter !== 'ALL' ||
    ruleFilter !== 'ALL' ||
    mdcOnly;

  // One Escape handler for the dialog stack: the Rule Simulator renders after the KB reader
  // (same z-index), so it is the top layer and must close first.
  const closeTopDialog = useCallback(() => {
    if (simOpen) {
      setSimOpen(false);
    } else {
      setActiveKb(null);
    }
  }, [simOpen]);
  useEscapeKey(simOpen || activeKb !== null, closeTopDialog);

  const resetFilters = () => {
    setSearchQuery('');
    setPriorityFilter('ALL');
    setSlaFilter('ALL');
    setTierFilter('ALL');
    setRuleFilter('ALL');
    setMdcOnly(false);
  };

  const startDemo = () => {
    resetFilters();
    setActiveTab('queue');
    setClockOffsetMin(0);
    setDemoStepIdx(0);
    setSelectedId(DEMO_STEPS[0].ticketId);
  };

  const goDemoStep = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= DEMO_STEPS.length) {
      setDemoStepIdx(null);
      return;
    }
    setDemoStepIdx(nextIdx);
    setSelectedId(DEMO_STEPS[nextIdx].ticketId);
  };

  return (
    <div>
      {/* Operations Header */}
      <header className="app-header">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            <Zap size={18} />
          </div>
          <div>
            <h1 className="brand-title">
              SwitchDesk NZ
              <span className="fictional-tag">Rimu Energy · Fictional NZ Retailer</span>
            </h1>
            <p className="brand-subtitle">
              Deterministic L2 Application Support Triage Workbench · Evidence-Based Root Cause & SLA Queue
            </p>
          </div>
        </div>

        <div className="header-actions">
          <div className="clock-box" title="Simulated queue snapshot clock so static demos remain deterministic">
            <Clock size={14} />
            <span className="mono">{formatClockDisplay(currentClockIso)}</span>
            <button
              type="button"
              className="clock-btn"
              onClick={() => setClockOffsetMin((m) => m + 60)}
            >
              +1h
            </button>
            <button
              type="button"
              className="clock-btn"
              onClick={() => setClockOffsetMin((m) => m + 240)}
            >
              +4h
            </button>
            {clockOffsetMin !== 0 && (
              <button
                type="button"
                className="clock-btn"
                onClick={() => setClockOffsetMin(0)}
                title="Reset snapshot clock"
              >
                <RotateCcw size={11} />
              </button>
            )}
          </div>

          <button type="button" className="btn btn-ghost-dark" onClick={startDemo}>
            <Play size={14} /> Guided Walkthrough
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setSimOpen(true)}>
            <FlaskConical size={14} /> Test Rule Engine
          </button>
        </div>
      </header>

      {/* Synthetic Transparency Strip */}
      <div className="transparency-bar">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <ShieldCheck size={15} />
          <strong>100% Synthetic Data & Deterministic Rules (No LLM):</strong> A simplified model inspired by
          NZ electricity retail ops — all 120 tickets, 999-prefixed ICPs, and Z-prefixed codes (ZRMU / ZTR1–4 / ZMP1–3 / ZDN1–4) are fictional.
        </span>
        <span className="mono" style={{ fontSize: 11.5 }}>
          Engine: 10 ordered rules + 2 safety modifiers + RULE-999 fallback
        </span>
      </div>

      {/* Optional Guided Walkthrough Banner */}
      {demoStepIdx !== null && (
        <div className="demo-banner">
          <div className="demo-banner-text">
            <span className="demo-step-pill">{DEMO_STEPS[demoStepIdx].title}</span>
            <span>{DEMO_STEPS[demoStepIdx].description}</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              className="btn btn-ghost-dark"
              disabled={demoStepIdx === 0}
              onClick={() => goDemoStep(demoStepIdx - 1)}
            >
              Prev
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => goDemoStep(demoStepIdx + 1)}
            >
              {demoStepIdx === DEMO_STEPS.length - 1 ? 'Finish' : 'Next Highlight →'}
            </button>
          </div>
        </div>
      )}

      <main className="main-shell">
        {/* View Switcher */}
        <div className="view-tabs">
          <div className="tab-list" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'queue'}
              className={`tab-btn ${activeTab === 'queue' ? 'active' : ''}`}
              onClick={() => setActiveTab('queue')}
            >
              <Activity size={14} /> Live L2 Queue ({kpis.total})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'rules'}
              className={`tab-btn ${activeTab === 'rules' ? 'active' : ''}`}
              onClick={() => setActiveTab('rules')}
            >
              <BookOpen size={14} /> Rule Catalog ({TRIAGE_RULES.length} + Fallback)
            </button>
          </div>

          <div style={{ fontSize: 12, color: '#64748b' }}>
            Click any KPI card to filter · Click any row to inspect matched evidence
          </div>
        </div>

        {/* KPI Summary Strip */}
        <section className="kpi-grid" aria-label="Queue KPI Summary">
          <button
            type="button"
            className={`kpi-card ${!hasActiveFilters ? 'active' : ''}`}
            onClick={() => {
              resetFilters();
              setActiveTab('queue');
            }}
          >
            <div className="kpi-label">Total Synthetic Queue</div>
            <div className="kpi-value">{kpis.total}</div>
            <div className="kpi-sub">100% deterministic triage</div>
          </button>

          <button
            type="button"
            className={`kpi-card danger ${slaFilter === 'BREACHED' ? 'active' : ''}`}
            onClick={() => {
              resetFilters();
              setSlaFilter('BREACHED');
              setActiveTab('queue');
            }}
          >
            <div className="kpi-label">SLA Breached</div>
            <div className="kpi-value" style={{ color: '#b91c1c' }}>
              {kpis.breached}
            </div>
            <div className="kpi-sub">Immediate L2/L3 action</div>
          </button>

          <button
            type="button"
            className={`kpi-card warning ${slaFilter === 'AT_RISK' ? 'active' : ''}`}
            onClick={() => {
              resetFilters();
              setSlaFilter('AT_RISK');
              setActiveTab('queue');
            }}
          >
            <div className="kpi-label">SLA At Risk (&gt;=75%)</div>
            <div className="kpi-value" style={{ color: '#b45309' }}>
              {kpis.atRisk}
            </div>
            <div className="kpi-sub">Approaching resolution target</div>
          </button>

          <button
            type="button"
            className={`kpi-card critical ${priorityFilter === 'P1' ? 'active' : ''}`}
            onClick={() => {
              resetFilters();
              setPriorityFilter('P1');
              setActiveTab('queue');
            }}
          >
            <div className="kpi-label">P1 Critical</div>
            <div className="kpi-value" style={{ color: '#b91c1c' }}>
              {kpis.p1}
            </div>
            <div className="kpi-sub">4h SLA · No external pause</div>
          </button>

          <button
            type="button"
            className={`kpi-card ${tierFilter === 'L3' ? 'active' : ''}`}
            onClick={() => {
              resetFilters();
              setTierFilter('L3');
              setActiveTab('queue');
            }}
          >
            <div className="kpi-label">L3 Escalations</div>
            <div className="kpi-value">{kpis.l3}</div>
            <div className="kpi-sub">Integration / Rating / SSO</div>
          </button>

          <button
            type="button"
            className={`kpi-card mdc ${mdcOnly ? 'active' : ''}`}
            onClick={() => {
              resetFilters();
              setMdcOnly(true);
              setActiveTab('queue');
            }}
          >
            <div className="kpi-label">MDC Protected</div>
            <div className="kpi-value" style={{ color: '#6d28d9' }}>
              {kpis.mdc}
            </div>
            <div className="kpi-sub">Part 11A-inspired override</div>
          </button>
        </section>

        {activeTab === 'rules' ? (
          <RuleCatalogView
            triaged={triagedAll}
            onFilterByRule={(ruleId) => {
              resetFilters();
              setRuleFilter(ruleId);
              setActiveTab('queue');
            }}
            onOpenKb={(article) => setActiveKb(article)}
          />
        ) : (
          <>
            {/* Search & Faceted Filters */}
            <section className="filter-bar" aria-label="Queue Filters">
              <div className="search-wrap">
                <Search size={14} className="search-icon" />
                <input
                  type="text"
                  className="search-input"
                  placeholder="Search ticket ID (SD-1001), ICP (999...), summary, region, or rule..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <select
                className="filter-select"
                aria-label="Filter by Priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | Priority)}
              >
                <option value="ALL">Priority: All</option>
                <option value="P1">P1 Critical</option>
                <option value="P2">P2 High</option>
                <option value="P3">P3 Medium</option>
                <option value="P4">P4 Low</option>
              </select>

              <select
                className="filter-select"
                aria-label="Filter by SLA Status"
                value={slaFilter}
                onChange={(e) => setSlaFilter(e.target.value as 'ALL' | SlaStatus)}
              >
                <option value="ALL">SLA: All</option>
                <option value="BREACHED">Breached</option>
                <option value="AT_RISK">At Risk</option>
                <option value="ON_TRACK">On Track</option>
                <option value="PAUSED_EXTERNAL">Paused (External)</option>
              </select>

              <select
                className="filter-select"
                aria-label="Filter by Escalation Tier"
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value as 'ALL' | EscalationTier)}
              >
                <option value="ALL">Escalation: All</option>
                <option value="L1">L1 Service Desk</option>
                <option value="L2">L2 App Support</option>
                <option value="L3">L3 Engineering</option>
              </select>

              <select
                className="filter-select"
                aria-label="Filter by Rule"
                value={ruleFilter}
                onChange={(e) => setRuleFilter(e.target.value)}
              >
                <option value="ALL">Rule: All</option>
                {TRIAGE_RULES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id} ({r.category})
                  </option>
                ))}
                <option value="RULE-999">RULE-999 (Unclassified)</option>
              </select>

              <select
                className="filter-select"
                aria-label="Sort Queue"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'sla_urgent' | 'priority' | 'id')}
              >
                <option value="sla_urgent">Sort: Most Urgent SLA</option>
                <option value="priority">Sort: Priority P1–P4</option>
                <option value="id">Sort: Ticket ID</option>
              </select>

              <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                <ListFilter size={14} /> Reset
              </button>
            </section>

            {/* Split-Pane Queue + Inspector */}
            <div className="workbench-grid">
              <section className="queue-panel" aria-label="Triaged Ticket Queue">
                <div className="queue-header">
                  <span>
                    Showing <strong>{filtered.length}</strong> of <strong>{triagedAll.length}</strong>{' '}
                    synthetic tickets
                  </span>
                  <span>Red stripe = SLA Breached · Amber stripe = At Risk (&gt;=75%)</span>
                </div>
                <div className="queue-scroll">
                  <table className="queue-table">
                    <thead>
                      <tr>
                        <th>Ticket / ICP</th>
                        <th>Pri</th>
                        <th>Summary & Root Cause Rule</th>
                        <th>SLA Status</th>
                        <th>Tier</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map(({ ticket, triage }) => {
                        const isSelected = selectedItem?.ticket.id === ticket.id;
                        const slaLabel =
                          triage.sla.status === 'PAUSED_EXTERNAL'
                            ? 'PAUSED'
                            : triage.sla.status === 'BREACHED'
                              ? `-${formatDurationMinutes(triage.sla.remainingMinutes)}`
                              : formatDurationMinutes(triage.sla.remainingMinutes);

                        return (
                          <tr
                            key={ticket.id}
                            className={`queue-row sla-${triage.sla.status} ${isSelected ? 'selected' : ''}`}
                            onClick={() => {
                              setSelectedId(ticket.id);
                              setDemoStepIdx(null);
                            }}
                          >
                            <td className="ticket-id-cell">
                              <div className="ticket-id-main">
                                {ticket.id}
                                {ticket.medicallyDependentCustomer && (
                                  <span className="badge badge-mdc">MDC</span>
                                )}
                              </div>
                              <div className="ticket-icp">{ticket.icp}</div>
                            </td>
                            <td>
                              <span className={`badge badge-${triage.priority}`}>{triage.priority}</span>
                            </td>
                            <td>
                              <div className="ticket-summary-text">{ticket.summary}</div>
                              <div className="ticket-meta-line">
                                <span className="mono">{triage.ruleId}</span>
                                <span>·</span>
                                <span>{ticket.region}</span>
                                <span>·</span>
                                <span className="mono">{triage.recommendedKbIds.join(', ')}</span>
                              </div>
                            </td>
                            <td>
                              <span className={`sla-pill ${triage.sla.status}`}>{slaLabel}</span>
                            </td>
                            <td>
                              <span className={`badge badge-${triage.escalation.tier}`}>
                                {triage.escalation.tier}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      {filtered.length === 0 && (
                        <tr>
                          <td colSpan={5} style={{ textAlign: 'center', padding: 28, color: '#64748b' }}>
                            No synthetic tickets match the current filter combination.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <TicketInspector item={selectedItem} onOpenKb={(article) => setActiveKb(article)} />
            </div>
          </>
        )}

        <footer className="app-footer">
          <span>
            SwitchDesk NZ · Portfolio project for NZ Application Support / Implementation roles · Fictional retailer:
            Rimu Energy
          </span>
          <span>
            Synthetic dataset only · Zero production metrics · Deterministic TypeScript rule engine (no LLM)
          </span>
        </footer>
      </main>

      <KbModal article={activeKb} onClose={() => setActiveKb(null)} />
      <RuleSimulatorModal
        open={simOpen}
        clockIso={currentClockIso}
        initialPreset={initialSimPreset}
        onClose={() => setSimOpen(false)}
      />
    </div>
  );
};

export default App;
