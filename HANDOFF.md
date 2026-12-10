# Handoff — `fix/rule-metadata-evidence-modals`

> Working note for the next agent / reviewer. Delete or move this file before merging to `main`.

## Status

- **Branch:** `fix/rule-metadata-evidence-modals`, cut from `main` @ `af869e7`.
- **Commit state:** all changes are **uncommitted** in the working tree. See them with `git diff main` plus the untracked files `src/components/useEscapeKey.ts` and this file.
- **Rounds so far:**
  1. A review-and-fix pass by the first agent.
  2. An independent review by a second agent.
  3. Fixes for that review's findings by the first agent.
  4. The two policy changes approved by the owner (this update).
- **Round 3:** the owner approved both policy recommendations (breach wins over pause; `STALLED` also triggers `MOD-MDC-01`). Both are implemented. See [Round 3](#round-3-owner-approved-policy-changes).

## Project in one paragraph

SwitchDesk NZ is a static React 19 + Vite 6 + TypeScript portfolio demo: an L2 application-support triage workbench for a fictional NZ electricity retailer (Rimu Energy, `ZRMU`). 120 synthetic tickets (`src/data/tickets.json`, generated deterministically by `scripts/generate-tickets.ts`) are classified by 10 ordered, pure rules (`src/engine/rules.ts`, first match wins by ascending `order`). Two safety modifiers are then applied (`MOD-MDC-01`, `MOD-DISC-02` in `src/engine/classifier.ts`), with `RULE-999` as the fallback, and the SLA is evaluated against a fixed snapshot clock (`src/engine/sla.ts`, `2026-03-18T14:30+13:00`). There is no LLM and no backend. See `README.md` and `docs/domain-notes.md`.

## Changes on this branch

### Round 1 (first pass)

| # | Where | Problem → fix |
|---|---|---|
| 1 | `rules.ts` RULE-002, RULE-005 | `defaultPriority` said P2 but the real base is P3 → set to P3. |
| 2 | `rules.ts` RULE-003 | Evidence claimed ">= 200 kWh" even when only `REJECTED_AC` triggered → variance evidence only when met; separate rejected-AC evidence. |
| 3 | `rules.ts` RULE-004 | Summary said "(+0%)" with no variance → percentage omitted when 0. |
| 4 | `KbModal.tsx`, `RuleSimulatorModal.tsx` | Added `aria-labelledby` names. (Escape handling was reworked in round 2; see #9.) |
| 5 | `tests/rules.test.ts` | Metadata-consistency test (minimal match per rule ⇒ default priority / tier / KBs), plus RULE-003 and RULE-004 regression tests. |

### Round 2 (fixes for the independent review)

| # | Where | Problem → fix |
|---|---|---|
| 6 | `App.tsx` deep-link parsing | `?demo=1.5` and `?kb=constructor` white-screened the app → `demo` must be a whole number in range; `kb` must be the catalog's own key (`Object.hasOwn`). |
| 7 | `App.tsx` `selectedItem` | An empty filter result still showed SD-1001's evidence → fall back to `filtered[0] ?? null`, so the inspector shows "No ticket selected". |
| 8 | `App.tsx` KPI card | "Total Synthetic Queue" stayed active while a search or rule filter was set → new `hasActiveFilters` covers all filters. |
| 9 | `App.tsx` + `useEscapeKey.ts` | With both dialogs open, Escape closed the **bottom** dialog (KB) first → one Escape handler in `App` closes the simulator first (it renders later at the same z-index, so it is on top), then the KB. The per-modal hooks were removed. |
| 10 | `sla.ts` | Minute rounding flipped the status up to 30 s early → status compares raw ms (`elapsedMs >= targetMs`, `>= targetMs * 0.75`). `elapsedMinutes` is now floored, for display only. |
| 11 | `rules.ts` RULE-001 | 2–4 ICPs were called "Single-ICP", and the `>= 5` condition was listed as matched → the summary names the ICP count, and the evidence says "below / met P1 systemic threshold". |
| 12 | `rules.ts` RULE-002 | A blocking AN code (PD/OC/MU) on a young switch was described as "CS overdue" with an age-threshold claim → age evidence only when a threshold is crossed. A blocking-code summary and rationale were added. Rationale now separates the ≥12 BD and disconnection-risk branches. |
| 13 | `rules.ts` RULE-003 | A missing variance was reported as "0 kWh"; `PENDING_AC` and `ACCEPTED_AC` said "requiring RR file submission" → the variance shows as "unquantified" when missing, and the summary follows the RR state (none / pending / rejected / accepted, per KB-103). Description now says either trigger is enough. |
| 14 | `rules.ts` RULE-004 | A missing amount was shown as "$0 NZD", and the description said ">200%" → "amount not supplied"; the description lists the three independent triggers with `>=`. |
| 15 | `rules.ts` RULE-006 | The condition said `!= HEALTHY` but a missing status does not match → condition and evidence list `NO_SIGNAL / INTERMITTENT / MODEM_FAULT`. The rationale says "Commercial ICP" (as in the code), not "Commercial HHR". |
| 16 | `rules.ts` RULE-009 | A parser fault on <5 ICPs (P2/L3) was explained as "single-account … P3" → it now has its own rationale. |
| 17 | `README.md`, `docs/sla-escalation-matrix.md` | The rule table now matches the code: RULE-002 disconnection risk ⇒ P2; RULE-003 either trigger; RULE-004 triggers and the multiplier ≥3 ICPs P1; RULE-006 fault values; RULE-009 parser <5 / ≥5. The SLA matrix says "Commercial ICP". |
| 18 | `App.tsx` walkthrough, `README.md` | **Found in round 2, not by the reviewer.** SD-1011 was described as "base P3 → P1", but it also has `disconnectionRisk`, so its real base is P2 → the text now says P2 → P1. The data is unchanged. |
| 19 | tests | 9 new unit tests: SLA exactly-75% and exactly-at-deadline boundaries; RULE-001/002/003/004/009 regressions; RULE-002 blocking code alone (and the same switch with no code ⇒ RULE-999). 6 new E2E tests: stacked-dialog Escape; 4 invalid deep-link params; empty-filter inspector. |

## Verification (re-run after round 3, 2026-12-10)

| Check | Result |
|---|---|
| `npm run typecheck` | pass |
| `npm test` | 43/43 pass (round 3) |
| `npm run build` | pass |
| `npm run triage` | runs; P1 14 / P2 42 / P3 54 / P4 10 (unchanged from `main`) |
| `npm run generate:data` | `tickets.json` byte-identical |
| `npm run test:e2e` | 11/11 pass (round 3) |
| Mutation check (the reviewer's three mutants: `>= 75%` → `> 75%`, breach at deadline → after, drop the AN blocking-code trigger) | each now fails exactly 1 test; sources were restored and verified with `cmp` |
| Behaviour diff vs `main` over all 120 tickets | 49 tickets have text changes (`rootCauseSummary`, `priorityRationale`, `matchedEvidence`). **0 structural changes:** rule, base and final priority, category, tier, SLA status and remaining minutes are all identical. |

## Round 3 (owner-approved policy changes)

| # | Where | Change |
|---|---|---|
| 20 | `src/engine/sla.ts` | **A breach wins over a pause.** A P2–P4 ticket with `externalWaitReason` is `PAUSED_EXTERNAL` only before its deadline. Once `elapsed >= target` it is `BREACHED` and counts in the breach KPI. `pauseReason` is still returned so the wait reason stays visible. (The model has no pause-start time, so a wait reason cannot prove the clock stopped before the deadline.) |
| 21 | `TicketInspector.tsx` | A breached ticket with a wait reason shows "Pause Not Applied: resolution deadline has passed…" under "External Wait". |
| 22 | `src/engine/classifier.ts` | **`MOD-MDC-01` also fires on `sftpBatchStatus == 'STALLED'`**, the same gateway-fault predicate as RULE-001. Its modifier reason text mentions failed or stalled batches. |
| 23 | `README.md`, `docs/sla-escalation-matrix.md`, `RuleCatalogView.tsx` | MDC trigger wording says FAILED or STALLED. The SLA matrix has a new "A breach always wins over a pause" policy bullet. |
| 24 | tests | `sla.test.ts`: the old "overdue P3 is PAUSED" case is now a not-yet-overdue P3. A new test covers overdue + wait ⇒ BREACHED with the reason kept, including exactly at the deadline. `rules.test.ts`: MDC with FAILED and with STALLED ⇒ P1, L3 kept, no pause. E2E: `+4h` ⇒ SD-1030 is BREACHED and shows "Pause Not Applied". |

**Effect on the demo data:**
- Default clock: **no change** (BREACHED 14, PAUSED 14). No ticket is overdue-and-paused, and no MDC ticket has a STALLED batch.
- After `+4h`: SD-1030 (−62 min) and SD-1081 (−149 min) now count as BREACHED with their wait reasons shown. BREACHED goes 39 → 41 and PAUSED 14 → 12, compared with the old logic.

## Environment gotchas

- In the Claude Code sandbox, `tsx` (`npm run triage`, `npm run generate:data`) fails with `listen EPERM … .pipe`, and `npm run test:e2e` fails with `listen EPERM 127.0.0.1:4173`. Run them outside the sandbox, or set `sandbox.network.allowLocalBinding: true`.
- The `failed to copy trust settings of system certificate` lines inside the sandbox are noise.
- Run `npm run build` before `npm run test:e2e`; it serves `dist/` with `vite preview`.

## Still not done

- Dialogs have no focus trap, and focus is not moved in or returned on close.
- `rules.ts` (~900 lines) could be split per rule. The queue filter/sort logic in `App.tsx` could move into a tested hook.
- Reviewer's suggestion, not yet done: a small decision-table test per multi-trigger rule. Each row would hit exactly one trigger and assert the evidence that must appear, the facts that must not appear, and the next step.

## Suggested next steps

1. Re-review `git diff main` independently. Rounds 1–3 were written by the same agent; only round 1 was reviewed by another agent.
2. Optional: replace the breach-wins rule with real pause accounting (`pausedAt` / accumulated pause minutes) if the demo should model clock-stopping waits.
3. Commit, open a PR, and let CI (`ci.yml`) run the same checks on Ubuntu with bundled Chromium.
