# Story — E2E journey: results drill-down and team standings (Results)

**Status:** Complete, built 2026-12-19 · **Raised:** 2026-12-18 (Playwright coverage review)

## What

A journey over the results screens no journey visits:

- from Standings, open a task-round's results
  (`results/$phase/$round/$taskRound`) and see the group's normalised
  scores as the engine sent them;
- open a pilot's results (`results/pilot/$competitorId`);
- open `standings`;
- with scoring teams set up, see the team standings, and a team member
  whose contribution eligibility excludes them not counted.

Assert placings and the engine's numbers as sent, never numbers the test
computes (law 3).

## Why it matters

Serves C5, C7, C8, R2 and R3. These screens show engine-computed values,
the first reason the kanban skill gives for an e2e test. Team standings
depend on the engine's team result, which the fake engine can only imitate.

## Before starting

- **After** `e2e-foundations.md`; the fixture may need to set up scoring
  teams.
- **End-to-end:** new spec `e2e/results-drill-down.spec.ts`.

## Plan

- **WI-1** One spec, `e2e/results-drill-down.spec.ts`, on both projects:
  `drawnCompetition` (F5J: Pete, Tama, Mere), three flights recorded through
  the score screens by Pete, then the journey below. No fixture change was
  needed: scoring teams are set up in the spec with `engineAs('Pete')`
  (`/define-scoring-team`, `/assign-scoring-team-membership`,
  `/configure-team-classification`), since the Teams screen is not what this
  story is about.
- **WI-2** Standings shows the engine's placing order; the team standings
  count the eligible member and leave out the best-placed pilot whose
  contribution is switched off.
- **WI-3** From Rounds, the task-round's results show the group's rows, and
  the leader's score is the very text the standings row carried (no arithmetic,
  laws 3 and 4); from Standings, the pilot's results show their place and that
  same score, with their task-round and group.
- **WI-4** Guards (console, 4xx/5xx, axe) pass on all three screens.

## Verification

- `npm run lint`, `format:check`, `build`, `npm test` (1000 tests) green.
- `npm run e2e`: 24 passed on three consecutive runs after the final edit; an
  earlier run had one `sign-in.spec.ts` desktop failure (unrelated, logged in
  `tech-debt.md`). The spec passed with no new axe findings, so `KNOWN_AXE` is unchanged.
- `ui-reviewer`: no P0/P1. P2 (team total never asserted) and the P3 (all
  three task-round scores compared) fixed; the F5J-label note is a comment
  and a `tech-debt.md` entry. No app screen changed, so no viewport check.
- No app bug found; no engine hand-over needed.
