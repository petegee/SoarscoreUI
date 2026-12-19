# Story — E2E journey: every seeded class can be drawn, captured and scored (Score)

**Status:** In progress · **Raised:** 2026-12-18 (Playwright coverage review)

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
