# KB-104: Missing AMI/HHR Interval Reads & Legacy NHH Access Issues

- **KB ID:** `KB-104`
- **Category:** Metering & Reads (MDM / MEP)
- **Applies To:** `RULE-006`, `RULE-007`
- **Audience:** L2 Metering Operations & L1 Customer Care — Rimu Energy (Fictional)

---

## Symptoms
- **Scenario A (`RULE-006` — AMI Smart Meter Fault):** `AMI_HHR` or `AMI_NHH` meter has `>= 5` consecutive days of missing EIEP1 interval reads and `mepCommsStatus` is `NO_SIGNAL`, `INTERMITTENT`, or `MODEM_FAULT`.
- **Scenario B (`RULE-007` — Legacy NHH Access Barrier):** `NHH_LEGACY` meter has `>= 3` consecutive estimated bills and field reader notes confirm `meterAccessIssue == true` (locked gate, dog, overgrown enclosure).

## Diagnostic Checks
1. Confirm `meterType` and `mepCode` (`MTRN`, `SMRT`, `KMET`) on the Registry.
2. For **AMI meters**, check MDM SFTP inbox for quarantined/unparsed EIEP1 files first so we don't raise false MEP tickets.
3. Check neighbouring ICPs on the same distributor (`AKDN`/`WGDN`/`CHDN`/`OTDN`) to spot localised cellular tower outages.

## Resolution Steps
- **For `RULE-006` (L2 -> MEP):** Lodge an MEP comms fault service request citing ICP, meter serial, last-good-read date, and `mepCommsStatus`. If `missingReadDays >= 14` or Commercial HHR, keep at **P2**. Record `externalWaitReason` once MEP technician visit is scheduled.
- **For `RULE-007` (Route to L1):** No technical defect exists. Route cleanly back to **L1 Customer Care** to request a customer photo read, update property access instructions, and offer an optional AMI meter upgrade.
