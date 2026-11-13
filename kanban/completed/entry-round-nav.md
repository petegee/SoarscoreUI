# Story — Step between rounds on the competitor's entry page (score)

**Status:** Complete 2026-11-13 (built, verified) · **Raised:** 2026-11-13 (owner)

## What

On the competitor's own-entry page (`src/score/OwnEntryPage.tsx`), show
**Previous round** and **Next round** buttons under the entry header, so a
pilot can step through the task-rounds they are drawn in without going back to
"Your entries" each time.

## Why it matters

Serves C2 and C4. A pilot catching up on several rounds otherwise returns to
the entries list between each one; the score route already steps between their
own groups (`OwnGroupNav`), and the own-entry route should too.

## Before starting

- `nextOwnTaskRound` and `prevOwnTaskRound` (`src/common/taskRounds.ts`) already
  step in draw order, never by recording state or the clock (law 6).
- The buttons link to the `/enter` route (the score route's nav links to
  `/score`); everything else matches it.
- The nav shows only when there is a neighbour, with the missing side's button
  disabled, as on the score route.

## Plan

- **WI-1 — the nav.** `OwnEntryPage` computes `prevOwnTaskRound` and
  `nextOwnTaskRound` and renders `OwnRoundNav` under the entry header: a
  `nav` named "Your rounds" with **← Previous round** and **Next round →**,
  each a link to the `/enter` route for the neighbouring task-round, or a
  disabled button at the ends.
- **WI-2 — tests.** Vitest (`enter.test.tsx`): round 1 shows a disabled
  Previous and a Next link to round 2; round 2 links back to round 1 and has a
  disabled Next.

**End-to-end:** none, because no e2e journey opens a competitor's own-entry
page; `npm run e2e` still runs as the change touches the Score/Enter area.

## Verification

- **Gates (2026-11-13):** `npm run lint`, `npm run format:check`,
  `npm run build` and `npm test` (925/925) clean.
- **End-to-end:** `npm run e2e` 16/16 on the phone and desktop projects; no
  journey opens the own-entry page, so none was added.
- **Viewport check (2026-11-13):** the competitor's Enter page at 375 px and
  1280 px against the local engine (ALES 200, "New UI"). Both buttons sit on
  one row under the header without wrapping or sideways scroll; the disabled
  side reads as unavailable, and the links carry the neighbouring task-round's
  URL.
- **UI review:** not run; two links added to an existing screen, with tests.
- **`npm run api:check`:** not run; no engine contract change.