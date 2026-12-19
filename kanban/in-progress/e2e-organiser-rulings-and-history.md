# Story — E2E journey: the rest of the organiser's day (Organise)

**Status:** In progress · **Raised:** 2026-12-18 (Playwright coverage review)

## What

Cover the director screens and commands no journey drives yet:

- **Completing a task-round** on its own (`CompleteTaskRound`), with capture
  then disabled until it is reopened;
- **competition-level and discretionary penalties**
  (`CompetitionPenalties`, `DiscretionaryPenaltyForm`), with the placing
  the engine computes afterwards;
- **event history** (`organise/history`) listing what the journey did, in
  order and with who did it;
- **per-round parameters and tapes**, where the class leaves them to be
  chosen, and a capture that uses the bound tape;
- **score cards** (`organise/cards`), once `score-cards-print.md` is
  complete.

## Why it matters

Serves D2, D3, D8 and O3. The engine decides what each of these changes,
and event history is the record a dispute is settled from (D8). None of
these screens has had an e2e run against the real engine.

## Before starting

- **After** `e2e-foundations.md`.
- **Read** `tech-debt.md` for open debt on these screens (the flight-scope
  entry penalty, "Zero the task" without a task-round) so the journey
  doesn't pin down a known defect as correct.
- **Decide** whether this is one spec or one per screen.
- **End-to-end:** new spec `e2e/organiser-rulings.spec.ts`, or extends
  `e2e/organiser-day.spec.ts` if a step fits there.
