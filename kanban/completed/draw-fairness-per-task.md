# Story — Fairness matrix per task (multi-task draws)

**Status:** Completed 2026-10-10 — review shows one fairness matrix per task. · **Raised:** 2026-10-09 (owner: "Can we see three fairness matrices as well — one for each task")

## What

On a multi-task (F3B) draw's review, show one fairness matrix per task
(Duration, Distance, Speed) alongside the aggregate — each counting only
the co-locations in that task's task-rounds. Single-task phases keep the
one matrix they have today.

## Why it matters

Each task-round has its own independent grouping (Speed whole-field,
Distance in 2s–3s), so the aggregate matrix mixes three different draws.
A CD checking fairness wants to see each task's draw on its own: who keeps
meeting in Distance matters separately from Speed, where everyone meets
everyone once by construction.

## Before starting

- `/draw-matrix` already returns per-task-round `groups[]`
  (`phaseOrdinal`, `roundOrdinal`, `taskRoundOrdinal`, `groupOrdinal`,
  `groupRef`, `competitorRefs`); the aggregate `entries` count one
  co-location per task-round. Partitioning client-side over those groups
  is exact — the per-task entries sum back to the aggregate.
- No engine change. Law 4 holds: everything keyed by task-round ordinal,
  never by class.

## Plan

- WI-1 `src/organise/draw.ts`: `matrixTaskRounds(matrix)` (distinct
  task-round ordinals) + `matrixForTaskRound(matrix, ordinal)` (that
  ordinal's groups, pairwise counts, min/max/mean/MAD/distribution
  recomputed exactly as the aggregate over the same pilot universe).
- WI-2 `src/organise/DrawReview.tsx` (+ `DrawMatrix.tsx` table label):
  multi-task phases render the aggregate plus one matrix per task, named
  via the phase's `taskRef`s (law 4). Single-task output unchanged.
- WI-3 `src/test/fakeEngine.ts`: populate `groups` in `GET /draw-matrix`
  (the real engine returns them; the fake's `[]` is a fidelity gap), +
  `draw.test.tsx` per-task matrix test.

## Acceptance

- [x] Multi-task review shows the aggregate plus one matrix per task, each
  with its own sentence and grid; single-task review unchanged.
- [x] `npm run lint`, `npm run build`, `npm test` green (2026-10-10: 232 tests).
- [x] Verified against the running engine (`00e4cff` build): the 12-pilot F3B
  `/draw-matrix` returns 7 groups across task-rounds 1–3 (2+4+1) with 66
  entries — the per-task partition sums back to the aggregate.

## Completion record

- WI-1 `src/organise/draw.ts`: `matrixTaskRounds` + `matrixForTaskRound`
  (that ordinal's groups, pairwise counts, min/max/mean/MAD/distribution
  recomputed exactly as the aggregate over the same pilot universe).
- WI-2 `DrawReview.tsx`/`DrawMatrix.tsx`: multi-task fairness renders the
  aggregate plus one matrix per task, named via the phase's `taskRef`s
  (law 4); grids get per-task accessible names. Single-task output unchanged.
- WI-3 `fakeEngine.ts` populates `groups` in `GET /draw-matrix` (fidelity
  fix — the real engine returns them); `draw.test.tsx` asserts the three
  per-task grids and sentences on a multi-task draw.
