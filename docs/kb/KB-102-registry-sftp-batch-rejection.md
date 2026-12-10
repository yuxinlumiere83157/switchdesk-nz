# KB-102: Registry SFTP Batch Rejections & Gateway ACK Errors

- **KB ID:** `KB-102`
- **Category:** Registry Integration & SFTP Gateway
- **Applies To:** `RULE-001`
- **Audience:** L2 Application Support & L3 Integration Engineering — Rimu Energy (Fictional)

---

## Symptoms
- `sftpBatchStatus` reports `FAILED` or `STALLED`.
- Registry returns file/record rejection codes:
  - `E014_SCHEMA_INVALID` — Malformed CSV column, invalid date format, or missing mandatory field.
  - `E027_PARTICIPANT_LOCK` — Concurrent switch or withdrawal lock active on the ICP.
  - `E041_AUTH_EXPIRED` — SFTP SSH keypair or participant session expired.

## Diagnostic Checks
1. Determine blast radius (`affectedIcpCount`).
   - If `affectedIcpCount >= 5` or `E041_AUTH_EXPIRED`: **Immediate P1** -> Escalate to **L3 Integration Engineering**.
   - If single-ICP `E027_PARTICIPANT_LOCK`: Check Registry ICP event log for duplicate `NT` or pending `NW`.
2. Inspect dead-letter queue growth over the past 30 minutes.
3. Identify any Medically Dependent Customer (MDC) ICPs inside the blocked batch so they are replayed first.

## Resolution & L3 Handoff
- Do **not** manually edit production Registry CSV payloads on the gateway host.
- Attach batch filename, ACK payload, first-failing NZDT timestamp, and affected ICP list when handing off to L3 Integration Engineering.
- After L3 confirms fix and green SFTP heartbeat, verify all replayed files return `000` (Accepted) ACKs and CRM stages advance cleanly.
