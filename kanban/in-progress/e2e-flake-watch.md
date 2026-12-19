# Story — Find e2e flakes on a schedule (Tooling)

**Status:** In progress · **Raised:** 2026-12-18 (Playwright coverage review)

## What

- In the scheduled CI run, run the e2e suite with `--repeat-each` (5 to
  start with), keeping the trace and the engine log of any failure.
- Keep `retries: 0` on every run, so a flake fails rather than being hidden.
- Each flake it finds becomes a `tech-debt.md` entry with its trace, or is
  fixed.

## Why it matters

The suite is the deploy gate (`deferred-decisions.md`, "No bypass of the e2e
gate on deploys"). It protects every job a journey drives, and only if a red
run can be trusted. Flakes so far have been found at random, during a
story's final checks, and one trace was lost before anyone read it
(`tech-debt.md`, "`e2e/competition-day.spec.ts` failed once on the phone
project"). As more journeys are added, that gets worse.

## Before starting

- **Read** `.github/workflows/build-and-test.yml` for the scheduled run and
  its 20-minute job timeout.
- **Decide** whether the repeat run is a separate scheduled job, so it
  doesn't hold up the deploy.
- **Best after** `e2e-foundations.md` makes the suite parallel; five repeats
  of today's serial suite may not fit the timeout.
- **End-to-end:** none, because this changes how the suite is run, not what
  it covers.
