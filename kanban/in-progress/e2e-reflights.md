# Story — E2E journey: a reflight from order to result (Organise)

**Status:** In progress · **Raised:** 2026-12-18 (Playwright coverage review)

## What

A journey against the real engine:

- the organiser grants a reflight from the task-round detail;
- the reflight group shows on the day board, and still shows after a reload
  (it is read from the group's `kind`, not kept in the client);
- the competitor sees the reflight entry on their own phone and records it;
- results show the engine's choice of which entry counts.

## Why it matters

Serves D3, D1 and C1. `reflights.md` decided on no e2e test, because its
screens are forms over engine commands and the scoring is SoarScore2's to
test. Two things have changed what's at stake since: the reflight group's
`kind` is a wire shape the UI now depends on (`ss_reflight-group-marker.md`),
and the reflight entry has to appear for another person on another phone.
Both are reasons the kanban skill gives for an e2e test.

## Before starting

- **After** `e2e-foundations.md`.
- **Ask the owner** whether this reverses `reflights.md`'s end-to-end
  decision, or whether that decision stands and this story should be
  dropped.
- **End-to-end:** new spec `e2e/reflights.spec.ts`.

## Decision (owner, 2026-12-19)

This story **reverses** the "End-to-end: none" decision in
`reflights.md` (history, not edited). Two things changed what is at stake:

- the reflight group's `kind` is a wire shape the UI now depends on
  (`ss_reflight-group-marker.md`), and a mock cannot prove the engine sends
  it, or that a reload finds the group again;
- the reflight entry has to appear for another person on another phone.

The ruling and scoring maths stay SoarScore2's to test. The journey asserts
only which entry the engine chose, as a placing.

## Plan

**End-to-end:** new spec `e2e/reflights.spec.ts`. It uses `drawnCompetition`
(`e2e-foundations.md`), `onAnotherPhone` for Tama, and names its competition
from `testInfo.project.name` and `testInfo.repeatEachIndex`, so it passes under
`--repeat-each` (the nightly flake watch).

- **WI-1.** Seed an F5J competition with Tama and Pete (policy
  `CompetitorsOnly`), through the fixture. Both record an original flight
  (Tama 9:00, Pete 8:00): Tama leads.
- **WI-2.** The organiser opens the task-round detail on Run the day, and
  grants Tama a reflight: *Add reflight group…* (her, with a reason), *Assign
  spots…*, *Open entry for Tama…* (Entitled). Each is its own command (law 5).
- **WI-3.** After a reload the reflight group is still on the board with its
  member, because the UI reads the group's `kind` from the engine (law 7).
- **WI-4.** Tama, on her own phone, finds "Reflight: Entitled to re-fly" on
  her pilot page and records 4:00 on it.
- **WI-5.** Standings show the engine's choice: the class says an entitled
  pilot's reflight replaces the first score even when worse, so Pete now leads.
  Asserted as placings, never as a computed value (law 3), and with no class
  code in the test's logic (law 4): the class is only the fixture's input.
- **WI-6.** Reconcile `tech-debt.md` and `deferred-decisions.md`, add
  a Verification section, and complete.
