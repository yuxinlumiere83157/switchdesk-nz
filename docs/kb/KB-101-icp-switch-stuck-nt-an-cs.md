# KB-101: Resolving Stuck ICP Switches (NT / AN / CS Switching Delays)

- **KB ID:** `KB-101`
- **Category:** ICP Switching (Registry Operations)
- **Applies To:** `RULE-002`, `RULE-001`, `RULE-003`
- **Audience:** L2 Registry & Switching Operations — Rimu Energy (`ZRMU`, Fictional)
- **Context:** A simplified model inspired by Schedule 11.3 of the Electricity Industry Participation Code 2010 and the EA Registry Functional Specification (primary sources linked in `docs/domain-notes.md`).

---

## Symptoms
- Customer switch remains in `NT_SENT` for **>= 3 business days** with no `AN` (Acknowledgement Notice) from the losing trader (`ZTR1`, `ZTR2`, `ZTR3`, `ZTR4`). Under Schedule 11.3 clause 3, the losing trader must respond within 3 business days of Registry notice — with an `AN`, a completed switch, or a withdrawal request; an `AN` itself is optional for standard (TR) switches.
- Switch received `AN` (`AN_RECEIVED`), but no `CS` (Complete Switch) file arrived after **>= 10 business days** (this workbench's L2 escalation heuristic), or `AN` carries an advice code (`PD`, `OC`, `MU`).

## Diagnostic Checks
1. **Confirm MDC Status:** Check if `medicallyDependentCustomer == true`. Under this workbench's `MOD-MDC-01` policy (inspired by Part 11A Consumer Care Obligations), treat as **P1** and notify L1 Priority Care immediately.
2. **Rule Out Local SFTP Failure:** Verify `sftpBatchStatus == OK` and confirm our `NT` file was accepted. If rejected, switch to **KB-102**.
3. **Decode EA Registry AN Response Codes:**
   - `PD` (**Premises electrically disconnected**): Confirm energisation status with the customer and distributor (`ZDN1`–`ZDN4`).
   - `OC` (**Occupied premises**): On a move-in switch, verify customer address and meter serial number against ICP records in case the wrong premises was selected.
   - `MU` (**Unmetered supply**): Confirm unmetered load attributes and tariff eligibility before completing onboarding.

## Resolution Steps
1. For overdue `NT_SENT` or `AN_RECEIVED` without site blockers, email the losing trader switching desk citing ICP, `NT` transfer date, and expected Schedule 11.3 turnaround (`AN` 3 BD; switch event date <= 10 BD; `CS` <= 5 BD after switch date).
2. For confirmed wrong-premises signups, document customer verification, transmit an `NW` (Notice of Withdrawal — code `WP`, Wrong premises), and submit a new `NT` on the verified ICP.
3. Record `externalWaitReason` (P2–P4 only) so SLA pause state is transparent at shift handover.
