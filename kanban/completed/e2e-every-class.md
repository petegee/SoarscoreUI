# Story — E2E journey: every seeded class can be drawn, captured and scored (Score)

**Status:** Complete, built 2026-12-19 · **Raised:** 2026-12-18 (Playwright coverage review)

## What

One parameterised test, run once for each class the e2e engine seeds:

- set up a small drawn competition in that class (the
  `e2e-foundations.md` fixture, which binds the CD-chosen values
  generically from `/class-definition`);
- record one entry through whatever capture form the class presents,
  including several flights for a class that records many per entry;
- see a result for it on Results.

The test reads the class list from the engine. It never names a class, and
it never builds its inputs from a per-class table: it fills each metric the
form asks for from the metric's declared kind and precision.

## Why it matters

Serves C1, S1 and R1 for every class a club runs. Law 4 says nothing in the
client depends on the class, yet the journeys use only F5J, ALES 200 and
RES. The engine seeds 23 class files
(`SoarScore2/tools/Soarscore.SeedData/json/`), including hand-launch classes
with many flights per entry, which no journey exercises. A class whose
definition the UI can't render is found today only when someone runs that
competition.

## Before starting

- **After** `e2e-foundations.md`.
- **Decide** how a test fills a metric from its definition alone, and what
  to do with a class whose form needs a choice the definition doesn't
  settle. If that needs a class-specific branch, stop: it's a law 4 finding
  for the owner, not a test workaround.
- **Decide** the cost: over 20 classes on two projects. Running the phone project
  only may be enough.
- **End-to-end:** new spec `e2e/every-class.spec.ts`.

## Plan

- **WI-1 — fixture, generically.** `e2e/fixtures.ts` `drawnCompetition` gains
  two things so any seeded class can be set up from its definition:
  - `classContentHash`, to pick one class exactly (the engine seeds several
    classes that share a designation, and one class twice at two versions);
  - a task named for every round when the first phase's rounds are
    `ChooseFromCatalogue` (the definition's first task each time, valid for
    any such phase). Without it the draw is refused with
    `drawPhase.taskSelectionRequired`.
- **WI-2 — the test.** `e2e/every-class.spec.ts`: one test per class in
  `/class-definitions`, registered when the file loads, so a class the engine
  seeds later is covered with no edit. No class is named and there is no
  input table. Per class:
  - the field is Tama and Pete, plus people registered through the engine's
    API up to the class's own group minimum (a literal, or the parameter's
    default, read from the definition; F3K asks for five);
  - `drawnCompetition` seeds the draw and binds the CD-chosen values;
  - the test opens the first task-round, reads its task from the competition
    the engine drew, and fills every metric the form shows from the metric's
    declared kind and precision (a flag is Yes; a number is typed to the
    declared precision; a time is minutes plus seconds where the form offers
    "(min)"), for one flight on a single-flight task and two otherwise
    (clicking "Add a flight", within any launch limit);
  - saves, and sees "SoarScore has it." and then the pilot's row on Results.
  Nothing computed is asserted (law 3). If a class ever needs a class-specific
  branch to fill, it is a law 4 finding for the owner, not an entry in the
  `SKIPPED` list, which is for seed data that cannot be drawn and is empty.
- **WI-3 — cost.** 23 tests take about 30 s on four workers. Phone project
  only: this is a scorer's job at 375 px, the form is the same on desktop, and
  a second pass would double the cost for no new coverage (`test.skip` on the
  desktop project, with the reason).
- **WI-4 — gates.** lint, format:check, build, test, `npm run e2e`, review.

**End-to-end:** new spec `e2e/every-class.spec.ts`.

## Verification

- **Built** 2026-12-19. `npm run lint`, `format:check`, `build` and `npm test`
  pass; `npm run e2e` passed twice in full (45 passed, 23 skipped: the new
  spec's desktop copies, by design), and the new spec alone three times in a
  row, 23 of 23 on the phone project, about 30 s.
- **Classes:** all 23 the e2e engine seeds ran; none skipped (`SKIPPED` is
  empty). No class needed a class-specific branch to fill.
- **Found on the way:** the draw needs a named task per round for catalogue
  classes and a group of at least the class minimum (both now read from the
  definition by the spec and fixture); the guards' scan fires mid-fill and
  misreports a flag's highlight contrast (recorded in `tech-debt.md`).
- **Review:** `ui-reviewer` run over the diff: no P0 or P1. Fixed: the skip
  list keys on content hash. Recorded: people registered and not removed.
  Left as is: the fixed wait that lets the guards' scan finish (debt entry).
- No viewport check: a test-only change.
