# L2 Runbook: Troubleshooting Stuck ICP Switches (NT / AN / CS & SFTP Rejections)

- **Document ID:** `RB-SW-001`
- **Owner:** L2 Registry & Switching Operations — Rimu Energy (Fictional)
- **Applies To:** `RULE-001` (Registry SFTP Batch Failure) & `RULE-002` (ICP Switch Stuck Past Schedule 11.3 Window)
- **Related KBs:** [KB-101](../kb/KB-101-icp-switch-stuck-nt-an-cs.md), [KB-102](../kb/KB-102-registry-sftp-batch-rejection.md)
- **Synthetic Disclaimer:** Commands, table names, and participant codes (`RIMU`, `KAKA`, `WEKA`, `PUKE`, `TAKA`) are entirely fictional for training and portfolio demonstration.

---

## 1. Purpose & Trigger Conditions

Use this runbook whenever a ticket enters the L2 queue under `RULE-001` or `RULE-002`, indicating either:

1. An outbound/inbound Registry SFTP switch batch failed or returned a rejection ACK (`E014_SCHEMA_INVALID`, `E027_PARTICIPANT_LOCK`, `E041_AUTH_EXPIRED`), **or**
2. An ICP switch remains in `NT_SENT` for **>= 3 business days** (no `AN` acknowledgement) or `AN_RECEIVED` for **>= 10 business days** / blocked with an advisory code (`PD`, `OC`, `MU`).

---

## 2. Triage Decision Flow

```mermaid
flowchart TD
    A["Ticket hits RULE-001 or RULE-002"] --> B{"Medically Dependent (MDC) or Disconnection Risk?"}
    B -- "Yes" --> C["Upgrade to P1 (MOD-MDC-01) / No SLA Pause / Immediate Duty Alert"]
    B -- "No" --> D{"SFTP Batch Failed or Registry ACK Error?"}
    C --> D
    D -- "Yes (RULE-001)" --> E{"Affected ICP Count >= 5 or E041_AUTH_EXPIRED?"}
    E -- "Yes" --> F["Declare P1 Systemic Incident -> Escalate L3 Integration Engineering"]
    E -- "No" --> G["Inspect Rejected File & Payload -> Requeue or Escalate L3"]
    D -- "No (RULE-002)" --> H{"Check Switch Stage"}
    H -- "NT_SENT >= 3 BD" --> I["Verify NT Delivery on Registry -> Chase Losing Trader Desk"]
    H -- "AN_RECEIVED >= 10 BD or PD/OC/MU" --> J["Inspect AN Advisory Code -> Resolve Premise/Debt Hold or Request NW Withdrawal"]
```

---

## 3. Step-by-Step L2 Diagnostic Procedure

### Step 1: Safety & Customer Impact Check (First 5 Minutes)
1. Confirm whether `medicallyDependentCustomer` is `true` or `disconnectionRisk` is `true`.
2. If **MDC = true**, notify L1 Priority Care immediately so supply continuity and interim billing protection are confirmed before technical investigation continues.
3. Verify the customer's physical move-in date in CRM to avoid sending an invalid `NW` (withdrawal) on an active move-in switch.

### Step 2: Check SFTP Gateway & Registry ACK Logs (Simulated Commands)
Inspect the fictional Registry gateway queue to rule out local integration failure before chasing the losing trader:

```bash
# Check outbound switch gateway queue backlog (simulated L2 read-only CLI)
rimu-ctl registry queue --icp 9990012345WL4A2 --last 72h

# Inspect latest Registry ACK/NACK file status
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
WHERE icp = '9990012345WL4A2'
ORDER BY updated_at_nzdt DESC
LIMIT 10;
```

- **If `sftp_batch_status` is `FAILED` or `STALLED` across >= 5 ICPs**, STOP chasing individual losing traders and jump directly to **Section 5 (L3 Escalation)**.
- **If `registry_ack_code` is `E027_PARTICIPANT_LOCK`**, check whether another switch (`NT`) or withdrawal (`NW`) is already active on the Registry for that ICP.

### Step 3: Validate Schedule 11.3 Window & Losing Trader Action
1. Confirm **business days** elapsed (exclude NZ national public holidays and regional anniversary days where applicable).
2. **Stuck at `NT_SENT` (>= 3 BD):**
   - Verify our `NT` file received a `000` (Accepted) ACK from the Registry.
   - Email the fictional losing trader switching desk (`switching@<trader>.example.nz`) citing ICP, `NT` transfer date, and Schedule 11.3 breach notice.
   - Update `externalWaitReason` (for P2–P4 only) so SLA pause transparency is recorded.
3. **Stuck at `AN_RECEIVED` (>= 10 BD or Advisory Code `PD`/`OC`/`MU`):**
   - `PD` (Premises Disconnected): Confirm with customer & distributor (`AKDN`/`WGDN`/`CHDN`/`OTDN`) whether a reconnection service request is needed before switch completion.
   - `OC` (Occupied / Incorrect Premise): Re-verify customer physical address & meter serial number against ICP attributes. If wrong ICP selected during onboarding, initiate `NW` (Notice of Withdrawal) with code `WP` (Wrong Premises) and raise a fresh `NT` on the correct ICP.
   - `MU` (Metering Unmetered / Config Hold): Verify meter category and MEP (`MTRN`/`SMRT`/`KMET`) details in Registry.

---

## 4. Rollback & Withdrawal (`NW`) Guardrails

Do **not** submit an `NW` (Notice of Withdrawal) unless one of the following is verified:
- Wrong ICP was entered during sign-up (`WP` — Wrong Premises).
- Customer explicitly cancelled within cooling-off window (`CX` — Customer Cancellation).
- Duplicate switch request was lodged in error (`DF` — Date Failed / duplicate).

Always record customer consent timestamp in CRM notes prior to transmitting an `NW`.

---

## 5. Escalation to L3 Integration Engineering

Escalate immediately to **L3 Integration Engineering** if:
- `E041_AUTH_EXPIRED` appears (SFTP SSH key / credential expiry).
- `E014_SCHEMA_INVALID` rejects newly generated `NT`/`AN`/`CS` files after a deployment.
- Outbound SFTP dead-letter queue grows for > 30 minutes or affects >= 5 ICPs.

**Required L3 Handoff Template:**
```text
Incident / Ticket ID: SD-XXXX
Rule Matched: RULE-001 (P1/P2)
Affected ICP Count: N (MDC count: M)
Batch Filename / ACK Code: NT_RIMU_20260318_04.csv / E014_SCHEMA_INVALID
First Failing Timestamp (NZDT): 2026-03-18 09:35 +13:00
L2 Containment Done: Verified Registry portal up; MDC customers flagged to Priority Care; L1 advised.
```
