# SwitchDesk NZ — Service Desk SLA and MTTR (Power BI)

A one-page Power BI report over the SwitchDesk NZ ticket data. It answers three service desk questions: how many tickets there are and where they sit, how often the resolution SLA is breached, and how long tickets take to resolve (MTTR), by priority, root-cause category and week.

![Service Desk Overview report page](switchdesk-nz-service-desk.png)

**All data in this folder is synthetic.** Rimu Energy is a fictional electricity retailer. No ticket, customer or metric comes from a real organisation.

## Files

| File | What it is |
| --- | --- |
| [`switchdesk-nz-service-desk.pbix`](switchdesk-nz-service-desk.pbix) | The report. Open it in Power BI Desktop. |
| [`switchdesk-nz-service-desk.png`](switchdesk-nz-service-desk.png) | Screenshot of the report page. |
| [`data/tickets.csv`](data/tickets.csv) | Fact table: 2,195 tickets, one row per ticket. |
| [`data/priorities.csv`](data/priorities.csv) | Priority dimension with first response and resolution targets in minutes. |
| [`data/rules.csv`](data/rules.csv) | Triage rule dimension with the root-cause category of each rule. |
| [`check_values.py`](check_values.py) | Recomputes the report's numbers from the CSV files with pandas. |

## Where the data comes from

The CSV files are written by [`scripts/export-powerbi.ts`](../scripts/export-powerbi.ts) (`npm run export:powerbi`). The output is deterministic: running the script again produces identical files.

- **120 open tickets** are the workbench queue in [`src/data/tickets.json`](../src/data/tickets.json), classified by the same rule engine the workbench uses.
- **2,075 resolved tickets are a simulated history.** The workbench dataset is a snapshot of the open queue, so it has no resolution times. To give the report a resolution trend, the export script adds resolved tickets for the twelve weeks before the snapshot, starting Monday 2025-12-22. Each history ticket reuses the attributes of a snapshot ticket and is classified by the same rule engine. Only its created and resolved times are generated, from a fixed seed.
- **Snapshot clock:** 2026-03-18 14:30 NZDT, the same fixed clock the workbench uses. Times in the CSV files are New Zealand local time without a UTC offset.
- The simulated history includes slower Switching and Registry tickets for 4 to 6 March 2026, following the fictional incident [`INC-2026-014`](../docs/postmortems/INC-2026-014-sftp-switch-batch-stall.md), so the weekly trend has an event to explain.

## Data model

A star schema with one fact table and three dimensions.

| Table | Rows | Role |
| --- | --- | --- |
| `Tickets` | 2,195 | Fact table. `Resolved Date` is the date part of `Resolved At`. |
| `Priority` | 4 | Dimension. `Priority Label` is sorted by `Priority Order`. |
| `Rule` | 11 | Dimension. Ten triage rules plus the `RULE-999` fallback. |
| `Date` | 91 | Calculated date table, 2025-12-22 to 2026-03-22, with `Week Start` (Monday). |

Relationships are many-to-one with a single filter direction:

- `Tickets[Priority]` to `Priority[Priority]`
- `Tickets[Rule ID]` to `Rule[Rule ID]`
- `Tickets[Resolved Date]` to `Date[Date]`

## Measures

```dax
Tickets = COUNTROWS ( Tickets )

SLA Breached =
VAR SnapshotTime = DATE ( 2026, 3, 18 ) + TIME ( 14, 30, 0 )
RETURN
    COUNTROWS (
        FILTER (
            Tickets,
            DATEDIFF (
                Tickets[Created At],
                COALESCE ( Tickets[Resolved At], SnapshotTime ),
                MINUTE
            ) >= RELATED ( Priority[Resolution Target (min)] )
        )
    )

SLA Breach Rate = DIVIDE ( [SLA Breached], [Tickets] )

MTTR (hrs) =
AVERAGEX (
    FILTER ( Tickets, NOT ISBLANK ( Tickets[Resolved At] ) ),
    DATEDIFF ( Tickets[Created At], Tickets[Resolved At], MINUTE ) / 60
)

MTTR 4-Wk Rolling (hrs) =
CALCULATE (
    [MTTR (hrs)],
    DATESINPERIOD ( 'Date'[Date], MAX ( 'Date'[Date] ), -28, DAY )
)
```

