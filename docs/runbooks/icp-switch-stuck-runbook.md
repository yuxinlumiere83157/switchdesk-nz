# L2 Runbook: Troubleshooting Stuck ICP Switches (NT / AN / CS & SFTP Rejections)

- **Document ID:** `RB-SW-001`
- **Owner:** L2 Registry & Switching Operations — Rimu Energy (`ZRMU`, Fictional)
- **Applies To:** `RULE-001` (Registry SFTP Batch Failure) & `RULE-002` (ICP Switch Stuck Past Workbench Window)
- **Related Docs:** [KB-101](../kb/KB-101-icp-switch-stuck-nt-an-cs.md), [KB-102](../kb/KB-102-registry-sftp-batch-rejection.md), [Domain Notes](../domain-notes.md)
- **Synthetic Disclaimer:** This runbook is **a simplified model inspired by** NZ Electricity Authority Schedule 11.3 switching workflows. CLI commands, SQL tables, `Z`-prefixed participant codes (`ZRMU`, `ZTR1`–`ZTR4`, `ZMP1`–`ZMP3`, `ZDN1`–`ZDN4`), and `SIM_E*` gateway error codes are fictional portfolio artifacts.

---

## 1. Purpose & Trigger Conditions

Use this runbook whenever a ticket enters the L2 queue under `RULE-001` or `RULE-002`, indicating either:

1. An outbound/inbound simulated Registry SFTP switch batch failed or returned a synthetic gateway rejection (`SIM_E014_SCHEMA`, `SIM_E027_LOCK`, `SIM_E041_AUTH`), **or**
2. An ICP switch remains in `NT_SENT` for **>= 3 business days** (Schedule 11.3 clause 3 response window is 3 business days) or `AN_RECEIVED` for **>= 10 business days** / carries an AN advice code (`PD`, `OC`, `MU`).

---

## 2. Triage Decision Flow

```mermaid
flowchart TD
    A["Ticket hits RULE-001 or RULE-002"] --> B{"Medically Dependent (MDC) or Disconnection Risk?"}
    B -- "Yes" --> C["Upgrade to P1 (MOD-MDC-01) / Disable SLA Pause / Alert Priority Care"]
    B -- "No" --> D{"SFTP Batch Failed or Synthetic ACK Error?"}
    C --> D
    D -- "Yes (RULE-001)" --> E{"Affected ICP Count >= 5 or SIM_E041_AUTH?"}
    E -- "Yes" --> F["Declare P1 Systemic Incident -> Escalate L3 Integration Engineering"]
    E -- "No" --> G["Inspect Rejected File & Payload -> Requeue or Escalate L3"]
    D -- "No (RULE-002)" --> H{"Check Switch Stage"}
    H -- "NT_SENT >= 3 BD" --> I["Verify NT Delivery on Registry -> Chase Losing Trader Desk"]
    H -- "AN_RECEIVED >= 10 BD or PD/OC/MU" --> J["Review AN Advice Code -> Resolve Site Status or Coordinate NW Withdrawal"]
```

---

## 3. Step-by-Step L2 Diagnostic Procedure

### Step 1: Safety & Customer Impact Check (First 5 Minutes)
1. Confirm whether `medicallyDependentCustomer` is `true` or `disconnectionRisk` is `true`.
2. If **MDC = true**, notify L1 Priority Care immediately (workbench policy inspired by Part 11A Consumer Care Obligations) so supply continuity and interim billing holds are verified before technical investigation continues.
3. Verify the customer's physical move-in date in CRM before considering any `NW` (Notice of Withdrawal).

### Step 2: Check SFTP Gateway & ACK Logs (Simulated Commands)
Inspect the fictional Registry gateway queue to rule out local integration failure before chasing the losing trader:

```bash
# Check outbound switch gateway queue backlog (simulated L2 read-only CLI)
rimu-ctl registry queue --icp 9990012345Z14A2 --last 72h

# Inspect latest synthetic gateway ACK/NACK file status
rimu-ctl registry acks --status REJECTED --since 24h
```

