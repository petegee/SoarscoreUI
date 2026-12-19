# Story — Find e2e flakes on a schedule (Tooling)

**Status:** Complete, built 2026-12-20 · **Raised:** 2026-12-18 (Playwright coverage review)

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

## Plan

**End-to-end:** none, because this changes how the suite is run, not what it covers.

- **WI-1 (done): a separate `e2e-flake-watch` job**, started only by the daily
  run and `workflow_dispatch`. Reasons: `deploy` needs only `build-and-test` and
  `e2e`, so a push, PR or deploy never waits on repeats, and the normal gate
  keeps its 20-minute timeout, `--repeat-each` off and its strictness. The
  cost is a second engine build and Chromium install on those runs; jobs share
  no runner. The engine-token handling is copied unchanged: the secret is read
  only by the "Engine token configured?" expression and the engine checkout
  `with: token`, never an `env:` of any other step.
- **WI-2 (done): repeat count.** `npx playwright test --repeat-each="$REPEAT_EACH"`,
  5 by default. `workflow_dispatch` takes a `repeat_each` input; it reaches the
  shell only through an env var and the step rejects anything but 1 to 8 (what the timeout holds).
  `retries: 0` is untouched in `playwright.config.ts`.
- **WI-3 (done): timeout.** Measured locally 2026-12-20: `--repeat-each=5`
  over today's suite (13 specs; 100 test runs a repeat, 23 of them the
  deliberately skipped desktop copies of the every-class spec) took 11.5 min on
  4 workers, 24 cores. CI has 2 slower workers, so expect 25 to 35 min of
  tests plus about 8 of setup. Job timeout 60 minutes: holds the default 5 and
  a dispatch of up to about 8. **CI timing is unmeasured**; the first dispatch
  run is the measure, and the timeout should be revisited with it. No
  sharding.
- **WI-4 (done): keep what a failure leaves.** The report, `test-results/`
  (traces, retained on failure; each repeat in its own `-repeatN` folder) and
  the engine log upload as `e2e-flake-watch-report`, 30 days.
- **WI-5 (done): README "End-to-end tests"** says how to run the same repeat
  locally.
- **What a found flake becomes:** a `kanban/tech-debt.md` entry that cites the
  trace (the artifact expires after 30 days, so quote the failing step and
  error in the entry), or a fix.

## Finding while proving it (WI-3), and the fix (WI-6, done)

`--repeat-each=2` failed the second repeat of `competition-day.spec.ts` and
`pilot-groups.spec.ts`: each made a competition or pilot group under a fixed
name, which a repeat against the same database collides with. Not a flake.
**WI-6:** both now derive their names from `testInfo.project.name` and
`testInfo.repeatEachIndex` (as `reflights.spec.ts` already did). No other spec
failed a repeat.

## Verification

- `npx playwright test --repeat-each=5` locally: 385 passed, 115 skipped,
  0 failed, 11.5 min wall (4 workers). The skips are the desktop copies of the
  every-class spec. An earlier `--repeat-each=2` showed only the two specs
  above failing.
- `npm run lint`, `format:check`, `build`, `test` and a normal `npm run e2e`
  pass; the workflow is prettier-clean and parses as YAML.
- **Not proven:** the workflow itself. Only a real dispatched or scheduled CI
  run proves it (the secret, the engine checkout, the timing, the artifact
  upload), and none has happened. The first dispatch is the first real proof;
  `sign-in.spec.ts` on desktop is a known flake (`tech-debt.md`) that a repeat
  run may well hit.
