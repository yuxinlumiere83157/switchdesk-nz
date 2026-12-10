# Priority, SLA & Escalation Matrix — Rimu Energy (Fictional)

> **Scope Notice:** This operational matrix belongs to **Rimu Energy**, a fictional New Zealand electricity retailer created for the `switchdesk-nz` portfolio project. Targets and escalation workflows are modeled on standard ITIL v4 support practices and New Zealand Electricity Authority (EA) Schedule 11.3 / Consumer Care Guidelines, but do not represent any real retailer's internal policy.

---

## 1. Priority Definitions & SLA Targets

All SLA timers in `switchdesk-nz` are evaluated deterministically in `src/engine/sla.ts`.

| Priority | Severity Label | First Response Target | Resolution / Mitigation Target | At-Risk Highlight Threshold | Typical NZ Electricity L2 Examples |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **P1** | Critical | 1 hour (60m) | 4 hours (240m) | >= 75% elapsed (<= 1h left) | Systemic Registry SFTP failure (`>= 5` ICPs or expired auth), widespread Portal SSO 503 outage, bank settlement parser outage, imminent Direct Debit `>= $1,000 NZD` on rollover spike, **any Medically Dependent Customer (MDC) safety override**. |
| **P2** | High | 2 hours (120m) | 8 hours (480m) | >= 75% elapsed (<= 2h left) | Single-ICP Registry ACK rejection, switch stuck `>= 12` business days, high-value RR read dispute (`>= $500 NZD` or `>= 1,000 kWh`), AMI read gap `>= 14` days / Commercial HHR, payment allocation failure with active dunning. |
| **P3** | Medium | 4 hours (240m) | 24 hours (1,440m) | >= 75% elapsed (<= 6h left) | Standard overdue NT switch (`3–11` BD), standard RR read dispute (`250–999 kWh`), AMI comms dropout (`5–13` days), unmapped solar DG export tariff, post-switch portal ICP unlinked (`AUTH_401_ICP_UNLINKED`), unclassified manual L2 triage (`RULE-999`). |
| **P4** | Low | 8 hours (480m) | 72 hours (4,320m) | >= 75% elapsed (<= 18h left) | Legacy NHH meter physical access issue (`3–5` estimates), single-user portal MFA lockout or expired login token. |

---

## 2. Deterministic Safety Modifiers

After a root-cause rule assigns a `basePriority`, cross-cutting modifiers in `src/engine/classifier.ts` can upgrade (never downgrade) priority:

| Modifier ID | Trigger Condition | Effect | Rationale |
| :--- | :--- | :--- | :--- |
| **MOD-MDC-01** | `medicallyDependentCustomer == true` AND active switching (`NT_SENT`/`AN_RECEIVED`), SFTP failure, dunning notice, or disconnection risk | Force `P1 Critical`, disable SLA external pause, and override `L1` routing to `L2 Priority Care` | Aligns with NZ Consumer Care Guidelines: vulnerable/medically dependent consumers cannot wait passively on third-party queues when supply continuity is at stake. |
| **MOD-DISC-02** | `disconnectionRisk == true` on a non-MDC ticket with `basePriority` of `P3` or `P4` | Elevate to `P2 High` | Ensures billing/payment disputes are investigated and placed on hold before automated disconnection workflows run. |

---

## 3. SLA Clock Pause Policy (`PAUSED_EXTERNAL`)

To prevent alert fatigue while keeping accountability sharp:

- **Eligible (`P2`, `P3`, `P4`):** The SLA clock may display `PAUSED_EXTERNAL` when a ticket has an explicit `externalWaitReason` (e.g., awaiting a losing trader's Schedule 11.3 `CS` file or an external MEP technician site visit).
- **Never Eligible (`P1`):** Critical incidents — including all `MOD-MDC-01` overrides — **cannot** pause their SLA clock. L2 must maintain active ownership and escalate via phone/duty manager until mitigated.

---

## 4. Support Tier Boundaries & Escalation Matrix

| Tier | Team Scope | Owns | Escalates Up When |
| :--- | :--- | :--- | :--- |
| **L1** | Customer Service Desk | Identity verification, MFA/password resets (`RULE-010`), photo self-read collection, site access instructions (`RULE-007`), customer comms updates. | Telemetry indicates a Registry file error, MDM comms outage, rating/multiplier defect, or `AUTH_401_ICP_UNLINKED` sync gap. |
| **L2** | Application Support & Operations (Switching, Metering, Billing, Payments, Implementation) | Root-cause triage, Registry portal lookups, losing trader Schedule 11.3 chases (`RULE-002`), `RR`/`AC` read renegotiation (`RULE-003`), MEP service requests (`RULE-006`), single-ICP billing reversals/rebills (`RULE-004`, `RULE-005`), solar DG tariff mapping (`RULE-008`), suspense ledger allocation (`RULE-009`), CRM-to-Portal resync (`RULE-010`). | Defect affects multiple ICPs systematically, requires code/schema deployment, SFTP gateway/credential recovery, rating table patch, bank parser fix, or SSO infrastructure recovery. |
| **L3** | Platform, Integration, Billing & Payments Engineering | Registry SFTP gateway & schema generator (`RULE-001`), multi-ICP rating engine multiplier sync (`RULE-004`), overnight bank settlement file parser (`RULE-009`), Portal SSO gateway 503 outages (`RULE-010`). | Requires vendor/external Electricity Registry operational bridge or executive incident command. |

---

## 5. Mandatory L2 -> L3 Escalation Handoff Packet

Every escalation from L2 to L3 must include:

1. **Deterministic Rule & Impact Scope:** Matched rule ID, affected ICP count, and explicit flag of any `MDC` accounts.
2. **Evidence & Correlation IDs:** Exact Registry ACK code, batch filename, HTTP trace ID, or MDM file timestamp.
3. **Mitigation Already Taken by L2:** Confirmation that Direct Debits / dunning notices are paused and L1 advisory banner is posted (if customer-facing).
4. **Verification Criteria:** What exact check L2 will run to confirm L3's fix resolved the queue backlog.
