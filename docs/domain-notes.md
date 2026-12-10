# Domain Notes: NZ Electricity Model, Simplifications & Design Choices

> **Framing:** SwitchDesk NZ is **a simplified model inspired by** New Zealand electricity retail operations and public Electricity Authority (EA) market documentation. It is a portfolio demonstration tool using 100% synthetic data—not a production retail system or regulatory reference implementation.

---

## 1. Public Electricity Authority Concepts Referenced

The terminology and triage scenarios in this workbench are inspired by the following public New Zealand Electricity Authority (`ea.govt.nz`) frameworks:

| Domain Area | Public EA Framework / Reference | Key Facts Reflected in This Workbench |
| :--- | :--- | :--- |
| **Customer Switching** | *Electricity Industry Participation Code 2010*, [**Part 11, Schedule 11.3**](https://www.ea.govt.nz/code-and-compliance/the-code-electricity-industry-participation-code-2010/part-11-registry-information-management/) | Electronic switch messages exchanged via the Electricity Registry SFTP interface (names per the [Registry Functional Specification](https://www.electricityregistry.co.nz/files/FunctionalSpecification.zip), v22.47): **NT** (Notice of Transfer), **AN** (Acknowledgement Notice), **CS** (Completed Switch), **RR** (Replacement Reading notice), **AC** (Acknowledge Switch Read Change), **NW** (Notice of Withdrawal), and **AW** (Withdrawal Acknowledgement). Standard-switch timeframes: gaining trader notifies the Registry within **2 business days** of the arrangement taking effect (cl 2; **3 business days** for the gaining-trader/HH process, cl 14); losing trader responds within **3 business days** of Registry notice (cl 3); switch event date no more than **10 business days** after notice, with at least 50% of event dates within **5 business days** in any 12-month period (cl 4); completed switch within **5 business days** after the event date (cl 5); withdrawal up to **2 months** after the event date (cl 17). |
| **Switch Read Disputes (`RR`/`AC`)** | *Schedule 11.3*, clauses 6 and 6A (switch event meter readings) | A gaining trader may dispute a switch event meter reading differing by **200 kWh or more** (cl 6) within **4 months** of the Registry's switch completion notice, providing a revised reading supported by **2 validated meter readings** (cl 6A(1)); the losing trader has **5 business days** to advise non-acceptance via `AC` (cl 6A(2)), otherwise the revised reading is used. |
| **AN & NW Registry Codes** | [Registry Functional Specification](https://www.electricityregistry.co.nz/files/FunctionalSpecification.zip) RS-020; [EA-approved withdrawal advisory codes](https://www.ea.govt.nz/documents/171/Approved_switch_withdrawal_advisory_codes.pdf) (published under Schedule 11.3 cl 18) | **AN response codes:** `AA` (acknowledge and accept), `AD` (advanced metering), `CO` (contracted customer), `MU` (unmetered supply), `OC` (occupied premises), `PD` (premises electrically disconnected). **NW withdrawal advisory codes:** `WP` (wrong premises), `CX` (customer cancellation), `CE` (customer error), `DF` (date failed — requested transfer date more than 10 business days in the future), `MI` (withdrawn on metering use). |
| **Medically Dependent Consumers (MDC)** | *Electricity Industry Participation Code 2010*, [**Part 11A & Schedule 11A.1 — Consumer Care Obligations**](https://www.ea.govt.nz/code-and-compliance/the-code-electricity-industry-participation-code-2010/part-11a-consumer-care-obligations/) (inserted 1 January 2025; clauses 37 and 68 apply from 1 January 2025, remaining clauses from 1 April 2025) | Minimum standards for retailers selling electricity to residential consumers. Clause 37(1): a retailer must not electrically disconnect a post-pay customer's premises at which the retailer knows a medically dependent consumer may be permanently or temporarily residing. Retailers must also take a precautionary approach to identifying, recording, and protecting medically dependent consumers. |
| **Data Exchange Protocols (EIEP & MDM)** | [Electricity Information Exchange Protocols (EIEP)](https://www.ea.govt.nz/industry/retail/eieps/) (regulated under Schedule 12A.2) | [**EIEP1**](https://www.ea.govt.nz/documents/174/EIEP1_Detailed_ICP_billing_and_volume_information.pdf) covers detailed ICP billing and volume information (Trader <-> Distributor network invoicing). [**EIEP3**](https://www.ea.govt.nz/documents/184/EIEP3_Half_hour_metering_information.pdf) covers half-hour metering information exchanged between Traders and Distributors. Inbound AMI/HHR interval reads from a Metering Equipment Provider (**MEP**) to a Trader are modeled here as MEP/MDM SFTP read feeds rather than EIEP1. |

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

---

## 5. Primary Sources

Regulatory statements in this repository were checked against the following official documents (accessed 10 December 2026). Clause numbers refer to Schedule 11.3 of the Code unless noted otherwise.

- [Electricity Industry Participation Code 2010 — Part 11 (Registry information management), incl. Schedule 11.3](https://www.ea.govt.nz/code-and-compliance/the-code-electricity-industry-participation-code-2010/part-11-registry-information-management/) — switching timeframes (cls 2–6A, 14–18), withdrawal window (cl 17), withdrawal advisory codes publication (cl 18).
- [Part 11A — Consumer Care Obligations](https://www.ea.govt.nz/code-and-compliance/the-code-electricity-industry-participation-code-2010/part-11a-consumer-care-obligations/) — Schedule 11A.1 cl 37(1) (MDC disconnection restriction); commencement history.
- [Registry Functional Specification v22.47](https://www.electricityregistry.co.nz/files/FunctionalSpecification.zip) — switching message names and formats (RS-010 NT, RS-020 AN incl. response codes, RS-050 CS/RR, RW-010 NW, RW-020 AW, RC-020 AC).
- [Approved switch withdrawal advisory codes](https://www.ea.govt.nz/documents/171/Approved_switch_withdrawal_advisory_codes.pdf) — official `WP`/`CX`/`CE`/`DF`/`MI` labels and descriptions.
- [EA switch process review, Appendix D (November 2019)](https://www.ea.govt.nz/documents/7384/Appendix_D_-_Switch_process_review_published_November_2019.pdf) — AN response code table (para 4.157), timeframes by switch type (Table 2), file-name footnotes.
- [Electricity Information Exchange Protocols (EIEPs)](https://www.ea.govt.nz/industry/retail/eieps/) — [EIEP1](https://www.ea.govt.nz/documents/174/EIEP1_Detailed_ICP_billing_and_volume_information.pdf) and [EIEP3](https://www.ea.govt.nz/documents/184/EIEP3_Half_hour_metering_information.pdf) scope and direction.
