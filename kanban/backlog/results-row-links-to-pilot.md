# Story — Results standings rows open a pilot's breakdown (Results)

**Status:** Backlog · **Raised:** 2026-11-11 (split from
`competitor-draw-and-standings.md`)

## What

The Results viewer's standings (`src/results/ResultsHome.tsx`) shows plain rows.
`competitor-draw-and-standings.md` builds a per-pilot round-by-round breakdown at
`/competitions/$competitionId/results/pilot/$competitorId`. Make each standings
row open that breakdown.

## Why it matters

Serves **R2** (Results viewer): from the standings, tap a pilot to see their
round by round. Today the detail is reachable only by walking each task-round.

## Before starting

- **Depends on** `competitor-draw-and-standings.md` (the breakdown page and its
  route).
- **Law 3.** The breakdown shows the engine's values only: no dropped-score
  marking, no per-round totals, no gap figures.
- **Placement.** The route is under `results/`, so the Results viewer can link to
  it without leaving its area.
- **End-to-end:** none, because Vitest covers a link; the breakdown's own values
  are driven by the e2e in `competitor-draw-and-standings.md`.
