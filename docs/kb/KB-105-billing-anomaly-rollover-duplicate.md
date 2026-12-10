# KB-105: Billing Anomalies (Rollover Spikes, Multipliers, Duplicate Periods & Payments)

- **KB ID:** `KB-105`
- **Category:** Billing, Rating & Payments Reconciliation
- **Applies To:** `RULE-004`, `RULE-005`, `RULE-009`
- **Audience:** L2 Billing Exceptions, Payments & L3 Rating/Payments Engineering — Rimu Energy (`ZRMU`, Fictional)
- **Context:** All tickets, invoice amounts, and thresholds in this article are synthetic portfolio fixtures, not production data. Regulatory references are checked against primary sources linked in `docs/domain-notes.md`.

---

## Symptoms
- Invoice spikes **>= 200%** above 3-month baseline due to a 5-dial meter **register rollover** (`99999 -> 00042`) or **CT/register multiplier mismatch** (`RULE-004`).
- Two active invoices share overlapping service dates (`duplicateBillingPeriod == true`, `RULE-005`).
- Customer payment sits unallocated in suspense (`ALLOCATION_FAILED`), direct debit dishonoured (`DISHONOURED`), or overnight bank settlement parser failed (`RULE-009`).

## Immediate Containment (Do This First)
1. **Protect Customer Cashflow:** If `directDebitDueWithin24h == true` and invoice >= `$1,000 NZD`, suppress the Direct Debit batch immediately (P1).
2. **Protect Supply Continuity:** If `dunningNoticeActive == true`—and especially if `medicallyDependentCustomer == true` (Part 11A Consumer Care Obligations, clause 37(1), prohibit electrically disconnecting a post-pay customer's premises where the retailer knows a medically dependent consumer may be residing)—pause automated dunning/disconnection workflows immediately.

## Resolution Paths
- **Single-ICP Rollover / Multiplier / Duplicate Period (`L2`):** Validate physical register dials and Registry MEP multiplier, cancel erroneous invoice, apply corrected read or date boundary, and issue a clean rebill.
- **Multi-ICP Multiplier Defect (`affectedIcpCount >= 3`, `L3`):** Escalate to **L3 Billing & Rating Engine Engineering** with Registry-vs-Billing multiplier diff.
- **Bank File Parser Outage (`bankFileParserError == true`, `L3`):** Pause overnight dunning batch and escalate to **L3 Payments Engineering** for parser fix and idempotent settlement replay.
