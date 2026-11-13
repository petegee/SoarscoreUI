# Story — The detailed view while a competition is in progress (Results)

**Status:** Complete, built 2026-11-13 · **Raised:** 2026-11-13 (owner)

## What

The Results page offers its **Detailed view** — one table per drawn round with
every pilot's captured metrics, the engine's raw, normalised and running-total
scores, and an incidents column — only once the competition has been finalised.
Offer it throughout the day too: the link appears whenever there are scores, and
the detailed view reads live (polled) while the competition is provisional,
settling to a single read once it is finalised.

## Why it matters

Serves the Results viewer (`docs/jobs-to-be-done.md`) and its **R1** — "current
standings… provisional or finalised… refreshed as scores arrive" — plus the
round-by-round detail behind **R2**. A pilot between flights, or family at home,
can watch how each round scored as the day unfolds, not only after the
prize-giving.

## Before starting

- Nothing blocks it: `/competition-progress`, the read behind the running-total
  column, is already in the engine's OpenAPI document
  (`src/api/schema.d.ts`, `/competition-progress`).
- Placings in the round tables come from `standingRows`, the engine's current
  placings — the same the Standings show while provisional — so the two views
  agree.
- Law 3 holds: every figure, the running total included, stays the engine's.

## Plan

- **WI-1, the link** (`src/common/Standings.tsx`): offer **Detailed view**
  whenever the standings have scores, finalised or not.
- **WI-2, the page** (`src/results/DetailedResultsPage.tsx`): render the
  detailed view instead of the "published at finalisation" note, with a
  provisional marker while provisional.
- **WI-3, live reads** (`src/results/DetailedResults.tsx`,
  `src/results/queries.ts`): poll the rounds, entries, event log and running
  totals while provisional; read once when finalised (a finalised competition
  never changes under this view).
- **WI-4, the freshness line** (`src/results/DetailedResults.tsx`): while
  provisional, say when the engine last answered, and that a failed refresh is
  showing older data — the line the standings and a task-round's results carry
  (`engineering-rigour.md` WI-8).
- **WI-5, tests** (`src/results/results.test.tsx`).

**End-to-end:** none, because Vitest covers the rendering and the poll interval
over `src/test/fakeEngine.ts`; no new wire shape. The Results screen is driven
by `e2e/organiser-day.spec.ts`, so the suite was run anyway (below).

## As built

- **WI-1:** the `finalisation &&` guard came off the button in
  `src/common/Standings.tsx`; it shows whenever the standings have scores.
  *Standings* is shared by Results and Close (`organise/ClosePage.tsx`), so the
  link now also appears on the organiser's Close page while provisional —
  intended: the organiser can preview the matrix before finalising, and it
  matches what the identical `finalisation &&` guard already did after
  finalisation.
- **WI-2:** `DetailedResultsPage` always renders `DetailedResults`, with the
  standings' own **Provisional** badge and note above it while provisional.
- **WI-3:** `useCompetitionProgress` and `useEventLog` gained an optional
  `poll`; `DetailedResults` derives `live = finalisation ? undefined : poll` and
  passes it to the rounds, entries, event log and progress reads (the standings
  already polled). Nothing about the finalised read-once path changed.
- **WI-4:** a dimmed `Updated HH:MM:SS` (or "Couldn't refresh just now…"),
  `aria-live="polite"`, over the newest of the page's reads, shown only while
  provisional.
- **WI-5:** the two provisional-behaviour tests were rewritten (the link is
  offered, the view renders live), plus polls-vs-read-once and freshness tests.

## Verification

- `npm run lint`, `npm run format:check`, `npm run build` and `npm test` (929)
  green; `npm run e2e` (16) green.
- Browser check at 375 px against the local engine (competition in progress):
  the **Detailed view** button shows beside *Standings*, opens the page with the
  **Provisional** marker and all nine round tables, no sideways scroll on either
  screen, no console errors. Driven by a throwaway Playwright script (deleted).
- Not run: `npm run api:check` (no engine contract change; `/competition-progress`
  was already in the schema).

## Notes and debt

- A competition finalised **while the page is open** keeps polling and keeps the
  **Provisional** marker until a remount or window-focus refetch: the switch
  keys off `/competition`, which is never polled (`docs/architecture.md` §7).
  Same as `ResultsHome`'s badge; recorded in `tech-debt.md`.
- While provisional the view polls the full-payload event log for its Incidents
  column; recorded in `tech-debt.md` with the lighter alternatives.
