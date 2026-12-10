# Domain Notes: NZ Electricity Model, Simplifications & Design Choices

> **Framing:** SwitchDesk NZ is **a simplified model inspired by** New Zealand electricity retail operations and public Electricity Authority (EA) market documentation. It is a portfolio demonstration tool using 100% synthetic data—not a production retail system or regulatory reference implementation.

---

## 1. Public Electricity Authority Concepts Referenced

The terminology and triage scenarios in this workbench are inspired by the following public New Zealand Electricity Authority (`ea.govt.nz`) frameworks:

| Domain Area | Public EA Framework / Reference | Key Facts Reflected in This Workbench |
| :--- | :--- | :--- |
| **Customer Switching** | *Electricity Industry Participation Code 2010*, **Part 11, Schedule 11.3** | Electronic switch message types exchanged via the Electricity Registry SFTP interface: **NT** (Notification of Transfer), **AN** (Advice Notice / Acknowledgement), **CS** (Complete Switch), **RR** (Replacement Reading), **AC** (Acknowledge Switch Read Change), **NW** (Notice of Withdrawal), and **AW** (Acknowledgement of Withdrawal). Standard timeframes include: `NT` within 2 business days (3 BD for HHR), `AN` within 3 business days, switch event date up to 10 business days (at least half within 5 BD), `CS` within 5 business days after the switch date, and `NW` withdrawals up to 2 calendar months after the switch event date. |
| **Switch Read Disputes (`RR`/`AC`)** | *Schedule 11.3* (switch event meter readings) | A gaining trader may dispute a switch event meter reading differing by **200 kWh or more** within **4 calendar months** of switch completion notice via an `RR` file; the losing trader has **5 business days** to advise non-acceptance via `AC`. |
| **AN & NW Registry Codes** | *EA Registry Functional Specification* (and Schedule 11.3, clause 18(b)) | **AN response codes:** `AA` (Acknowledge and accept), `AD` (Advanced metering), `CO` (Contracted customer), `MU` (Unmetered supply), `OC` (Occupied premises), `PD` (Premises electrically disconnected). **NW withdrawal advisory codes:** `WP` (Wrong premises), `CX` (Customer cancellation), `CE` (Customer error), `DF` (Date failed — requested transfer date > 10 business days in the future), `MI` (Withdrawn on metering issue). |
| **Medically Dependent Consumers (MDC)** | *Electricity Industry Participation Code 2010*, **Part 11A & Schedule 11A.1 — Consumer Care Obligations** (in force 1 January 2025) | Mandatory minimum standards for residential electricity retailers. Retailers are expected to take a precautionary approach to identifying, recording, and protecting medically dependent consumers, and are prohibited from disconnecting post-pay residential supply for non-payment when aware an MDC resides at the premises. |
| **Data Exchange Protocols (EIEP & MDM)** | *Electricity Information Exchange Protocols (EIEP)* | **EIEP1** covers detailed ICP billing and volume information (typically Trader <-> Distributor network invoicing). **EIEP3** covers half-hour (HHR) metering information exchanged between Traders and Distributors. Inbound AMI/HHR interval reads from a Metering Equipment Provider (**MEP**) to a Trader are modeled here as MEP/MDM SFTP read feeds rather than EIEP1. |

---

## 2. Deliberate Simplifications Made in SwitchDesk NZ

To keep the workbench readable, self-contained, and inspectable within a single repository, several real-world complexities are intentionally simplified:

1. **Single-Field Switch Aging Heuristic:** Real Schedule 11.3 compliance tracks distinct timestamps for `NT` receipt, proposed transfer date, switch event date, and `CS` receipt, plus regional NZ public holidays. Here, `RULE-002` evaluates a simplified single `switchAgeBusinessDays` integer (`NT_SENT >= 3 BD` or `AN_RECEIVED >= 10 BD`).
2. **Synthetic Gateway Error Codes (`SIM_E*`):** Codes `SIM_E014_SCHEMA`, `SIM_E027_LOCK`, and `SIM_E041_AUTH` are **synthetic application-level error codes** invented for this workbench rather than official EA Registry validation error codes.
3. **Elapsed Clock SLA Calculation:** `src/engine/sla.ts` computes SLA elapsed minutes continuously against a fixed NZDT snapshot clock (`2026-03-18T14:30:00+13:00`) rather than calculating business-hours-only calendars with NZ national/regional anniversary exclusions.
4. **Structured Telemetry Input Assumption:** The workbench assumes upstream adapters (Registry gateway, MDM, billing engine, payments ledger, portal) have already emitted normalized JSON signals (`TicketSignals`). Free-text email/call parsing is outside scope.

---

## 3. Project-Specific Operational Design Choices (Not Regulatory Rules)

The following rules and targets are **SwitchDesk NZ's own internal L2 support design choices**—they are **not** prescribed by the Electricity Industry Participation Code:

- **`MOD-MDC-01` Automatic P1 Upgrade & Non-Pausable SLA:** Part 11A requires precautionary care and disconnection protections for medically dependent consumers, but does **not** dictate IT helpdesk priority levels or SLA pause rules. Auto-elevating MDC tickets to `P1` (4-hour target), blocking `PAUSED_EXTERNAL`, and overriding `L1` routing to `L2` is an internal operational policy designed for this workbench.
- **`MOD-DISC-02` Disconnection Risk Elevation:** Automatically upgrading non-MDC `P3`/`P4` tickets with `disconnectionRisk == true` to `P2` is an internal prioritization choice.
- **Internal SLA Windows (`P1` 4h, `P2` 8h, `P3` 24h, `P4` 72h, 75% `AT_RISK` threshold):** Modeled on common ITIL-style support desks, not EA statutory timeframes.
- **Rule Thresholds & Precedence (`RULE-001`–`RULE-010`, `RULE-999`):** Specific cutoffs—such as `affectedIcpCount >= 5` triggering P1 in `RULE-001`, `invoiceVariancePct >= 200%` or imminent Direct Debit `>= $1,000 NZD` in `RULE-004`, `missingReadDays >= 5` in `RULE-006`, and routing unmatched tickets to `RULE-999`—are workbench heuristics chosen to demonstrate deterministic, unit-testable triage.

---

## 4. Synthetic Identifier Isolation

To prevent accidental overlap with real New Zealand Electricity Registry participant identifiers or live ICPs, all identifiers in this project use reserved synthetic prefixes verified absent from public EA participant lists:

| Role | Synthetic Prefix / Codes Used | Notes |
| :--- | :--- | :--- |
| Fictional Retailer | `ZRMU` (Rimu Energy — Fictional) | Fictional entity |
| Fictional Losing Traders | `ZTR1`, `ZTR2`, `ZTR3`, `ZTR4` | Synthetic `Z`-prefix trader codes |
| Fictional MEPs | `ZMP1`, `ZMP2`, `ZMP3` | Synthetic `Z`-prefix MEP codes |
| Fictional Distributors | `ZDN1`, `ZDN2`, `ZDN3`, `ZDN4` | Synthetic `Z`-prefix distributor codes |
| Synthetic ICPs | `999` + 7 digits + `Z1`–`Z4` + 3 hex chars | Example: `9990107919Z1816` |
| Synthetic Gateway ACKs | `SIM_E014_SCHEMA`, `SIM_E027_LOCK`, `SIM_E041_AUTH` | Application-level test codes |
