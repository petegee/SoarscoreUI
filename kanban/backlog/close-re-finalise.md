# Story — Re-finalise after a tie-break outcome (Close)

**Status:** Backlog · **Raised:** 2026-11-11 (split from
`director-shell-run-the-day.md`)

## What

Let the Contest Director declare the final results again after a new tie-break
outcome, so D7's "reopen and re-finalise if I must" is met. The engine takes a
second competition-scope finalisation only when a tie-break outcome has been
recorded since the last one, so the UI can offer it exactly then.

## Why it matters

Serves **D7** (Contest Director). Today Results hides Finalise once the
competition is finalised, and `director-shell-run-the-day.md` moves that control
unchanged to Close. After a late tie-break outcome the engine would accept a new
declaration, but the UI offers no way to make it.

## Before starting

- **Depends on** `director-shell-run-the-day.md` (the Close section).
- **Law 3.** Offer the control; the engine decides. No client arithmetic:
  comparing the latest finalisation's `at` with the newest tie-break outcome's
  `at` is not score arithmetic.
- **Engine facts.** `Finalise` refuses a second declaration
  (`finalise.alreadyFinalised`) unless `TieBreakOutcomes` holds an outcome newer
  than the last competition-scope finalisation
  (`SoarScore2/src/Soarscore.Domain/Competitions/Competition.cs:2743-2757`,
  read 2026-11-11).
- **End-to-end:** none, because Vitest covers the control and the engine's own
  tests cover the re-declaration.
