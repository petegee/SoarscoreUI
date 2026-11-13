# Story — Running totals per round in the detailed results (Results)

**Status:** Complete, built 2026-11-13 (code 2026-11-12; the engine read
deployed 2026-11-13) · **Raised:** 2026-11-12 (owner: the detailed view showed
round #1's — the final — totals on every round)

## What

The detailed results' **Total** column shows each pilot's cumulative total
through the table's round (round 1's table = round 1's score; the last round's is
the final total), read from `/competition-progress`, instead of the same final
total repeated on every table.

## Why it matters

Serves the Results viewer reading a competition round by round
(`docs/jobs-to-be-done.md`). Every table previously showed 3070.95 / 2799.79 / …
— the user couldn't see how the lead built up. Summing the rounds in the client
is barred (law 3) and would mishandle drops and aggregate penalties.

## What shipped

The code was written and locally verified on 2026-11-12, and held in `blocked/`
because `npm run api:check` regenerates the schema from the **deployed** engine
and the read was not yet deployed. SoarScore2's `78579f9f..74fa3337` was deployed
on 2026-11-13: the deployed engine now serves `/competition-progress` (and
`normalisedTerms` on `FlightView`), so `npm run api:check` matches and the story
closed.

- `src/common/queries.ts`: `queryKeys.competitionProgress`,
  `reads.competitionProgress`, and the key in `resultKeys` so a ruling re-reads
  it.
- `src/results/queries.ts`: `useCompetitionProgress` (with an optional poll; the
  detailed view reads it once when finalised and polls it while provisional —
  `detailed-view-in-progress.md`).
- `src/results/DetailedResults.tsx`: the Total column reads the pilot's
  cumulative for the column's `phase.round`, `—` when the engine gives none.
- `src/test/fakeEngine.ts` + `src/results/results.test.tsx`: a `progress`
  fixture; the detailed-view rows assert the running total (Kiri's round 1 is
  979.19, ending on the final 1979.19).

**Verification:** `npm run api:check` passes against the deployed engine
(2026-11-13); `npm run lint`, `npm run format:check`, `npm run build` and
`npm test` green. Screen checked in the browser 2026-11-12 against a local engine
carrying the read — round totals 991.51 / 2020.95 / 3070.95 (Pete), 1050 /
1855.14 / 2799.79 (Peewee), 949.16 / 1999.16 / 2542.47 (Rowdy), 865.13 /
1308.26 / 2047.24 (FieldRig) — and the live provisional detailed view again on
2026-11-13.

**End-to-end:** none new — Vitest covers the rendering and the numbers are the
engine's; no e2e journey opens the detailed view.
