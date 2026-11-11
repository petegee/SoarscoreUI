# Story — Competitor's draw and standings (Results)

**Status:** Backlog · **Raised:** 2026-11-11 (UX review against
`docs/jobs-to-be-done.md`)

## What

The competitor shell's other two tabs (`competitor-shell.md`), each centred
on the person.

- **My draw.**
  - One row per task-round the person is drawn in, in draw order: round,
    task, group, spot, group-mates by name, and the one-line task summary.
  - A "hide completed" filter, on the engine's task-round state.
  - Completed rows show the engine's task-round result for the person's
    group, with them highlighted, linking to the full task-round results.
  - Optional: how many times they meet each pilot, from `/draw-matrix`.
- **Standings.**
  - Opens scrolled to the person's row, with their neighbours above and
    below.
  - A pinned bar keeps their place, total and field size in view
    ("You: =7th of 32 · 4,812"); tapping it returns to their row.
  - Phone-sized rows (place, pilot, total); tapping a pilot opens their
    round-by-round breakdown.
  - Provisional or finalised, completeness, shared places and pending ties
    as the engine says them. No result is not zero.
  - A team toggle when they're in a scoring team, their team highlighted.

## Why it matters

Serves **C4, C5, C6, C7, C8** (Competitor). A pilot wants their plan for the
day, who they're up against and where they stand, on their phone. Today the
draw has no pilot view, and standings start at first place with nothing
marking the person.

## Before starting

- **Depends on** `competitor-shell.md` (the tabs).
- **Law 3.** No gap to the next place and no head-to-head tallies. Show the
  engine's values side by side; a derived figure would be an `ss_` story.
- **Not "up next".** My draw shows the plan; the pilot matches it to what's
  called on the field (`kanban/deferred-decisions.md` "No run-control").
- **Reads:** `/competition` (draw and groups), `/competition-roster`,
  `/competition-result`, `/task-round-result`, `/task-round-recording`,
  `/competition-team-result`, `/draw-matrix`. Poll as the other live views
  do (`docs/architecture.md` §7).
- **Reuse** `src/results/standings.ts` (rows already in the engine's order).
- **End-to-end:** decide at start.
