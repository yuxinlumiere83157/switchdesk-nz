# Incident Postmortem: INC-2026-014 — Registry SFTP Outbound Switch Batch Stall

> **[FICTIONAL / SYNTHETIC PORTFOLIO SCENARIO]**
> This postmortem describes a simulated P1 integration incident at **Rimu Energy (Fictional)**. All dates, ICP counts, participant codes (`RIMU`, `KAKA`, `WEKA`), and personnel roles are synthetic and created to demonstrate blameless incident analysis practices.

- **Incident ID:** `INC-2026-014`
- **Severity:** P1 (Critical)
- **Date:** 2026-03-04 (NZDT, UTC+13)
- **Total Duration:** 2 hours 48 minutes (08:12 – 11:00 NZDT)
- **Services Affected:** Outbound Electricity Registry SFTP Switch Gateway (`NT`, `AN`, `CS` file processor)
- **Synthetic Customer Impact:** 23 fictional ICP switch files delayed by up to 3 hours; 2 Medically Dependent Customer (MDC) move-in switches flagged for manual verification; zero supply interruptions and zero corrupted Registry records.

---

## 1. Executive Summary

On 2026-03-04 at 08:12 NZDT, Rimu Energy's scheduled outbound Registry SFTP gateway began failing to transmit switch batch files following an automated overnight credential rotation combined with a latent checksum validation regression. Automated retries exhausted silently after three attempts without paging L3 Integration Engineering directly. L2 Support spotted the spike via incoming customer switch inquiries at 08:55 NZDT, declared a P1 incident, contained MDC accounts, and partnered with L3 Engineering to restore SFTP authentication and replay all 23 queued switch files cleanly by 11:00 NZDT.

---

## 2. Timeline (NZDT, UTC+13)

| Time | Actor | Event |
| :--- | :--- | :--- |
| **08:00** | Automation | Scheduled SFTP client SSH key rotation ran in production gateway vault. |
| **08:12** | Gateway | First morning outbound `NT`/`CS` batch (`NT_RIMU_20260304_01.csv`, 11 ICPs) failed upload with `E041_AUTH_EXPIRED` (public key fingerprint not yet activated on simulated Registry partner profile). |
| **08:42** | Gateway | Second batch (12 ICPs) stalled behind dead-letter retry lock; 23 ICPs now queued. |
| **08:55** | L2 Support | L2 analyst triaged 3 related switch tickets, inspected gateway ACK queue, and identified systemic `E041_AUTH_EXPIRED` batch stall affecting 23 ICPs (including 2 MDC move-ins). |
| **09:02** | L2 Support | Declared P1 incident (`INC-2026-014`), alerted L1 Priority Care for the 2 MDC accounts, and escalated handoff packet to L3 Integration Engineering. |
| **09:20** | L3 Engineering | Confirmed rotated SSH public key had not propagated to Registry SFTP allowlist; initiated rollback to previous valid keypair while verifying secondary schema warning. |
| **09:58** | L3 Engineering | Rolled back active SFTP keypair and confirmed green synthetic SFTP heartbeat check. |
| **10:15** | L2 + L3 | Replayed queued batch files in controlled waves (MDC ICPs prioritized first). All 23 files returned Registry `000` (Accepted) ACKs. |
| **10:45** | L2 Support | Audited CRM switch stages and confirmed all 23 ICPs transitioned to `NT_SENT` or `CS_COMPLETED`. |
| **11:00** | Incident Lead | Confirmed next scheduled hourly batch succeeded cleanly; closed `INC-2026-014`. |

---

## 3. Root Cause Analysis (5 Whys)

1. **Why did 23 ICP switches stall?**
   The outbound Registry SFTP gateway failed authentication (`E041_AUTH_EXPIRED`) on consecutive morning batches and placed files into the dead-letter queue.
2. **Why did authentication fail?**
   An automated SSH key rotation replaced the active private key at 08:00 NZDT before the corresponding new public key was confirmed active on the Registry SFTP partner endpoint.
3. **Why wasn't the mismatch caught before morning switch batches ran?**
   The key-rotation script validated vault write success but did not execute a live non-destructive SFTP handshake canary test before swapping the active key pointer.
4. **Why did L2 discover the failure 43 minutes later through tickets instead of an automated page?**
   Monitoring alerted on SFTP process crashes (`exit != 0`), but handled `E041_AUTH_EXPIRED` as a warning-level retry log rather than a P1 dead-letter alert.
5. **Why did triage initially treat individual tickets as losing-trader delays?**
   L2 lacked a deterministic rule prioritizing SFTP batch/ACK errors (`RULE-001`) ahead of generic stuck-switch age checks (`RULE-002`).

---

## 4. What Went Well vs. What Didn't

### What Went Well
- **Fast MDC containment:** Once identified at 08:55, both Medically Dependent Customer switches were isolated within 7 minutes and prioritized first during replay.
- **Zero duplicate switches:** Idempotent batch replay prevented duplicate `NT` files when restoring the queue.
- **Clean L2 -> L3 handoff:** Batch filenames, exact ACK codes, and affected ICP counts allowed L3 to pinpoint the SSH key rotation in under 20 minutes.

### What Didn't Go Well
- **43-minute detection blind spot:** Silent dead-letter queuing masked a systemic integration outage until customer-facing tickets surfaced.
- **Unverified credential cutover:** Key rotation lacked dual-key overlap and pre-cutover SFTP handshake verification.

---

## 5. Follow-Up Action Items

| ID | Action Item | Owner | Priority | Status |
| :--- | :--- | :--- | :--- | :--- |
| **AI-01** | Add deterministic rule `RULE-001` in `switchdesk-nz` so `sftpBatchStatus == FAILED` or `E041_AUTH_EXPIRED` immediately precedes `RULE-002` and triggers P1 when `affectedIcpCount >= 5`. | L2 App Support | High | **Done** (`src/engine/rules.ts`) |
| **AI-02** | Add pre-cutover SFTP canary handshake check to credential rotation job; abort swap on non-zero auth check. | L3 Integration Eng | High | Planned |
| **AI-03** | Emit P1 pager alert whenever Registry SFTP dead-letter queue >= 5 files or any `E041_AUTH_EXPIRED` event is logged. | L3 Integration Eng | High | Planned |
| **AI-04** | Document SFTP ACK inspection commands and L3 handoff template in L2 Switching Runbook (`RB-SW-001`). | L2 Registry Ops | Medium | **Done** (`docs/runbooks/icp-switch-stuck-runbook.md`) |
