"""Recompute the report's headline numbers from the CSV files with pandas.

Usage: python3 powerbi/check_values.py powerbi/data

This mirrors the DAX measures in the Power BI report so the numbers on the report page can be
checked without opening Power BI. All data is synthetic.
"""
import sys

import pandas as pd

SNAPSHOT = pd.Timestamp("2026-03-18 14:30:00")  # NZDT wall-clock, the workbench snapshot clock

data_dir = sys.argv[1] if len(sys.argv) > 1 else "powerbi/data"
tickets = pd.read_csv(f"{data_dir}/tickets.csv", encoding="utf-8-sig", parse_dates=["Created At", "Resolved At"])
priorities = pd.read_csv(f"{data_dir}/priorities.csv", encoding="utf-8-sig")
rules = pd.read_csv(f"{data_dir}/rules.csv", encoding="utf-8-sig")

t = tickets.merge(priorities, on="Priority").merge(rules, on="Rule ID")
end = t["Resolved At"].fillna(SNAPSHOT)
t["Elapsed (min)"] = ((end - t["Created At"]).dt.total_seconds() // 60).astype(int)
t["Breached"] = t["Elapsed (min)"] >= t["Resolution Target (min)"]
t["Resolution (hrs)"] = (t["Resolved At"] - t["Created At"]).dt.total_seconds() / 3600
t["Resolved Date"] = t["Resolved At"].dt.normalize()
t["Week Start"] = t["Resolved Date"] - pd.to_timedelta(t["Resolved Date"].dt.weekday, unit="D")


def summarise(frame: pd.DataFrame, by: str) -> pd.DataFrame:
    out = frame.groupby(by).agg(
        Tickets=("Ticket ID", "count"),
        Breached=("Breached", "sum"),
        Rate=("Breached", "mean"),
        MTTR=("Resolution (hrs)", "mean"),
    )
    out["Rate"] = (out["Rate"] * 100).round(1)
    out["MTTR"] = out["MTTR"].round(2)
    return out


print(f"Tickets            {len(t)}  (open {(t['Status'] == 'Open').sum()}, resolved {(t['Status'] == 'Resolved').sum()})")
print(f"SLA Breached       {t['Breached'].sum()}")
print(f"SLA Breach Rate    {t['Breached'].mean() * 100:.1f}%")
print(f"MTTR (hrs)         {t['Resolution (hrs)'].mean():.2f}")
print()
print(summarise(t, "Priority Label").to_string())
print()
print(summarise(t, "Category").sort_values("Tickets", ascending=False).to_string())
print()

resolved = t[t["Status"] == "Resolved"]
rows = []
for week_start in sorted(resolved["Week Start"].unique()):
    week = resolved[resolved["Week Start"] == week_start]
    week_end = week_start + pd.Timedelta(days=6)
    window = resolved[
        (resolved["Resolved Date"] > week_end - pd.Timedelta(days=28)) & (resolved["Resolved Date"] <= week_end)
    ]
    rows.append(
        (
            pd.Timestamp(week_start).date().isoformat(),
            len(week),
            round(week["Resolution (hrs)"].mean(), 2),
            round(window["Resolution (hrs)"].mean(), 2),
        )
    )
print(pd.DataFrame(rows, columns=["Week Start", "Resolved", "MTTR (hrs)", "MTTR 4-Wk Rolling (hrs)"]).to_string(index=False))
