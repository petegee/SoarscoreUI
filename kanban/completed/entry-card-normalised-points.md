# Story — Show the landing (normalised) points on the entry card

**Status:** Complete 2026-11-12 (built, verified) · **Raised:** 2026-11-12 (owner)

## What

In the entry card (`src/score/EntryOutcome.tsx`), show a value's
post-normalisation points — the ALES landing points — beside the recorded value,
as the pre-normalisation points already are. A landing at 1 m therefore shows
"50" in the Points column, matching the bonus in the final score.

## Why it matters

Serves C1/C7 and D6. The card shows each recorded value with its points; the
landing currently shows a blank Points cell even though the class scores it (the
50 lands only in the final normalised score).

## Before starting

- **Unblocked** 2026-11-12: `ss_normalised-score-breakdown.md` landed in
  SoarScore2 (commit `74fa333`). `GET /task-round-result` now carries each
  flight's `normalisedTerms` (the completed story's "What shipped" records the
  shape). `src/api/schema.d.ts` was regenerated the same day.
- The UI must not compute the landing points itself (law 3; law 4 forbids
  reconstructing the class's lookup). Every figure stays the engine's.
- Join the normalised terms to the recorded values the same way `EntryOutcome`
  joins the pre-normalisation terms, and label them so a reader knows the points
  come after normalising.

## Plan

- **WI-1 — read the new field and extend the card's row join.** In
  `rowsFor` (`src/score/EntryOutcome.tsx`) a recorded value's points become the
  engine's pre-normalisation award(s) then its post-normalisation award(s),
  joined by `metricRef` exactly as the pre-normalisation terms already are; a
  normalised term with no recorded value becomes an extra row, like a
  pre-normalisation one. The Points cell labels a post-normalisation figure
  "after normalising", so a 1 m landing reads "50 after normalising" beside the
  recorded distance. `src/test/fakeEngine.ts` gains a task option
  (`normalised`) that emits `scoreNormalised` in the class definition and each
  flight's `normalisedTerms`, so tests can drive it without the real engine.
- **WI-2 — tests.** Vitest (`enter.test.tsx`, `score.test.tsx`): the landing
  row shows the normalised points with the label; a class that adds nothing
  after normalising shows nothing extra; a gated-out normalised term shows the
  engine's own award. e2e: the new spec below.

**End-to-end:** new spec `e2e/entry-card-normalised-points.spec.ts`, because the
change is a new wire shape the fake can only imitate (kanban skill). It uses the
seeded ALES 200 class, whose landing is scored after normalising;
`competition-day.spec.ts`'s F5J class adds its landing to the raw score, so it
cannot exercise this.

## Verification

- **Gates (2026-11-12):** `npm run lint`, `npm run format:check` and
  `npm run build` clean; `npm test` 923/923; `npm run e2e` 16/16 on both the
  phone (375 px) and desktop projects, including the new
  `e2e/entry-card-normalised-points.spec.ts` — an ALES 200 landing at 1 m shows
  "50 after normalising" beside the recorded distance, with the engine's
  1050/512 scores.
- **Viewport check:** the entry card was driven at 375 px (the phone project)
  and at the desktop width by the e2e; no sideways scroll, every action
  reachable.
- **UI review (ui-reviewer, 2026-11-12):** two findings, both resolved — a
  zero-award case added (`enter.test.tsx`: a normalised award of 0 shows as the
  engine's own "0 after normalising", never a blank cell); and the combined
  pre/post cell for a metric scored both ways recorded in `tech-debt.md` (the
  fake cannot produce it and no seeded class needs it).
- **`npm run api:check` cannot pass until the engine deploys.** The committed
  `src/api/schema.d.ts` was regenerated from an engine built from SoarScore2
  master HEAD (adding `normalisedTerms` to `FlightScoreView`); the deployed
  engine lags master (it also lacks the already-committed `/competition-progress`
  read), so `api:check` reports a diff until the owner deploys.
- **The engine change** landed in SoarScore2 as
  `kanban/completed/normalised-term-score-breakdown.md` (commit `74fa333`); its
  shape is recorded in `ss_normalised-score-breakdown.md`'s "What shipped".
