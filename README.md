# SwitchDesk NZ — L2 Application Support Triage Workbench

[![CI](https://github.com/yuxinlumiere83157/switchdesk-nz/actions/workflows/ci.yml/badge.svg)](https://github.com/yuxinlumiere83157/switchdesk-nz/actions/workflows/ci.yml)
[![Deploy Live Demo](https://github.com/yuxinlumiere83157/switchdesk-nz/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/yuxinlumiere83157/switchdesk-nz/actions/workflows/deploy-pages.yml)
![Engine](https://img.shields.io/badge/classification-deterministic%20rules%20(no%20LLM)-0f766e)
![Dataset](https://img.shields.io/badge/data-100%25%20synthetic%20(120%20tickets)-1d4ed8)
![License](https://img.shields.io/badge/license-MIT-slate)

**Live Interactive Demo:** [https://yuxinlumiere83157.github.io/switchdesk-nz/](https://yuxinlumiere83157.github.io/switchdesk-nz/) *(static client-side app hosted free on GitHub Pages — no login or backend required)*

A deterministic **L2 Application Support & Implementation triage workbench** modeled for **Rimu Energy (Fictional)**, a simulated New Zealand electricity retailer. It classifies **120 synthetic operational tickets** (stuck ICP switches, SFTP Registry rejections, missing AMI/HHR reads, billing anomalies, solar export tariffs, payment allocation exceptions, and portal auth issues) using **100% explainable, unit-tested TypeScript rules — with zero LLM calls**.

![SwitchDesk NZ Live Workbench Demo](docs/assets/demo.gif)

---

## One-Command Local Run

Requires **Node.js 20+** and **npm**:

```bash
./run.sh
```

`run.sh` installs dependencies if `node_modules/` is absent and launches the local Vite dev server.

Other useful commands:

```bash
npm test            # Run all 29 unit & dataset-guard tests (Vitest)
npm run triage      # Print L2 shift-handover summary table in the terminal
npm run build       # Strict TypeScript check + static production bundle
npm run generate:data # Deterministically regenerate src/data/tickets.json
```

---

## Scope & Synthetic Data Transparency

This is a **public portfolio lab** built to demonstrate practical New Zealand L2 application support, incident triage, and implementation engineering habits. To keep expectations transparent:

- **100% Fictional Entities & Synthetic Data:** Rimu Energy (`RIMU`), all losing traders (`KAKA`, `WEKA`, `PUKE`, `TAKA`), MEPs (`MTRN`, `SMRT`, `KMET`), and distributors (`AKDN`, `WGDN`, `CHDN`, `OTDN`) are fictional. Every synthetic ICP uses a `999`-prefixed format (`9990042187WL3F9`) so it can never collide with a real NZ Registry ICP. An automated guard in `tests/dataset.test.ts` fails CI if any real New Zealand electricity company name appears in the dataset.
- **No Production Claims or Vanity Metrics:** Queue counts, SLA breach counts, and the incident postmortem (`INC-2026-014`) are **simulated training fixtures**, not live operational outcomes. No claims like "reduced MTTR by X%" are made.
- **Deterministic Snapshot Clock:** By default, SLA remaining times evaluate against a fixed snapshot clock (`2026-03-18 14:30 NZDT`) so the static GitHub Pages demo remains realistic and reproducible months after publication. Reviewers can click `+1h` / `+4h` in the header to watch tickets transition into `AT_RISK` and `BREACHED` live.
- **Why Deterministic Rules Instead of an LLM:** In regulated utility support (NZ Electricity Authority Schedule 11.3 switching & Consumer Care Guidelines), triage decisions must be auditable, repeatable, fast, and unit-testable. Every classification shows the exact telemetry fields matched, the rule condition satisfied, and falls back honestly to `RULE-999` (manual L2 triage) rather than guessing.

---

## Deterministic Rule Engine Overview

Rules in [`src/engine/rules.ts`](src/engine/rules.ts) execute strictly in ascending evaluation order (systemic integration faults first, routine single-user issues last), followed by cross-cutting regulatory safety modifiers in [`src/engine/classifier.ts`](src/engine/classifier.ts).

| Order | Rule ID | Root Cause Pattern | Default Priority | Escalation Tier | Linked KBs |
| :---: | :--- | :--- | :---: | :---: | :--- |
| 10 | `RULE-001` | Registry SFTP Batch Failure / Rejected Switch File (`E014`, `E027`, `E041`) | P2 (P1 if `>= 5` ICPs / auth expired) | **L3** | `KB-102`, `KB-101` |
| 20 | `RULE-002` | ICP Switch Stuck Past Schedule 11.3 (`NT >= 3 BD`, `AN >= 10 BD`, `PD`/`OC`/`MU`) | P3 (P2 if `>= 12 BD`) | **L2** | `KB-101` |
| 30 | `RULE-003` | Post-Switch Read Dispute (`RR`/`AC` renegotiation `>= 250 kWh`) | P3 (P2 if `>= $500` or `>= 1000 kWh`) | **L2** | `KB-103`, `KB-101` |
| 40 | `RULE-004` | Billing Anomaly — Register Rollover or Multiplier Spike (`>= 200%`) | P2 (P1 if DD `< 24h` & `>= $1000` or multi-ICP) | **L2 / L3** | `KB-105` |
| 50 | `RULE-005` | Billing Anomaly — Duplicate Charge / Overlapping Bill Period | P3 (P2 if DD `< 24h`) | **L2** | `KB-105` |
| 60 | `RULE-006` | Missing AMI / HHR Interval Reads — MEP Comms Fault (`>= 5 days`) | P3 (P2 if `>= 14 days` or Commercial) | **L2** | `KB-104` |
| 70 | `RULE-007` | Stale Estimated Reads — Physical Access Issue on Legacy NHH Meter | P4 (P3 if `>= 6` estimates) | **L1** | `KB-104` |
| 80 | `RULE-008` | Solar / Distributed Generation Export Tariff Unmapped | P3 | **L2** | `KB-106` |
| 90 | `RULE-009` | Direct Debit / Payment Allocation Failure & Bank Parser Error | P3 (P2 dunning / P1 batch parser) | **L2 / L3** | `KB-105` |
| 100 | `RULE-010` | Customer Portal Auth (`MFA_LOCKOUT`, `AUTH_401_ICP_UNLINKED`, `SSO_503`) | P4 / P3 / P1 | **L1 / L2 / L3** | `KB-106` |
| 999 | `RULE-999` | Unclassified Fallback — Manual L2 Investigation (surfaces near-miss clues) | P3 | **L2** | `KB-101`, `KB-105` |

### Cross-Cutting Safety Modifiers
- **`MOD-MDC-01` (Medically Dependent Customer Safety Override):** Any `medicallyDependentCustomer == true` ticket with active switching, SFTP failure, dunning, or disconnection risk is automatically upgraded to **P1 Critical**, **blocks `PAUSED_EXTERNAL` SLA pausing**, and ensures at least **L2** ownership.
- **`MOD-DISC-02` (Disconnection Risk Elevation):** Any non-MDC ticket with `disconnectionRisk == true` is upgraded from P3/P4 to **P2 High**.

---

## Operational Support Documentation (`docs/`)

All KB articles in `docs/kb/` are imported directly into the React workbench via Vite `?raw` imports so the repository Markdown files remain the **single source of truth**:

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

If you are reviewing this repository for an **Application Support** or **Implementation Specialist** role, here is the fastest way to evaluate it:

1. **Inspect SLA Queue Highlighting & Evidence Trace (30s):**
   Open the [Live Demo](https://yuxinlumiere83157.github.io/switchdesk-nz/). The queue sorts by **Most Urgent SLA first** with crimson left-stripes for `BREACHED` and amber stripes for `AT_RISK (>= 75%)`. Click **`SD-1001`** to view how `RULE-001` isolates a systemic `E041_AUTH_EXPIRED` batch failure across 17 ICPs and populates an L3 handoff checklist.
2. **Walk Through the Guided Highlights (60s):**
   Click **`Guided Walkthrough`** in the top-right header to step through four representative L2 decisions:
   - `SD-1001` — Systemic P1 SFTP outage -> **L3 Integration Engineering**
   - `SD-1011` — Medically Dependent Customer (`MOD-MDC-01`) override (`P3 -> P1`) with SLA pause blocked
   - `SD-1045` — Register rollover bill spike with imminent Direct Debit (`>= $1,000 NZD`) -> **P1 Payment Hold**
   - `SD-1117` — Seasonal +42% winter bill hitting `RULE-999` honest fallback instead of guessing
3. **Test Determinism & Precedence Live (45s):**
   Click **`Test Rule Engine`** in the header (or click `+1h` / `+4h` on the snapshot clock). Toggle the **MDC** checkbox or set `SFTP Batch Status = FAILED` alongside a stuck switch to see `RULE-001` deterministically outrank `RULE-002` with live evidence traces.
4. **Verify Code & Shift-Handover Automation (45s):**
   Review [`src/engine/rules.ts`](src/engine/rules.ts), [`tests/rules.test.ts`](tests/rules.test.ts), [`tests/dataset.test.ts`](tests/dataset.test.ts), and run `npm run triage` to see the exact same rule engine power a headless L2 shift-handover CLI.

---

## Project Structure

```text
switchdesk-nz/
├── .github/workflows/
│   ├── ci.yml                     # Typecheck, Vitest, CLI triage, and build on push/PR
│   └── deploy-pages.yml           # Automatic static deployment to GitHub Pages
├── docs/
│   ├── assets/demo.gif            # Recorded UI walkthrough animation
│   ├── kb/KB-101..KB-106.md       # Knowledge Base articles (single source of truth for UI)
│   ├── postmortems/INC-2026-014.. # Fictional blameless P1 postmortem
│   ├── runbooks/icp-switch-..md   # L2 troubleshooting runbook with Mermaid decision flow
│   └── sla-escalation-matrix.md   # P1–P4 SLA targets, MDC overrides, L1/L2/L3 boundaries
├── scripts/
│   ├── generate-tickets.ts        # Seeded PRNG generator for 120 synthetic tickets
│   └── triage-cli.ts              # Headless L2 shift-handover CLI reporter
├── src/
│   ├── components/                # Inspector, KB Modal, Rule Catalog, Live Rule Simulator
│   ├── data/                      # tickets.json (120 synthetic fixtures) + KB catalog
│   ├── engine/                    # Pure deterministic rules, classifier, and SLA calculator
│   └── styles/workbench.css       # Operational UI styles with SLA urgency highlighting
├── tests/
│   ├── dataset.test.ts            # 120-ticket coverage, KB links & zero-real-company guard
│   ├── rules.test.ts              # Unit tests for all 10 rules, modifiers & precedence
│   └── sla.test.ts                # Unit tests for SLA states & P1 non-pause guarantee
└── run.sh                         # One-command local startup script
```
