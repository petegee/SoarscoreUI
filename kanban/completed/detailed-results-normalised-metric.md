# Story — Show a metric's points from after normalising in the detailed results

**Status:** Complete 2026-11-13 (built, verified) · **Raised:** 2026-11-13 (owner)

## What

In the finalised detailed results (`src/results/DetailedResults.tsx`), a class
that scores a metric after normalising within the group (ALES 200's landing)
shows only the recorded value — "1" — and the points it earned (50) are folded
into the round's Norm score. Give each such metric its own points column,
immediately after the metric's value column, headed
"{metric} Score" — "Landing Score" for ALES 200 — as the entry card's Results
table shows them.

## Why it matters

Serves C7 and the results viewer: a pilot reading the detailed table can see
why their landing counted for 50 and their neighbour's for 45, beside the
distance they landed at. Today the number is only visible on the entry card.

## Before starting

- Law 3: the points are the engine's own `normalisedTerms` figures; nothing is
  added, scaled or compared.
- Law 4: which metrics get the column comes from the class's
  `scoreNormalised` terms (and the results' own `normalisedTerms`), never from
  a class or metric name.
- The existing detailed test's column list stays as it is for a class that
  scores before normalising (F5J).

## Plan

- **WI-1 — pick the metrics.** `resultMetrics.ts` gains
  `normalisedMetricRefs(task, scored)` (the refs the class's post-normalisation
  terms read, then any the results name, in the task's metric order) and
  `normalisedPointsForMetric(task, result, ref)` (the engine's points across
  the flights, in flight order).
- **WI-2 — the columns.** `DetailedResults.tsx` renders an extra header and
  cell after each metric the class scores after normalising, showing those
  points (a dimmed dash where the engine awarded none, `F<n>` prefixed where
  the task flies more than once).
- **WI-3 — tests.** Vitest (`results.test.tsx`): an ALES-style class shows the
  "Landing Score" column with 45 for a 2 m landing, and the F5J table's
  columns are unchanged.

**End-to-end:** none, because no e2e journey opens the detailed view; the
`normalisedTerms` wire shape it reads is already exercised against the real
engine by `e2e/entry-card-normalised-points.spec.ts`.

## Verification

- **Gates (2026-11-13):** `npm run lint`, `npm run format:check`,
  `npm run build` and `npm test` (926/926) clean.
- **End-to-end:** `npm run e2e` 16/16 on the phone and desktop projects; no
  journey opens the detailed view, so none was added.
- **Real engine (2026-11-13):** the ALES 200 "New UI" competition's detailed
  page shows the new column in every round with the engine's awards (10, 50,
  45), matching the entry card.
- **Viewport check (2026-11-13):** 375 px and 1280 px. The table still scrolls
  inside its own container at 375 px (as it did), and no page scroll appears.
- **UI review:** not run; a column on an existing table, with tests.
- **`npm run api:check`:** not run; no engine contract change.