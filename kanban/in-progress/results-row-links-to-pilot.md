# Story — Results standings rows open a pilot's breakdown (Results)

**Status:** In progress · **Raised:** 2026-11-11 (split out of
`competitor-draw-and-standings.md` WI-10)

## What

The Results viewer's standings table (`src/common/Standings.tsx`, shown on
`/competitions/$competitionId/results` and, read-only, on Close) should open the
same per-pilot round-by-round breakdown the competitor's Standings rows open:
`/competitions/$competitionId/results/pilot/$competitorId`
(`src/results/PilotResultsPage.tsx`). Today only the competitor's own Standings
page links its rows; the shared Results table does not.

## Why it matters

Serves **R1** (a Results viewer reading the standings). A viewer who wants to
know how one pilot reached their placing should be able to drill in from the
standings, not only from the competitor's own screens.

- The breakdown is a **pilot's cross-round view** (one line per task-round they
  are drawn in), not a round's group-by-group results, so it is closer to R1
  than to R2 ("see a round's results"). A distinct Results-viewer job — "see how
  one pilot got their placing" — may be warranted; **owner to confirm** whether
  R1, R2 or a new job fits before this is built.

## Before starting

- The breakdown page exists and takes no competitor gate (built by
  `competitor-draw-and-standings.md` WI-6): any signed-in person may open it.
- `src/common/Standings.tsx` is shared by Results and Close. Link only the
  Results copy, or make the row link optional so Close keeps its read-only rows
  (Close is the director's finalise screen, `director-shell-run-the-day.md`).
- `kanban/tech-debt.md`: the breakdown reads one `/task-round-result` per
  task-round the pilot is drawn in; from Results that is the same N reads per
  poll. Fine at club scale; a pilot-results read in the engine would make it one.
