# KB-103: Post-Switch Read Disputes & RR / AC Renegotiation

- **KB ID:** `KB-103`
- **Category:** ICP Switching & Billing Reconciliation
- **Applies To:** `RULE-003`
- **Audience:** L2 Switching & Billing Reconciliation — Rimu Energy (Fictional)

---

## Symptoms
- Switch reached `CS_COMPLETED`, but the customer's first bill or actual opening read differs from the losing trader's `CS` closing read by **>= 250 kWh**.
- An `RR` (Replacement Reading) file was transmitted (`RR_SENT`) and rejected by the losing trader via an `AC` response (`REJECTED_AC`).

## Diagnostic Checks
1. Pull the `CS` closing read, first validated MEP actual read (or timestamped customer photo read), and historical daily kWh burn rate.
2. Confirm whether the losing trader used an **Estimated (E)** read on `CS` rather than an **Actual (A)** read.
3. Check invoice value (`invoiceAmountNzd`). Disputes >= `$500 NZD` or >= `1,000 kWh` require **P2 High** priority and an immediate collection hold on the disputed portion.

## Resolution Steps
1. Place disputed invoice balance on a 14-day payment/dunning hold so the customer is not over-debited during renegotiation.
2. Calculate the interpolated actual switch-date read and transmit an `RR` file to the losing trader.
3. If `rrStatus == REJECTED_AC`, attach photo/MEP interval evidence and escalate bilaterally to the losing trader's switching dispute desk.
4. Once `ACCEPTED_AC` is received, update opening read in billing, credit the disputed invoice, and issue a corrected bill.
