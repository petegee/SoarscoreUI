# Story — Running totals per round in the detailed results (Results)

**Status:** Blocked (awaits `ss_per-round-totals.md` in a deployment) ·
**Raised:** 2026-11-12 (owner: the detailed view showed round #1's — the final —
totals on every round)

## What

The detailed results' **Total** column shows each pilot's cumulative total
through the table's round (round 1's table = round 1's score; the last round's is
the final total), read from `/competition-progress`, instead of the same final
total repeated on every table.

## Why it matters

Serves the Results viewer reading a finalised competition round by round
(`docs/jobs-to-be-done.md`). Every table previously showed 3070.95 / 2799.79 / …
— the user couldn't see how the lead built up. Summing the rounds in the client
is barred (law 3) and would mishandle drops and aggregate penalties.

## Before starting

- Blocked on the engine read (`ss_per-round-totals.md`): law 3 forbids the
  client adding round scores, and a correct running total needs the engine's
  drop and penalty handling.
- The code below is written and locally verified, but `npm run api:check`
  regenerates the schema from the deployed engine, so it cannot go green until
  the read is deployed. Do not complete this story before then.
- **Re-checked 2026-11-13:** the deployed engine
  (`https://soarscore2-quiet-shadow-5419.fly.dev/openapi/v1.json`) still has
  neither `/competition-progress` nor `normalisedTerms` on `FlightScoreView`,
  though a local engine built from SoarScore2 `master` HEAD has both, so
  `npm run api:check` still fails and this story stays blocked. SoarScore2
  `master` was pushed the same day (`78579f9f..74fa3337`), so one engine deploy
  clears both the drift and this story's gate.
  (Corrected 2026-11-13: an earlier note here said the deploy already carried
  `normalisedTerms`; the deployed schema still lists only `sequence` and `terms`
  on `FlightScoreView`, so it does not yet.)

## As built (pending the engine deploy)

- `src/common/queries.ts`: `queryKeys.competitionProgress`,
  `reads.competitionProgress`, and the key added to `resultKeys` so a ruling
  re-reads it.
- `src/results/queries.ts`: `useCompetitionProgress` (read once, never polled).
- `src/results/DetailedResults.tsx`: the Total column reads the pilot's
  cumulative for the column's `phase.round`, `—` when the engine gives none.
- `src/test/fakeEngine.ts` + `src/results/results.test.tsx`: a `progress`
  fixture; the detailed-view rows now assert the running total (Kiri's round 1
  is 979.19, ending on the final 1979.19).

**Verification:** `npm run lint`, `npm run format:check`, `npm run build`
(bundle check) and `npm test` (919 tests) green; screen checked in the browser
against a local engine carrying the read — round totals 991.51 / 2020.95 /
3070.95 (Pete), 1050 / 1855.14 / 2799.79 (Peewee), 949.16 / 1999.16 / 2542.47
(Rowdy), 865.13 / 1308.26 / 2047.24 (FieldRig). Not run: `npm run e2e` (the e2e
engine predates the read).

**End-to-end:** none new — Vitest covers the rendering; the numbers are the
engine's.
