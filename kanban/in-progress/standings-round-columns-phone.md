# Story — Round columns fit on a phone (Results)

**Status:** In progress · **Raised:** 2026-11-17 (from `tech-debt.md`, both entries
split out of `results-standings-round-scores.md`)

## What

Keep the overall Score reachable when Results' round columns are open on a
phone, and give a round column whose read failed its own retry or refusal
instead of a bare dash.

## Why it matters

Serves **R1** (a Results viewer reading the standings). At 375 px the round
columns make the table scroll inside its own container, so the page never
scrolls sideways — but the Score the viewer came to read is off to the right,
behind a weak scrollbar hint. A failed round read degrades to dashes with no
explanation, so a viewer cannot tell stale from not yet recorded.

## Before starting

- The share component is `src/common/Standings.tsx`; it is read-only and used
  by Results (with round columns) and Close (without). Any change must keep
  Close's rows unchanged.
- No engine change, no new reads: the data is already there. If a column's
  read fails, reuse the existing retry/refusal patterns (`LoadFailed`,
  `RefusalNotice`) rather than inventing new ones.
- The persona floor is 375 px on every screen and about 1280 px on Organiser
  and Contest Director screens (CLAUDE.md "Definition of done"). Results is a
  viewer screen, so both matter: round columns open by default on a big screen
  and only on request on a phone.
