# Story — Results standings rows open a pilot's breakdown (Results)

**Status:** Complete, built 2026-11-17 · **Raised:** 2026-11-11 (split out of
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
  are drawn in), not a round's group-by-group results, so it sits under R1
  rather than R2 ("see a round's results"). The owner directed that it be built
  under R1 on 2026-11-17 (see "Before starting"), so no new job was raised.

## Before starting

- The breakdown page exists and takes no competitor gate (built by
  `competitor-draw-and-standings.md` WI-6): any signed-in person may open it.
- `src/common/Standings.tsx` is shared by Results and Close. Link only the
  Results copy, or make the row link optional so Close keeps its read-only rows
  (Close is the director's finalise screen, `director-shell-run-the-day.md`).
- `kanban/tech-debt.md`: the breakdown reads one `/task-round-result` per
  task-round the pilot is drawn in; from Results that is the same N reads per
  poll. Fine at club scale; a pilot-results read in the engine would make it one.
- The owner asked for this story to be built on 2026-11-17, settling the job
  question above under **R1**: drilling from a standings row into one pilot's
  detail is part of reading the standings. No new job.
- `src/common/Standings.tsx` is shared by Results (`showRounds`) and Close.
  The competitor's own Standings page has its *own* table and already links
  rows; only the shared one needs the new link.

**End-to-end:** none new — Vitest pins each row's link to the pilot breakdown
route, and the breakdown page has its own tests. `npm run e2e` is run because
Results and Close are screens the existing journeys drive.

## Plan

- **WI-1 — Opt-in row links.** Add `linkPilots` to `src/common/Standings.tsx`
  (default off) and wrap each pilot's name in the existing typed `AnchorLink`
  to `/competitions/$competitionId/results/pilot/$competitorId` when set;
  pass it from `ResultsHome`, never from `ClosePage`. The pilot's notes stay
  under the name, and the row's other cells are unchanged —
  `<story>.md WI-1`.
  **Done 2026-11-17:** `linkPilots` defaults off; only `ResultsHome` sets it, so
  Close and any future caller stay link-free. The link wraps only the name, so
  its accessible name is the bare pilot name even on rows with notes.
- **WI-2 — Tests.** In `src/results/results.test.tsx`, assert every standings
  row links to its pilot's breakdown; in `src/organise/close.test.tsx`, assert
  Close's rows stay link-free. Existing cell-text assertions must still pass —
  `<story>.md WI-2`.
  **Done 2026-11-17:** four href assertions in `results.test.tsx` and a
  no-links assertion in `close.test.tsx`; the existing cell-text tests pass
  unchanged.
- **WI-3 — Close out.** Lint, format, build, test, e2e, 375 px / 1280 px checks
  and `ui-review`; reconcile the board — `<story>.md WI-3`.
  **Done 2026-11-17**, recorded below.

## Review

`ui-review` run 2026-11-17 over the diff. One P3: "Why it matters" still asked
the owner to confirm the job while "Before starting" already recorded the
owner's direction to build it under R1 — the stale question was removed. The
rest held: laws, typed routing via `AnchorLink` (a real focusable `<a>`), the
bare pilot name as the link's accessible name on noted rows, unchanged cell
text, link-free Close by default, and the "none new" End-to-end decision.

## Verification

- **Gates (2026-11-17):** `npm run lint`, `npm run format:check`,
  `npm run build` (260.9 kB gzipped first load, budget 285 kB) and `npm test`
  (949/949) green; `npm run e2e` 18/18 on phone and desktop. `api:check` not
  run: no wire shape changed.
- **Browser check (2026-11-17):** against the local engine as Pete at 1280 px
  and 375 px on a four-round ALES competition. Every Results row's pilot name
  linked to its `/results/pilot/<id>` page; clicking one opened a breakdown
  showing rounds. Close's standings table had zero links. No page overflow and
  a clean console at both widths.
- **Inventories:** no standing debt discharged and no new "not now" decision,
  so `tech-debt.md` and `deferred-decisions.md` are unchanged. The existing
  note about the breakdown's N round reads stays open; this story adds no new
  reads beyond the link's navigation.
