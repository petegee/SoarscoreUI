# Story — ss: a per-round running-total read

**Status:** Complete, shipped and deployed 2026-11-13 · **Raised:** 2026-11-12
(the detailed results printed the same final total on every round table)

## What

A read returning each competitor's cumulative total through every drawn round,
so Results can show a running total per round (round 1's figure is round 1's
score; the last round's is the final total).

## Hand-over to SoarScore2

### What

Expose each competitor's cumulative total through every drawn round — the total
as if the competition ended after that round: the phase aggregate over rounds
1..N with the drop policy applied to that prefix, less the competitor's recorded
aggregate-penalty deduction, floored at zero.

### Verified facts

- `/competition-result` returns final scores only:
  `CompetitionScoreView { scores: [{ competitorRef, score, disqualified, placing }] }`
  (`SoarScore2/src/Soarscore.Application/Queries/Scoring/ScoreCompetition.cs`).
- `/task-round-result` returns one round's groups (`ScoreTaskRound.cs`);
  `rawScore` is that round's score alone.
- The engine already aggregates per phase (`PhaseAggregator.Aggregate`,
  `SoarScore2/src/Soarscore.Domain/Scoring/ScoringResultTypes.cs` `PhaseScores`),
  so a prefix figure is the engine's to compute — the UI must never sum scores
  (law 3) and would mishandle drops and penalties.
- Observed at the local engine, `mock` mode, competition `01a1cc68-…`,
  2026-11-12.

### Why it matters to the UI

The detailed results (`src/results/DetailedResults.tsx`) shows one table per
round; its Total column read `/competition-result`, so every round showed the
final total and the running total was invisible.

### Proposed shape (SoarScore2 to settle) — settled as built

`GET /competition-progress?CompetitionRef=…` returning
`{ competitors: [{ competitorRef, rounds: [{ phaseOrdinal, roundOrdinal, score }] }] }`,
`AuthenticatedPolicy`; a **dedicated** query so the leaderboard view
(`CompetitionScoreView`) stays final-only. No person-name resolution.

### Design questions

- Cumulative at round N = the phase aggregate over rounds 1..N with the drop
  policy applied to that prefix, less the recorded aggregate-penalty deduction,
  floored — so the last drawn round equals the final total. (SoarScore2 chose
  this.)
- `phaseOrdinal` is the 0-based positional index (the `PhaseDrawn` convention).

### Acceptance

- One authenticated read returns each competitor's cumulative total through
  every drawn round; the last round equals `/competition-result`'s score.

## What shipped

Landed in SoarScore2 as
`SoarScore2/kanban/completed/competition-progress-read.md` (working tree,
2026-11-12): `RoundTotal` + `CompetitionResult.RoundTotals`, the
`GetCompetitionProgress` query, route `/competition-progress`. Verified live
against the ALES 200 competition (cumulative 991.51 / 2020.95 / 3070.95 for
Pete, and the other pilots likewise, each ending on the final total).

**Deployed 2026-11-13.** SoarScore2's `78579f9f..74fa3337` reached the Fly
engine, which now serves `/competition-progress`; the UI's `npm run api:check`
regenerates `src/api/schema.d.ts` from the deployed engine and matches, so the
drift that held this story is gone. That unblocked
`detailed-results-running-totals.md` (the UI), which closed the same day.
