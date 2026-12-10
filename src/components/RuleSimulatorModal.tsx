import React, { useMemo, useState } from 'react';
import { FlaskConical, ShieldAlert, X } from 'lucide-react';
import { classifyTicket } from '../engine';
import type { MeterType, SupportTicket, SwitchStage } from '../engine';
import { Modal } from './Modal';

interface RuleSimulatorModalProps {
  open: boolean;
  clockIso: string;
  initialPreset?: 'mdc-switch' | 'sftp-outage' | 'rollover' | 'fallback';
  onClose: () => void;
}

interface SimState {
  medicallyDependentCustomer: boolean;
  disconnectionRisk: boolean;
  meterType: MeterType;
  switchStage: SwitchStage;
  switchAgeBusinessDays: number;
  sftpBatchStatus: 'OK' | 'FAILED' | 'STALLED';
  registryAckCode: string;
  affectedIcpCount: number;
  missingReadDays: number;
  mepCommsStatus: 'HEALTHY' | 'NO_SIGNAL' | 'MODEM_FAULT';
  invoiceVariancePct: number;
  invoiceAmountNzd: number;
  directDebitDueWithin24h: boolean;
  portalErrorCode: string;
}

const DEFAULT_SIM: SimState = {
  medicallyDependentCustomer: false,
  disconnectionRisk: false,
  meterType: 'AMI_HHR',
  switchStage: 'NT_SENT',
  switchAgeBusinessDays: 5,
  sftpBatchStatus: 'OK',
  registryAckCode: '',
  affectedIcpCount: 1,
  missingReadDays: 0,
  mepCommsStatus: 'HEALTHY',
  invoiceVariancePct: 0,
  invoiceAmountNzd: 240,
  directDebitDueWithin24h: false,
  portalErrorCode: ''
};