The date table:

```dax
Date =
ADDCOLUMNS (
    CALENDAR ( DATE ( 2025, 12, 22 ), DATE ( 2026, 3, 22 ) ),
    "Week Start", [Date] - WEEKDAY ( [Date], 2 ) + 1
)
```

## Definitions and limits

- **SLA breach** means the time from created to resolved reached the priority's resolution target. For an open ticket the clock runs to the snapshot time. Targets are P1 4 hours, P2 8 hours, P3 24 hours and P4 72 hours, the workbench's own design choices.
- **Breaches are measured on elapsed time, the same rule the workbench uses.** No time is deducted for tickets waiting on a third party, because the data has an `External Wait` flag but no wait durations. The 14 open tickets the report counts as breached are the 14 the workbench shows as `BREACHED` at the snapshot clock.
- **MTTR** is the mean created-to-resolved time in hours over resolved tickets. Open tickets are excluded.
- **The weekly trend is by resolution date**, with weeks starting on Monday. The week of 16 March is partial, through Wednesday 14:30.
- **The 4-week rolling MTTR** covers the 28 days ending on the last day of each week.
- First response targets are in `priorities.csv` for reference. The data has no first-response timestamps, so the report has no first-response measure.

## Check values

Run `python3 powerbi/check_values.py powerbi/data` (needs pandas) to recompute these from the CSV files.

| Measure | Value |
| --- | --- |
| Tickets | 2,195 (120 open, 2,075 resolved) |
| SLA Breached | 180 |
| SLA Breach Rate | 8.2% |
| MTTR (hrs) | 13.12 |

| Priority | Tickets | SLA Breached | SLA Breach Rate | MTTR (hrs) |
| --- | ---: | ---: | ---: | ---: |
| P1 Critical | 77 | 15 | 19.5% | 2.49 |
| P2 High | 585 | 67 | 11.5% | 4.51 |
| P3 Medium | 1,025 | 88 | 8.6% | 12.52 |
| P4 Low | 508 | 10 | 2.0% | 25.04 |

| Category | Tickets | SLA Breach Rate | MTTR (hrs) |
| --- | ---: | ---: | ---: |
| Metering reads | 658 | 5.3% | 17.45 |
| ICP switching | 542 | 11.1% | 11.08 |
| Billing and rating | 315 | 13.0% | 7.10 |
| Customer portal | 224 | 3.6% | 22.56 |
| Solar and DG tariff | 146 | 5.5% | 10.37 |
| Payments reconciliation | 118 | 7.6% | 8.08 |
| Registry integration | 111 | 9.9% | 3.86 |
| Unclassified | 81 | 9.9% | 11.47 |

| Week starting | Resolved | MTTR (hrs) | MTTR 4-Wk Rolling (hrs) |
| --- | ---: | ---: | ---: |
| 2025-12-22 | 161 | 12.28 | 12.28 |
| 2025-12-29 | 178 | 12.70 | 12.50 |
| 2026-01-05 | 156 | 13.52 | 12.82 |
| 2026-01-12 | 162 | 12.05 | 12.63 |
| 2026-01-19 | 177 | 12.97 | 12.81 |
| 2026-01-26 | 185 | 12.94 | 12.87 |
| 2026-02-02 | 164 | 13.00 | 12.75 |
| 2026-02-09 | 170 | 12.79 | 12.93 |
| 2026-02-16 | 152 | 12.28 | 12.77 |
| 2026-02-23 | 175 | 14.79 | 13.26 |
| 2026-03-02 | 171 | 15.38 | 13.86 |
| 2026-03-09 | 161 | 12.20 | 13.73 |
| 2026-03-16 (partial) | 63 | 13.99 | 14.15 |

## How to open it

1. Install [Power BI Desktop](https://www.microsoft.com/power-platform/products/power-bi/desktop) (Windows, free).
2. Open `switchdesk-nz-service-desk.pbix`. The data is imported into the file, so the report opens without the CSV files.
3. To refresh from the CSV files, go to **Transform data > Data source settings** and point the three sources at your local copy of `powerbi/data/`.
