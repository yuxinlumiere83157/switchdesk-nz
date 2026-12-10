# KB-102: Registry SFTP Batch Rejections & Gateway ACK Errors

- **KB ID:** `KB-102`
- **Category:** Registry Integration & SFTP Gateway
- **Applies To:** `RULE-001`
- **Audience:** L2 Application Support & L3 Integration Engineering — Rimu Energy (`ZRMU`, Fictional)
- **Context:** Uses synthetic application-level gateway error codes (`SIM_E*`) representing SFTP integration faults in this simplified model.

---

## Symptoms
- `sftpBatchStatus` reports `FAILED` or `STALLED`.
- Simulated Registry gateway returns a synthetic rejection code:
  - `SIM_E014_SCHEMA` — Malformed CSV column, invalid date format, or missing field in outbound switch batch.
  - `SIM_E027_LOCK` — Concurrent switch or withdrawal lock active on the ICP.
  - `SIM_E041_AUTH` — SFTP SSH keypair or participant session expired.

## Diagnostic Checks
1. Determine blast radius (`affectedIcpCount`).
   - If `affectedIcpCount >= 5` or `SIM_E041_AUTH`: **P1** -> Escalate to **L3 Integration Engineering**.
   - If single-ICP `SIM_E027_LOCK`: Check Registry ICP event log for duplicate `NT` or pending `NW`.
2. Inspect dead-letter queue growth over the past 30 minutes.
3. Identify any Medically Dependent Consumer (MDC) ICPs inside the blocked batch so they are prioritized during replay.

## Resolution & L3 Handoff
- Do **not** manually edit production switch CSV payloads on the gateway host.
- Attach batch filename, synthetic ACK payload, first-failing NZDT timestamp, and affected ICP list when handing off to L3 Integration Engineering.
- After L3 confirms recovery and passing SFTP handshake, verify all replayed files return accepted ACKs and CRM stages advance.
