# Incident Postmortem: INC-2026-014 — Registry SFTP Outbound Switch Batch Stall

> **[FICTIONAL / SYNTHETIC PORTFOLIO SCENARIO]**
> This postmortem describes a simulated P1 integration incident at **Rimu Energy (`ZRMU`, Fictional)**. It is **a simplified model inspired by** NZ electricity switching operations. All dates, ICP counts, synthetic participant codes (`ZRMU`, `ZTR1`, `ZTR2`), synthetic ACK codes (`SIM_E041_AUTH`), and personnel roles are fictional.

- **Incident ID:** `INC-2026-014`
- **Severity:** P1 (Critical)
- **Date:** 2026-03-04 (NZDT, UTC+13)
- **Total Duration:** 2 hours 48 minutes (08:12 – 11:00 NZDT)
- **Services Affected:** Outbound Registry SFTP Switch Gateway (`NT`, `AN`, `CS` file processor)
- **Synthetic Customer Impact:** 23 fictional ICP switch files delayed by up to 3 hours; 2 Medically Dependent Consumer (MDC) move-in switches flagged for manual verification; zero supply interruptions in the simulated scenario.

---

## 1. Executive Summary

On 2026-03-04 at 08:12 NZDT, Rimu Energy's simulated outbound Registry SFTP gateway began failing to transmit switch batch files following an automated overnight credential rotation. Automated retries exhausted after three attempts without paging L3 Integration Engineering directly. L2 Support spotted the pattern via incoming customer switch inquiries at 08:55 NZDT, declared a P1 incident, isolated MDC accounts, and partnered with L3 Engineering to restore SFTP authentication and replay all 23 queued switch files by 11:00 NZDT.

---

## 2. Timeline (NZDT, UTC+13)

| Time | Actor | Event |
| :--- | :--- | :--- |
| **08:00** | Automation | Scheduled SFTP client SSH key rotation ran in gateway vault. |
| **08:12** | Gateway | First morning outbound `NT`/`CS` batch (`NT_ZRMU_20260304_01.csv`, 11 ICPs) failed upload with synthetic error `SIM_E041_AUTH` (new public key fingerprint not yet activated on simulated partner profile). |
| **08:42** | Gateway | Second batch (12 ICPs) stalled behind dead-letter retry lock; 23 ICPs queued. |
| **08:55** | L2 Support | L2 analyst triaged 3 related switch tickets, inspected gateway ACK queue, and identified systemic `SIM_E041_AUTH` batch stall affecting 23 ICPs (including 2 MDC move-ins). |
| **09:02** | L2 Support | Declared P1 incident (`INC-2026-014`), alerted L1 Priority Care for the 2 MDC accounts, and escalated handoff packet to L3 Integration Engineering. |
| **09:20** | L3 Engineering | Confirmed rotated SSH public key had not propagated to SFTP allowlist; initiated rollback to previous valid keypair. |
| **09:58** | L3 Engineering | Rolled back active SFTP keypair and confirmed passing SFTP handshake check. |
| **10:15** | L2 + L3 | Replayed queued batch files in controlled waves (MDC ICPs prioritized first). All 23 files returned accepted ACKs. |
| **10:45** | L2 Support | Audited CRM switch stages and confirmed all 23 ICPs transitioned to `NT_SENT` or `CS_COMPLETED`. |
| **11:00** | Incident Lead | Confirmed next scheduled hourly batch succeeded; closed `INC-2026-014`. |

---

## 3. Root Cause Analysis (5 Whys)

1. **Why did 23 ICP switches stall?**
   The outbound Registry SFTP gateway failed authentication (`SIM_E041_AUTH`) on consecutive morning batches and placed files into the dead-letter queue.
2. **Why did authentication fail?**
   An automated SSH key rotation replaced the active private key at 08:00 NZDT before the corresponding new public key was confirmed active on the partner SFTP endpoint.
3. **Why wasn't the mismatch caught before morning switch batches ran?**
   The key-rotation script validated vault write success but did not execute a non-destructive SFTP handshake canary test before swapping the active key pointer.
4. **Why did L2 discover the failure 43 minutes later through tickets instead of an automated page?**
   Monitoring alerted on SFTP process crashes (`exit != 0`), but logged `SIM_E041_AUTH` as a warning-level retry event rather than a P1 dead-letter alert.
5. **Why did triage initially treat individual tickets as losing-trader delays?**
   L2 lacked a deterministic rule prioritizing SFTP batch/ACK errors (`RULE-001`) ahead of generic stuck-switch age checks (`RULE-002`).

---

## 4. What Went Well vs. What Didn't

### What Went Well
- **Prompt MDC containment:** Once identified at 08:55, both Medically Dependent Consumer switches were isolated within 7 minutes and prioritized first during replay.
- **Idempotent replay:** Batch replay avoided duplicate `NT` files when draining the dead-letter queue.
- **Structured L2 -> L3 handoff:** Batch filenames, synthetic ACK codes, and affected ICP counts gave L3 the evidence needed to isolate the SSH key rotation in under 20 minutes.

### What Didn't Go Well
- **43-minute detection blind spot:** Silent dead-letter queuing masked a systemic integration outage until customer-facing tickets surfaced.
- **Unverified credential cutover:** Key rotation lacked dual-key overlap and pre-cutover SFTP handshake verification.

---

## 5. Follow-Up Action Items

| ID | Action Item | Owner | Priority | Status |
| :--- | :--- | :--- | :--- | :--- |
| **AI-01** | Add deterministic rule `RULE-001` in `switchdesk-nz` so `sftpBatchStatus == FAILED` or `SIM_E041_AUTH` evaluates before `RULE-002` and triggers P1 when `affectedIcpCount >= 5`. | L2 App Support | High | **Done** (`src/engine/rules.ts`) |
| **AI-02** | Add pre-cutover SFTP canary handshake check to credential rotation job; abort swap on non-zero auth check. | L3 Integration Eng | High | Planned |
| **AI-03** | Emit P1 pager alert whenever Registry SFTP dead-letter queue >= 5 files or any `SIM_E041_AUTH` event is logged. | L3 Integration Eng | High | Planned |
| **AI-04** | Document SFTP ACK inspection commands and L3 handoff template in L2 Switching Runbook (`RB-SW-001`). | L2 Registry Ops | Medium | **Done** (`docs/runbooks/icp-switch-stuck-runbook.md`) |
