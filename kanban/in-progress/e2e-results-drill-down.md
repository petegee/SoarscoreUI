# Story — E2E journey: results drill-down and team standings (Results)

**Status:** In progress · **Raised:** 2026-12-18 (Playwright coverage review)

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
