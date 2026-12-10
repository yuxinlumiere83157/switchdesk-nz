# KB-101: Resolving Stuck ICP Switches (NT / AN / CS Schedule 11.3 Delays)

- **KB ID:** `KB-101`
- **Category:** ICP Switching (Registry Operations)
- **Applies To:** `RULE-002`, `RULE-001`, `RULE-003`
- **Audience:** L2 Registry & Switching Operations — Rimu Energy (Fictional)

---

## Symptoms
- Customer switch remains in `NT_SENT` for **>= 3 business days** with no `AN` file from the losing trader (`KAKA`, `WEKA`, `PUKE`, `TAKA`).
- Switch received `AN` (`AN_RECEIVED`), but no `CS` completion file arrived after **>= 10 business days**, or `AN` carries an advisory code (`PD`, `OC`, `MU`).

## Diagnostic Checks
1. **Confirm MDC Status:** Check if `medicallyDependentCustomer == true`. If yes, treat as **P1 (`MOD-MDC-01`)** and alert L1 Priority Care immediately.
2. **Rule Out Local SFTP Failure:** Verify `sftpBatchStatus == OK` and confirm our `NT` file received a clean Registry ACK (`000`). If rejected, switch to **KB-102**.
3. **Decode AN Advisory Codes:**
   - `PD` (Premises Disconnected): Confirm physical energisation status with distributor (`AKDN`/`WGDN`/`CHDN`/`OTDN`).
   - `OC` (Occupied / Premise Mismatch): Verify customer address & meter serial number against ICP before proceeding.
   - `MU` (Metering Config Hold): Check MEP (`MTRN`/`SMRT`/`KMET`) register status on Registry.

## Resolution Steps
1. For overdue `NT_SENT` or `AN_RECEIVED` without advisory blockers, email the losing trader switching desk citing ICP, `NT` transfer date, and Schedule 11.3 turnaround windows.
2. For `OC` wrong-ICP signups, confirm customer consent, transmit an `NW` (Withdrawal — code `WP`), and submit a new `NT` on the verified ICP.
3. Record `externalWaitReason` (P2–P4 only) so SLA pause state is transparent to shift handover.
