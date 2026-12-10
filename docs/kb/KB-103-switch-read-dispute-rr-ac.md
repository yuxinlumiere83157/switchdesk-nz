# KB-103: Post-Switch Read Disputes & RR / AC Renegotiation

- **KB ID:** `KB-103`
- **Category:** ICP Switching & Billing Reconciliation
- **Applies To:** `RULE-003`
- **Audience:** L2 Switching & Billing Reconciliation — Rimu Energy (`ZRMU`, Fictional)
- **Context:** A simplified model inspired by Schedule 11.3 switch event meter reading dispute provisions (clauses 6 and 6A; primary sources linked in `docs/domain-notes.md`).

---

## Symptoms
- Switch reached `CS_COMPLETED`, but the customer's verified opening read differs from the losing trader's `CS` closing read by **>= 200 kWh** (inspired by the Schedule 11.3 clause 6 threshold for disputing switch event meter readings within **4 months** of the Registry's switch completion notice; clause 6A requires the revised reading to be supported by **2 validated meter readings**).
- An `RR` (Replacement Reading) file was transmitted (`RR_SENT`) and declined by the losing trader via an `AC` response (`REJECTED_AC`). Under Schedule 11.3, the losing trader has **5 business days** to advise non-acceptance via `AC`.

## Diagnostic Checks
1. Compare the `CS` closing read, first validated MEP actual read (or timestamped customer photo read), and historical daily kWh burn rate.
2. Confirm whether the losing trader supplied an **Estimated** read on `CS` rather than an **Actual** read.
3. Check invoice value (`invoiceAmountNzd`). In this workbench, disputes >= `$500 NZD` or >= `1,000 kWh` are elevated to **P2 High** so the disputed portion can be placed on hold before collection.

## Resolution Steps
1. Place the disputed invoice portion on a temporary payment/dunning hold during renegotiation.
2. Calculate the interpolated actual switch-date read and transmit an `RR` file to the losing trader.
3. If `rrStatus == REJECTED_AC`, attach photo/MEP interval evidence and follow up bilaterally with the losing trader's switching dispute desk.
4. Once `ACCEPTED_AC` is received (or accepted by lapse after 5 BD), update the opening read in billing, credit the disputed invoice, and issue a corrected bill.