export const RuleSimulatorModal: React.FC<RuleSimulatorModalProps> = ({
  open,
  clockIso,
  initialPreset,
  onClose
}) => {
  const [state, setState] = useState<SimState>(() => {
    if (initialPreset === 'mdc-switch') {
      return {
        ...DEFAULT_SIM,
        medicallyDependentCustomer: true,
        switchStage: 'NT_SENT',
        switchAgeBusinessDays: 4
      };
    }
    return DEFAULT_SIM;
  });

  const syntheticTicket: SupportTicket = useMemo(
    () => ({
      id: 'SD-SIM-001',
      icp: '9990099999Z27C1',
      createdAt: '2026-03-18T11:00:00+13:00',
      summary: 'Interactive rule-engine test ticket (synthetic)',
      description: 'Live deterministic evaluation from user-selected telemetry signals.',
      region: 'Wellington',
      customerSegment: 'Residential',
      medicallyDependentCustomer: state.medicallyDependentCustomer,
      disconnectionRisk: state.disconnectionRisk,
      meterType: state.meterType,
      losingTraderCode: 'ZTR2',
      mepCode: 'ZMP1',
      distributorCode: 'ZDN2',
      signals: {
        switchStage: state.switchStage,
        switchAgeBusinessDays: state.switchAgeBusinessDays,
        sftpBatchStatus: state.sftpBatchStatus,
        registryAckCode: state.registryAckCode || null,
        affectedIcpCount: state.affectedIcpCount,
        missingReadDays: state.missingReadDays,
        mepCommsStatus: state.mepCommsStatus,
        invoiceVariancePct: state.invoiceVariancePct,
        invoiceAmountNzd: state.invoiceAmountNzd,
        directDebitDueWithin24h: state.directDebitDueWithin24h,
        portalErrorCode: state.portalErrorCode || null
      }
    }),
    [state]
  );

  const result = useMemo(
    () => classifyTicket(syntheticTicket, clockIso),
    [syntheticTicket, clockIso]
  );

  if (!open) return null;

  const applyPreset = (preset: 'mdc-switch' | 'sftp-outage' | 'rollover' | 'fallback') => {
    if (preset === 'mdc-switch') {
      setState({
        ...DEFAULT_SIM,
        medicallyDependentCustomer: true,
        switchStage: 'NT_SENT',
        switchAgeBusinessDays: 4
      });
    } else if (preset === 'sftp-outage') {
      setState({
        ...DEFAULT_SIM,
        sftpBatchStatus: 'FAILED',
        registryAckCode: 'SIM_E041_AUTH',
        affectedIcpCount: 15
      });
    } else if (preset === 'rollover') {
      setState({
        ...DEFAULT_SIM,
        switchStage: 'NONE',
        switchAgeBusinessDays: 0,
        invoiceVariancePct: 450,
        invoiceAmountNzd: 1550,
        directDebitDueWithin24h: true
      });
    } else {
      setState({
        ...DEFAULT_SIM,
        switchStage: 'NT_SENT',
        switchAgeBusinessDays: 1
      });
    }
  };

  return (
    <Modal titleId="sim-modal-title" onClose={onClose}>
      <div className="modal-sheet">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <FlaskConical size={18} />
            <div>
              <div id="sim-modal-title" style={{ fontWeight: 700, fontSize: 14 }}>
                Live Deterministic Rule Simulator (Zero LLM)
              </div>
              <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
                Toggle telemetry signals to verify explainable rule precedence, MDC overrides, and escalation routing.
              </div>
            </div>
          </div>
          <form method="dialog">
            <button type="submit" className="btn btn-ghost-dark">
              <X size={15} /> Close
            </button>
          </form>
        </div>

        <div className="modal-body">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#475569', alignSelf: 'center' }}>
              Quick Presets:
            </span>
            <button type="button" className="btn btn-secondary" onClick={() => applyPreset('mdc-switch')}>
              MDC Stuck Switch (P3 → P1)
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => applyPreset('sftp-outage')}>
              SFTP Auth Outage (L3 P1)
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => applyPreset('rollover')}>
              Billing Spike + Imminent DD (P1)
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => applyPreset('fallback')}>
              Below-Threshold Fallback (RULE-999)
            </button>
          </div>

          <div className="sim-grid">
            <div>
              <div className="section-card">
                <div className="section-heading">Customer & Safety Flags</div>
                <label className="form-check">
                  <input
                    type="checkbox"
                    checked={state.medicallyDependentCustomer}
                    onChange={(e) =>
                      setState((s) => ({ ...s, medicallyDependentCustomer: e.target.checked }))
                    }
                  />
                  <span>Medically Dependent Customer (MDC — MOD-MDC-01)</span>
                </label>
                <label className="form-check">
                  <input
                    type="checkbox"
                    checked={state.disconnectionRisk}
                    onChange={(e) =>
                      setState((s) => ({ ...s, disconnectionRisk: e.target.checked }))
                    }
                  />
                  <span>Active Disconnection Risk (MOD-DISC-02)</span>
                </label>
                <label className="form-check">
                  <input
                    type="checkbox"
                    checked={state.directDebitDueWithin24h}
                    onChange={(e) =>
                      setState((s) => ({ ...s, directDebitDueWithin24h: e.target.checked }))
                    }
                  />
                  <span>Direct Debit Scheduled Within 24 Hours</span>
                </label>
              </div>

              <div className="section-card">
                <div className="section-heading">Registry & Telemetry Signals</div>
                <div className="form-field">
                  <label htmlFor="sim-sftp-status">SFTP Batch Status</label>
                  <select
                    id="sim-sftp-status"
                    className="filter-select"
                    value={state.sftpBatchStatus}
                    onChange={(e) =>
                      setState((s) => ({
                        ...s,
                        sftpBatchStatus: e.target.value as SimState['sftpBatchStatus']
                      }))
                    }
                  >
                    <option value="OK">OK</option>
                    <option value="FAILED">FAILED</option>
                    <option value="STALLED">STALLED</option>
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="sim-ack-code">Synthetic Gateway ACK Code</label>
                  <select
                    id="sim-ack-code"
                    className="filter-select"
                    value={state.registryAckCode}
                    onChange={(e) => setState((s) => ({ ...s, registryAckCode: e.target.value }))}
                  >
                    <option value="">None (Accepted)</option>
                    <option value="SIM_E014_SCHEMA">SIM_E014_SCHEMA</option>
                    <option value="SIM_E027_LOCK">SIM_E027_LOCK</option>
                    <option value="SIM_E041_AUTH">SIM_E041_AUTH</option>
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div className="form-field">
                    <label htmlFor="sim-switch-stage">Switch Stage</label>
                    <select
                      id="sim-switch-stage"
                      className="filter-select"
                      value={state.switchStage}
                      onChange={(e) =>
                        setState((s) => ({ ...s, switchStage: e.target.value as SwitchStage }))
                      }
                    >
                      <option value="NONE">NONE</option>
                      <option value="NT_SENT">NT_SENT</option>
                      <option value="AN_RECEIVED">AN_RECEIVED</option>
                      <option value="CS_COMPLETED">CS_COMPLETED</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="sim-switch-age">Switch Age (Business Days)</label>
                    <input
                      id="sim-switch-age"
                      type="number"
                      min={0}
                      max={30}
                      className="filter-select"
                      value={state.switchAgeBusinessDays}
                      onChange={(e) =>
                        setState((s) => ({
                          ...s,
                          switchAgeBusinessDays: Number(e.target.value) || 0
                        }))
                      }
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div className="form-field">
                    <label htmlFor="sim-affected-icps">Affected ICP Count</label>
                    <input
                      id="sim-affected-icps"
                      type="number"
                      min={1}
                      max={100}
                      className="filter-select"
                      value={state.affectedIcpCount}
                      onChange={(e) =>
                        setState((s) => ({ ...s, affectedIcpCount: Number(e.target.value) || 1 }))
                      }
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="sim-invoice-variance">Invoice Variance (%)</label>
                    <input
                      id="sim-invoice-variance"
                      type="number"
                      min={0}
                      max={1000}
                      className="filter-select"
                      value={state.invoiceVariancePct}
                      onChange={(e) =>
                        setState((s) => ({ ...s, invoiceVariancePct: Number(e.target.value) || 0 }))
                      }
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div className="form-field">
                    <label htmlFor="sim-invoice-amount">Invoice Amount (NZD)</label>
                    <input
                      id="sim-invoice-amount"
                      type="number"
                      min={0}
                      max={10000}
                      className="filter-select"
                      value={state.invoiceAmountNzd}
                      onChange={(e) =>
                        setState((s) => ({ ...s, invoiceAmountNzd: Number(e.target.value) || 0 }))
                      }
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="sim-portal-error">Portal Error Code</label>
                    <select
                      id="sim-portal-error"
                      className="filter-select"
                      value={state.portalErrorCode}
                      onChange={(e) => setState((s) => ({ ...s, portalErrorCode: e.target.value }))}
                    >
                      <option value="">None</option>
                      <option value="MFA_LOCKOUT">MFA_LOCKOUT</option>
                      <option value="AUTH_401_ICP_UNLINKED">AUTH_401_ICP_UNLINKED</option>
                      <option value="SSO_503_GATEWAY">SSO_503_GATEWAY</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div className="section-card" style={{ background: '#ffffff' }}>
                <div className="section-heading">
                  <span>Live Classification Result</span>
                  <span className="badge badge-rule">{result.ruleId}</span>
                </div>
                <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
                  <span className={`badge badge-${result.priority}`}>
                    Priority {result.priority}
                  </span>
                  <span className={`badge badge-${result.escalation.tier}`}>
                    Escalate {result.escalation.tier}
                  </span>
                  <span className={`sla-pill ${result.sla.status}`}>SLA {result.sla.status}</span>
                </div>
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>{result.ruleName}</div>
                <div style={{ fontSize: 12.5, color: '#334155', marginBottom: 8 }}>
                  {result.rootCauseSummary}
                </div>
                <div style={{ fontSize: 12, color: '#475569', marginBottom: 8 }}>
                  <strong>Target Queue:</strong> {result.escalation.targetTeam}
                </div>
                <div style={{ fontSize: 12, color: '#475569' }}>
                  <strong>Recommended KBs:</strong>{' '}
                  <span className="mono">{result.recommendedKbIds.join(', ')}</span>
                </div>

                {result.modifiersApplied.length > 0 && (
                  <div
                    style={{
                      marginTop: 10,
                      padding: 8,
                      borderRadius: 6,
                      background: '#faf5ff',
                      border: '1px solid #d8b4fe',
                      fontSize: 12
                    }}
                  >
                    <div style={{ fontWeight: 700, color: '#6d28d9', display: 'flex', gap: 5 }}>
                      <ShieldAlert size={14} /> {result.modifiersApplied[0].id}:{' '}
                      {result.modifiersApplied[0].fromPriority} → {result.modifiersApplied[0].toPriority}
                    </div>
                    <div style={{ color: '#4c1d95', marginTop: 3 }}>
                      {result.modifiersApplied[0].reason}
                    </div>
                  </div>
                )}

                <div className="evidence-list" style={{ marginTop: 10 }}>
                  {result.matchedEvidence.map((ev, idx) => (
                    <div className="evidence-item" key={idx}>
                      <div className="evidence-head">
                        <span className="evidence-field">{ev.field}</span>
                        <span>=</span>
                        <span className="evidence-val">{ev.observedValue}</span>
                      </div>
                      <p className="evidence-explain">{ev.explanation}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
