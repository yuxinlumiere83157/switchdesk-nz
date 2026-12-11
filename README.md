# SwitchDesk NZ — L2 Application Support Triage Workbench

[![CI](https://github.com/yuxinlumiere83157/switchdesk-nz/actions/workflows/ci.yml/badge.svg)](https://github.com/yuxinlumiere83157/switchdesk-nz/actions/workflows/ci.yml)
[![Deploy GitHub Pages](https://github.com/yuxinlumiere83157/switchdesk-nz/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/yuxinlumiere83157/switchdesk-nz/actions/workflows/deploy-pages.yml)
![Engine](https://img.shields.io/badge/classification-deterministic%20rules%20(no%20LLM)-0f766e)
![Dataset](https://img.shields.io/badge/data-100%25%20synthetic%20(120%20tickets)-1d4ed8)
![License](https://img.shields.io/badge/license-MIT-slate)

**What is this?** SwitchDesk NZ is a working demo of the triage workbench an L2 application-support analyst would use at a New Zealand electricity retailer (the retailer here is fictional). It is built for hiring managers and interviewers: open the [live demo](https://yuxinlumiere83157.github.io/switchdesk-nz/), click ticket **SD-1001** to see how a deterministic rule produces an explainable evidence chain, then try **Test Rule Engine** in the header. Every ticket and metric is synthetic.

**Live Interactive Demo (GitHub Pages):** [https://yuxinlumiere83157.github.io/switchdesk-nz/](https://yuxinlumiere83157.github.io/switchdesk-nz/) *(static client-side app — no login or backend required)*

**Key terms used below:** ICP = Installation Control Point (the Registry's unique identifier for a connection point); NT = Notice of Transfer; AN = Acknowledgement Notice; CS = Completed Switch; RR = Replacement Reading notice; AC = Acknowledge Switch Read Change; NW = Notice of Withdrawal; AW = Withdrawal Acknowledgement; MDC = Medically Dependent Consumer; MEP = Metering Equipment Provider; HHR = Half-Hourly metering; AMI = Advanced Metering Infrastructure; NHH = Non-Half-Hourly; SLA = Service Level Agreement.

A deterministic **L2 Application Support & Implementation triage workbench** built as **a simplified model inspired by** New Zealand electricity retail operations for **Rimu Energy (`ZRMU`, Fictional)**. It classifies **120 synthetic operational tickets** (stuck ICP switches, SFTP gateway rejections, missing AMI/HHR reads, billing anomalies, solar export tariffs, payment allocation exceptions, and portal auth issues) using **explainable, unit-tested TypeScript rules — with zero LLM calls**.

![SwitchDesk NZ Live Workbench Demo](docs/assets/demo.gif)

---

## One-Command Local Run

Requires **Node.js 20+** and **npm**:

```bash
./run.sh
```

`run.sh` installs dependencies if `node_modules/` is absent and starts the local Vite dev server.

Other commands:

```bash
npm test              # Run 48 unit & dataset-guard tests (Vitest)
npx playwright install chromium   # One-time: install the browser used by E2E tests
npm run test:e2e      # Run 13 Playwright end-to-end browser tests (run npm run build first)
npm run triage        # Print L2 shift-handover summary table in the terminal
npm run build         # Strict TypeScript check + static production bundle
npm run generate:data # Deterministically regenerate src/data/tickets.json
npm run export:powerbi # Deterministically regenerate the CSV files in powerbi/data
```

---

## Architecture Overview

```mermaid
flowchart LR
    A["Synthetic Queue (120 tickets) — tickets.json"] --> C["Deterministic Rule Engine (rules.ts: Order 10-100 + RULE-999)"]
    B["Interactive Rule Simulator (Custom Ticket Signals)"] --> C
    C --> D["Safety Modifiers & SLA Engine (MOD-MDC-01, MOD-DISC-02, sla.ts)"]
    E["Docs-as-Code KBs (docs/kb/KB-101..KB-106.md)"] --> F["React L2 Workbench UI (SLA Queue, Inspector, KB Modal)"]
    D --> F
    D --> G["Shift-Handover CLI (scripts/triage-cli.ts)"]
```

---

## Scope & Synthetic Data Transparency

This repository is a **public portfolio lab** intended for New Zealand **Application Support** and **Implementation** hiring managers. It is **a simplified model inspired by** public New Zealand Electricity Authority (`ea.govt.nz`) switching and consumer care concepts:

- **100% Fictional Entities & Non-Colliding Codes:** Rimu Energy (`ZRMU`), losing traders (`ZTR1`–`ZTR4`), MEPs (`ZMP1`–`ZMP3`), and distributors (`ZDN1`–`ZDN4`) are synthetic `Z`-prefixed identifiers checked against public EA participant lists to avoid overlap. Synthetic ICPs use `999` + `Z1`–`Z4` tags (`9990107919Z1816`), and simulated gateway errors use `SIM_E*` codes (`SIM_E014_SCHEMA`, `SIM_E027_LOCK`, `SIM_E041_AUTH`). An automated guard in `tests/dataset.test.ts` fails CI if real NZ retailer, distributor, MEP names, or colliding Registry codes appear in the dataset.
- **No Production Claims or Unmeasured Metrics:** Queue counts, SLA breach counts, and the incident postmortem (`INC-2026-014`) are **simulated training fixtures**, not live operational outcomes.
- **Simplifications vs. Workbench Design Choices:** See [Domain Notes (`docs/domain-notes.md`)](docs/domain-notes.md) for an explicit breakdown — with links to the official Electricity Authority source documents — of which concepts reference public Electricity Industry Participation Code provisions ([Part 11 & Schedule 11.3](https://www.ea.govt.nz/code-and-compliance/the-code-electricity-industry-participation-code-2010/part-11-registry-information-management/), [Part 11A & Schedule 11A.1 Consumer Care Obligations](https://www.ea.govt.nz/code-and-compliance/the-code-electricity-industry-participation-code-2010/part-11a-consumer-care-obligations/), [EIEP1/EIEP3](https://www.ea.govt.nz/industry/retail/eieps/)) and which behaviors (such as `MOD-MDC-01` P1 elevation, non-pausable P1 SLAs, and 4h/8h/24h/72h targets) are this workbench's own operational design choices.
- **Deterministic Snapshot Clock:** SLA timers evaluate against a fixed snapshot clock (`2026-03-18 14:30 NZDT`) so the static demo remains reproducible whenever reviewed. Use `+1h` / `+4h` in the header to observe tickets crossing into `AT_RISK` and `BREACHED`.
- **Why Deterministic Rules Instead of an LLM:** Triage decisions in this workbench rely on structured telemetry signals so each classification is repeatable, inspectable field-by-field, and covered by automated unit and E2E tests. Tickets below rule thresholds fall back to `RULE-999` (manual L2 investigation) rather than guessing.

---

## Deterministic Rule Engine Overview

Rules in [`src/engine/rules.ts`](src/engine/rules.ts) execute strictly in ascending `order` (systemic integration faults first, routine single-user issues last), followed by cross-cutting modifiers in [`src/engine/classifier.ts`](src/engine/classifier.ts).

| Order | Rule ID | Root Cause Pattern | Default Priority | Escalation Tier | Linked KBs |
| :---: | :--- | :--- | :---: | :---: | :--- |
| 10 | `RULE-001` | Registry SFTP Batch Failure / Synthetic Gateway Rejection (`SIM_E014_SCHEMA`, `SIM_E027_LOCK`, `SIM_E041_AUTH`) | P2 (P1 if `>= 5` ICPs or `SIM_E041_AUTH`) | **L3** | `KB-102`, `KB-101` |
| 20 | `RULE-002` | ICP Switch Stuck Past Workbench Window (`NT >= 3 BD`, `AN >= 10 BD`, or AN codes `PD`/`OC`/`MU`) | P3 (P2 if `>= 12 BD` or disconnection risk) | **L2** | `KB-101` |
| 30 | `RULE-003` | Post-Switch Read Dispute (read variance `>= 200 kWh` **or** `AC` rejected the `RR`) | P3 (P2 if `>= $500` or `>= 1000 kWh`) | **L2** | `KB-103`, `KB-101` |
| 40 | `RULE-004` | Billing Anomaly — Register Rollover flag, Multiplier Mismatch flag, or Spike `>= 200%` (any one) | P2 (P1 if DD `< 24h` & `>= $1000`, or multiplier mismatch on `>= 3` ICPs) | **L2 / L3** | `KB-105` |
| 50 | `RULE-005` | Billing Anomaly — Duplicate Charge / Overlapping Bill Period | P3 (P2 if DD `< 24h`) | **L2** | `KB-105` |
| 60 | `RULE-006` | Missing AMI / HHR Interval Reads — MEP Comms Fault (`>= 5 days` + `NO_SIGNAL`/`INTERMITTENT`/`MODEM_FAULT`) | P3 (P2 if `>= 14 days` or Commercial) | **L2** | `KB-104` |
| 70 | `RULE-007` | Stale Estimated Reads — Physical Access Issue on Legacy NHH Meter | P4 (P3 if `>= 6` estimates) | **L1** | `KB-104` |
| 80 | `RULE-008` | Solar / Distributed Generation Export Tariff Unmapped | P3 | **L2** | `KB-106` |
| 90 | `RULE-009` | Direct Debit / Payment Allocation Failure & Bank Parser Error | P3 (P2 dunning or parser fault `< 5` ICPs / P1 parser fault `>= 5` ICPs) | **L2 / L3** | `KB-105` |
| 100 | `RULE-010` | Customer Portal Auth (`MFA_LOCKOUT`, `AUTH_401_ICP_UNLINKED`, `SSO_503`) | P4 / P3 / P1 | **L1 / L2 / L3** | `KB-106` |
| 999 | `RULE-999` | Unclassified Fallback — Manual L2 Investigation (surfaces near-miss clues) | P3 | **L2** | `KB-101`, `KB-105` |

### Cross-Cutting Safety Modifiers (Workbench Policy)
- **`MOD-MDC-01` (Medically Dependent Consumer Safety Override):** Inspired by the precautionary approach and non-payment disconnection protections in **Part 11A (Consumer Care Obligations)** of the Code. Any `medicallyDependentCustomer == true` ticket with active switching, a failed or stalled SFTP batch (`FAILED`/`STALLED`), dunning, or disconnection risk is elevated to **P1 Critical**, disables `PAUSED_EXTERNAL` SLA pausing, and routes at least to **L2**.
- **`MOD-DISC-02` (Disconnection Risk Elevation):** Any non-MDC ticket with `disconnectionRisk == true` is upgraded from P3/P4 to **P2 High**.

---

## Power BI Service Desk Report (`powerbi/`)

A one-page Power BI report over the same synthetic ticket data: ticket volume, SLA breach rate and MTTR by priority, root-cause category and resolution week. It uses a star schema (`Tickets`, `Priority`, `Rule`, `Date`) and five DAX measures.

![SwitchDesk NZ Power BI report: Service Desk SLA and MTTR](powerbi/switchdesk-nz-service-desk.png)

- **Report file:** [`powerbi/switchdesk-nz-service-desk.pbix`](powerbi/switchdesk-nz-service-desk.pbix) (open in Power BI Desktop)
- **Model, measure definitions, limits and check values:** [`powerbi/README.md`](powerbi/README.md)
- **Data:** 2,195 synthetic tickets in [`powerbi/data/`](powerbi/data/). The 120 open tickets are the workbench queue. The 2,075 resolved tickets are a **simulated history** generated by [`scripts/export-powerbi.ts`](scripts/export-powerbi.ts) from a fixed seed, because the workbench snapshot has no resolution times.

---

## Operational Support Documentation (`docs/`)

All KB articles in `docs/kb/` are imported directly into the React workbench via Vite `?raw` imports so the repository Markdown files act as the single source of truth:

- **Domain Model & Simplifications:** [Domain Notes — EA References, Simplifications & Design Choices](docs/domain-notes.md)
- **Governance & SLA Policy:** [Priority, SLA & Escalation Matrix](docs/sla-escalation-matrix.md)
- **L2 Troubleshooting Runbook:** [RB-SW-001 — Stuck ICP Switches & SFTP Rejections](docs/runbooks/icp-switch-stuck-runbook.md)
- **Fictional Incident Postmortem:** [INC-2026-014 — Registry SFTP Outbound Switch Batch Stall](docs/postmortems/INC-2026-014-sftp-switch-batch-stall.md)
- **Knowledge Base Articles:**
  - [KB-101 — Resolving Stuck ICP Switches (NT / AN / CS)](docs/kb/KB-101-icp-switch-stuck-nt-an-cs.md)
  - [KB-102 — Registry SFTP Batch Rejections & Gateway ACK Errors](docs/kb/KB-102-registry-sftp-batch-rejection.md)
  - [KB-103 — Post-Switch Read Disputes & RR / AC Renegotiation](docs/kb/KB-103-switch-read-dispute-rr-ac.md)
  - [KB-104 — Missing AMI/HHR Interval Reads & Legacy NHH Access](docs/kb/KB-104-missing-ami-hhr-reads-mep.md)
  - [KB-105 — Billing Anomalies (Rollover, Multipliers, Duplicates & Payments)](docs/kb/KB-105-billing-anomaly-rollover-duplicate.md)
  - [KB-106 — Solar / DG Export Tariff Mapping & Portal Access](docs/kb/KB-106-solar-dg-export-and-portal-access.md)

---

## Interview Walkthrough (3-Minute Guided Tour)

1. **Inspect SLA Queue Highlighting & Evidence Trace (30s):**
   Open the [Live Demo](https://yuxinlumiere83157.github.io/switchdesk-nz/). The queue sorts by **Most Urgent SLA first** with crimson left-stripes for `BREACHED` and amber stripes for `AT_RISK (>= 75%)`. Click **`SD-1001`** to view how `RULE-001` isolates a synthetic `SIM_E041_AUTH` batch failure across 17 ICPs and populates an L3 handoff checklist.
2. **Walk Through the Guided Highlights (60s):**
   Click **`Guided Walkthrough`** in the header to step through four representative L2 decisions:
   - `SD-1001` — Systemic P1 SFTP outage -> **L3 Integration Engineering**
   - `SD-1011` — Medically Dependent Consumer (`MOD-MDC-01`) override (`P2 -> P1`) with SLA pause blocked
   - `SD-1045` — Register rollover bill spike with imminent Direct Debit (`>= $1,000 NZD`) -> **P1 Payment Hold**
   - `SD-1117` — Seasonal +42% winter bill hitting `RULE-999` fallback for manual L2 review
3. **Test Precedence & Modifiers Live (45s):**
   Click **`Test Rule Engine`** in the header (or `+1h` / `+4h` on the snapshot clock). Enable the **MDC** flag or combine `SFTP Batch Status = FAILED` with a stuck `NT_SENT` switch to verify `RULE-001` outranks `RULE-002`.
4. **Verify Automated Checks & Shift-Handover CLI (45s):**
   Inspect [`tests/rules.test.ts`](tests/rules.test.ts), [`tests/dataset.test.ts`](tests/dataset.test.ts), [`e2e/workbench.spec.ts`](e2e/workbench.spec.ts), and run `npm run triage`.

---

## GitHub Pages Deployment

[`deploy-pages.yml`](.github/workflows/deploy-pages.yml) builds with `VITE_BASE_PATH=/switchdesk-nz/` and deploys to GitHub Pages on every push to `main`. [`ci.yml`](.github/workflows/ci.yml) runs the typecheck, unit tests, triage CLI, and Playwright E2E tests on each pull request.

---

*Built with AI-assisted development; I designed the triage rules, support workflow and tests.*
