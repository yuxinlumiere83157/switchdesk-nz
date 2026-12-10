# KB-104: Missing AMI/HHR Interval Reads & Legacy NHH Access Issues

- **KB ID:** `KB-104`
- **Category:** Metering & Reads (MDM / MEP)
- **Applies To:** `RULE-006`, `RULE-007`
- **Audience:** L2 Metering Operations & L1 Customer Care — Rimu Energy (`ZRMU`, Fictional)
- **Context:** A simplified model distinguishing inbound MEP-to-Trader MDM interval read feeds from EIEP1/EIEP3 Trader-to-Distributor exchanges (see `docs/domain-notes.md`).

---

## Symptoms
- **Scenario A (`RULE-006` — AMI Smart Meter Fault):** `AMI_HHR` or `AMI_NHH` meter has `>= 5` consecutive days of missing MEP/MDM interval read files and `mepCommsStatus` is `NO_SIGNAL`, `INTERMITTENT`, or `MODEM_FAULT`.
- **Scenario B (`RULE-007` — Legacy NHH Access Barrier):** `NHH_LEGACY` meter has `>= 3` consecutive estimated bills and field reader notes confirm `meterAccessIssue == true` (locked gate, dog, overgrown enclosure).

## Diagnostic Checks
1. Confirm `meterType` and fictional `mepCode` (`ZMP1`, `ZMP2`, `ZMP3`) on the Registry.
2. For **AMI meters**, check the MDM SFTP inbox for quarantined or unparsed MEP read files first before lodging an external MEP service request.
3. Check neighbouring ICPs on the same fictional distributor (`ZDN1`–`ZDN4`) to identify localised cellular or mesh comms dropouts.

## Resolution Steps
- **For `RULE-006` (L2 -> MEP):** Lodge an MEP comms fault service request citing ICP, meter serial, last-good-read date, and `mepCommsStatus`. If `missingReadDays >= 14` or Commercial HHR, keep at **P2**. Record `externalWaitReason` once an MEP technician visit is scheduled.
- **For `RULE-007` (Route to L1):** No platform defect is present. Route back to **L1 Customer Care** to request a customer photo read, update property access instructions, and offer an optional AMI meter upgrade referral if eligible.
