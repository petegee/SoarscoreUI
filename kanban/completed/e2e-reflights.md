# Story — E2E journey: a reflight from order to result (Organise)

**Status:** Complete, built 2026-12-19 · **Raised:** 2026-12-18 (Playwright coverage review)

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

## Plan (as built)

**End-to-end:** new spec `e2e/reflights.spec.ts`. It uses `drawnCompetition`
(`e2e-foundations.md`), `onAnotherPhone` for Tama, and names its competition
from `testInfo.project.name` and `testInfo.repeatEachIndex`, so it passes under
`--repeat-each` (the nightly flake watch).

The fixture's class is one whose rulebook leaves "which attempt counts" to the
organiser and the smallest reflight group to the CD (set to 2). F5J could not
be used: its smallest reflight group is 6. The class is input only (law 4).

- **WI-1.** Seed Tama and Pete (policy `CompetitorsOnly`). Both record an
  original flight (Tama 7:00, Pete 8:00): Tama leads.
- **WI-2.** The organiser opens the task-round detail on Run the day and
  grants a reflight: *Add reflight group…* (both pilots, with a reason),
  *Assign spots…*, then *Open entry for …* for each pilot. Each is its own
  command (law 5). A group of one is refused by the engine
  (`appendReflightGroup.groupTooSmall`), so both pilots are in it.
- **WI-3.** After a reload the reflight group is still on the board, read from
  the engine's `kind` (law 7).
- **WI-4.** Tama, on her own phone, finds "Reflight: Entitled to re-fly" and
  records 8:00; Pete records 7:00 on his own page.
- **WI-5.** The engine holds the results (`score.reflightRequiresRuling`,
  declared with `expectRefusal`) until the organiser rules. With both
  reflights ruled `Replacement`, Pete places 1 and Tama 2; ruling Tama
  `Better of` makes them tie at `=1`. Placings only (law 3).
- **WI-6.** Reconcile `tech-debt.md`, add Verification, complete.

## Verification

- `npm run lint`, `format:check`, `build` and `npm test` (1000 tests) green.
- New spec passes on both projects, and with `--repeat-each=2`.
- `npm run e2e` passes twice over all projects.
- No screen changed, so no viewport check.
- `ui-reviewer`: no P0/P1. The two broad `KNOWN_AXE` entries (reflight
  buttons on the detail route; small dimmed text in the Standings' second
  column) are deliberately broad, as the older entries are, and are recorded
  in `tech-debt.md`. The spec's workaround for "A fresh reflight entry looks
  recorded" is recorded there too, to change with the fix.
- Found: the fresh-reflight-entry defect (`tech-debt.md`), not fixed because
  it changes the shared capture form.
