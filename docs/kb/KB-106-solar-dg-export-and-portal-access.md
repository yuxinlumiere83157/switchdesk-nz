# KB-106: Solar / DG Export Tariff Mapping & Customer Portal Access

- **KB ID:** `KB-106`
- **Category:** Implementation, Tariff Configuration & Digital Portal
- **Applies To:** `RULE-008`, `RULE-010`
- **Audience:** L2 Implementation / Digital App Support & L1 Service Desk — Rimu Energy (`ZRMU`, Fictional)
- **Context:** All tickets, tariffs, and error codes in this article are synthetic portfolio fixtures, not production data.

---

## Part A: Unmapped Solar / Distributed Generation Export Tariff (`RULE-008`)

### Symptoms
- Customer has active solar PV (`hasDistributedGenSolar == true`) and an active export (injection) register on the Registry/MEP (`exportRegisterPresent == true`), but bills show zero export credits (`exportTariffMapped == false`).

### Resolution (L2 Implementation & Tariff Config)
1. Confirm export register serial number and flow direction (`I` — Injection) in Registry metering records.
2. Map Rimu Energy's solar buy-back tariff effective from the switch or DG commissioning date.
3. Pull missed export kWh from MDM interval history, calculate retrospective buy-back credit, and verify the next draft bill shows an `Export Credit` line item.

---

## Part B: Customer Portal Auth & Post-Switch ICP Link Errors (`RULE-010`)

| Portal Error Code | Scope | Tier & Priority | Action |
| :--- | :--- | :--- | :--- |
| `MFA_LOCKOUT` / `TOKEN_EXPIRED` | Single user | **L1 (P4)** | Complete 2-factor identity verification, clear MFA lockout / resend reset link, confirm login. |
| `AUTH_401_ICP_UNLINKED` | Single post-switch user | **L2 (P3)** | Verify Active ICP in billing DB, trigger CRM-to-Portal ICP link resync job, confirm dashboard loads. |
| `SSO_503_GATEWAY` / `widespreadOutageAlert` | Multi-user outage | **L3 (P1)** | Post L1 call-centre advisory banner, attach failing HTTP trace IDs, escalate to **L3 Digital Platform Engineering**. |