```sql
-- Simulated L2 read-only diagnostic query against switch_events
SELECT
  icp,
  switch_stage,
  losing_trader_code,
  an_response_code,
  sftp_batch_status,
  registry_ack_code,
  updated_at_nzdt
FROM registry_switch_events
WHERE icp = '9990012345Z14A2'
ORDER BY updated_at_nzdt DESC
LIMIT 10;
```

- **If `sftp_batch_status` is `FAILED` or `STALLED` across >= 5 ICPs**, pause individual losing-trader chases and jump directly to **Section 5 (L3 Escalation)**.
- **If `registry_ack_code` is `SIM_E027_LOCK`**, check whether another switch (`NT`) or withdrawal (`NW`) is already open on the Registry for that ICP.

### Step 3: Validate Switching Timeframes & Losing Trader Action
1. Check business days elapsed (excluding NZ national public holidays). Under Schedule 11.3, the losing trader must respond within **3 business days** of Registry notice (cl 3), sets the switch event date within **10 business days** of notice with at least 50% of event dates within **5 business days** in any 12-month period (cl 4), and completes the switch within **5 business days** after the switch event date (cl 5).
2. **Stuck at `NT_SENT` (>= 3 BD):**
   - Verify our `NT` file was accepted by the Registry.
   - Email the fictional losing trader switching desk (`switching@<trader>.example.nz`) citing ICP, `NT` transfer date, and overdue `AN`.
   - Update `externalWaitReason` (for P2–P4 only) so SLA pause state is recorded.
3. **Stuck at `AN_RECEIVED` (>= 10 BD or AN Advice Code `PD`/`OC`/`MU`):**
   - `PD` (*Premises electrically disconnected*): Confirm with customer and distributor (`ZDN1`–`ZDN4`) whether a reconnection service request is required.
   - `OC` (*Occupied premises*): On a move-in switch, re-verify the customer's physical address and meter serial number against ICP attributes in case the wrong ICP was selected.
   - `MU` (*Unmetered supply*): Confirm whether the ICP carries unmetered load and verify tariff/metering eligibility with Implementation before proceeding.

---

## 4. Withdrawal (`NW`) Guardrails

Schedule 11.3 permits switch withdrawals (`NW`/`AW`) up to **2 months** after the switch event date (cl 17) when accepted by the other trader. EA-approved withdrawal advisory codes (published by the Authority under Schedule 11.3 cl 18; see [official list](https://www.ea.govt.nz/documents/171/Approved_switch_withdrawal_advisory_codes.pdf)) include:

- `WP` (**Wrong premises**) — the wrong premises have been or are being switched (due to the trader's error).
- `CX` (**Customer cancellation**) — customer cancels the switch for a reason other than customer error.
- `CE` (**Customer error**) — customer cancels because the original switch request was an error (eg, incorrect information supplied).
- `DF` (**Date failed**) — requested transfer date is more than 10 business days in the future.
- `MI` (**Withdrawn on metering use**) — gaining trader requests withdrawal because of a metering issue.

Always record customer verification / consent timestamp in CRM notes prior to transmitting an `NW`.

---

## 5. Escalation to L3 Integration Engineering

Escalate to **L3 Integration Engineering** if:
- `SIM_E041_AUTH` appears (SFTP SSH key / credential expiry).
- `SIM_E014_SCHEMA` rejects newly generated `NT`/`AN`/`CS` files after a deployment.
- Outbound SFTP dead-letter queue grows for > 30 minutes or affects >= 5 ICPs.

**Required L3 Handoff Template:**
```text
Incident / Ticket ID: SD-XXXX
Rule Matched: RULE-001 (P1/P2)
Affected ICP Count: N (MDC count: M)
Batch Filename / Synthetic ACK Code: NT_ZRMU_20260318_04.csv / SIM_E014_SCHEMA
First Failing Timestamp (NZDT): 2026-03-18 09:35 +13:00
L2 Containment Done: Verified Registry portal reachable; MDC accounts flagged to Priority Care; L1 advised.
```
