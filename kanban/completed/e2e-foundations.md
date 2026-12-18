# Story — E2E foundations: seeding fixture, parallel runs and suite-wide guards (Tooling)

**Status:** Complete, built 2026-12-18 · **Raised:** 2026-12-18 (Playwright coverage review)

## What

Make an e2e test cheap to write and have every journey check more than its
own assertions.

- **A seeding fixture.** `e2e/fixtures.ts` extends `test` with something
  like `drawnCompetition({ classCode, pilots, policy })`. It sends the setup
  commands straight to the engine with the persona's token: create, enter
  the field, set the capture policy, bind the class's CD-chosen values, draw
  and accept. It returns the competition's path. Today every spec repeats
  that sequence through the UI (about 40 lines each, five times).
  `e2e/competition-day.spec.ts` keeps setting up through the UI, so the
  Prepare and Draw screens stay covered.
- **Shared helpers:** `openNav(page, testInfo)` for the phone burger, and
  one helper for "save, wait for `Saved.`, then read back". That wait was
  the fix for the phone flake in `tech-debt.md`.
- **Parallel runs.** Each test already makes its own competition. Find what
  stops `fullyParallel` with more than one worker (the landing's "entered in
  more than one today" branch in `competition-day.spec.ts` is the first
  suspect), fix it, then raise `workers`.
- **Guards in the fixture, for every test:**
  - fail on `pageerror`, `console.error`, and any engine 5xx;
  - fail on an engine 4xx the test didn't declare it expects (a small
    `expectRefusal(code)` helper);
  - run `axe-core` (already a dev dependency) on each page a journey reaches,
    and fail on serious and critical violations.
- **A coverage report.** Record every engine path the run calls and every
  route it visits. After the run, list the commands and queries `src/` uses
  that the run never called, and the routes in `src/router.tsx` it never
  visited. Report only to begin with. Deciding whether to fail on a gap
  waits until the journeys in the other `e2e-` stories are in.

## Why it matters

Each journey is the only check that a screen works against the real engine,
not `src/test/fakeEngine.ts`'s imitation of it. Most of the jobs have no
journey yet (C2, C3, C5, C7, C8, S3, D2, D8, R2, R3) because adding one
means copying the whole setup sequence first. The guards and the report
apply to every job a journey already drives (O1, O2, O4, O6, O7, C1, C4,
C6, D1, D3, D5, D7, R1), with no new test.

## Plan

**End-to-end:** this story is e2e tooling. It extends every existing spec
(`e2e/*.spec.ts`) with the guards and moves four of them onto the seeding
fixture; `e2e/competition-day.spec.ts` keeps its UI setup. Done when all 18
tests (five spec files, on the phone and desktop projects) pass with
the guards on, and the suite runs at least as fast as before.

**Owner decisions (2026-12-18):** go ahead. Seeding through the API in test
code only is approved: the app stays a pure client (law 2) and every screen
under test still sends one intent per action (law 5).

**Timings** (this machine, 18 tests: five spec files on phone and desktop):

| | wall |
|---|---|
| Before: one worker, no guards | 2m00s |
| Fixture and guards, one worker | 1m42s to 2m08s |
| Fixture and guards, `fullyParallel`, four workers | 35s (five runs in a row, 18 of 18 each) |

The 35 s is for four workers only. CI runs two workers, which is unmeasured.

**Decisions recorded**

- **axe runs at both widths.** Both projects run every guard. The phone and
  desktop layouts differ (burger, bottom bar, table scroll), so a violation
  can exist at one width only, and a scan costs well under a second. A scan
  runs when the route has stopped changing for 700 ms and once more on each
  page's final state, and a violation is reported once per route and rule.
- **Known violations are skipped by route pattern, rule and node target**
  (`KNOWN_AXE` in `e2e/guards.ts`; generated Mantine ids match as a pattern,
  and the task-round route matches any `day/:n/:n/:n`), each tracked in `tech-debt.md` ("e2e guards: known axe
  violations"). A scan sees a page at the moment it settles, so a known
  defect is skipped, never required.
- **Seeding is not coverage.** The fixture's calls come from Node, not the
  browser, so the coverage report counts only what the app itself sent.
  `/bind-parameter` now shows as never called: the ALES and RES journeys no
  longer bind class values through the screen. `ParametersPanel` stays
  covered by Vitest; a journey that binds through it belongs in an `e2e-`
  story.
- **What blocked parallel runs.** Only the landing branch in
  `competition-day.spec.ts`: with several competitions today it assumed one.
  It now takes whichever of "Your entries" or the list appears, and finds its
  own card in the list. Tests already made their own competition and groups.
  Four workers is where the longest journey (about 20 s) sets the wall time.
- **`ERR_NETWORK_CHANGED`.** Once in about ten parallel runs, Chromium
  aborted module requests on the first load because the host's network
  changed under it, leaving the app unrendered. `signInWith` listens for
  `requestfailed` and loads again once, with a `console.warn`, only when a
  request on that load failed with `ERR_NETWORK_CHANGED` (the `goto` itself or
  the sign-in field not appearing in 15 s); any other failure fails.
- **Guard review fixes (ui-reviewer P2s, 2026-12-18).** `scan` rethrows
  nothing silently: only a closed or navigated-away page is skipped, a missing
  `axe` or any other error becomes a guard problem, and a page's scans are
  queued because axe refuses a concurrent run. Response classification is
  tracked in `state.pending` and awaited before judging, so a late 4xx is
  neither missed nor a declared refusal reported as never happened.

- **WI-1 Seeding fixture** (`e2e/fixtures.ts`, `e2e/engine-api.ts`).
  `drawnCompetition({ classCode, pilots, policy, parameters, rounds })` sends
  `create-competition`, `register-competitor`, `configure-capture-policy`,
  `bind-parameter`, `draw-phase` and `accept-draw` with the persona token and
  returns the competition's path. The class is found in `/class-definitions`
  by its designation, and the values the CD must choose are read generically
  from `/class-definition` (`parameters`, `boundAt` and `defaultValue`): no
  class code is branched on (law 4).
- **WI-2 Helpers** (`e2e/helpers.ts`). `openNav(page, testInfo)` and
  `saveAndWait(page)`.
- **WI-3 Move specs onto the fixture.** `entry-card-normalised-points`,
  `organiser-day` (both journeys) and `pilot-groups` (its competition, made
  with `draw: false`). `competition-day` keeps its UI setup. The setup pages
  `organiser-day` used to pass through are still visited, for its
  no-sideways-scroll checks.
- **WI-4 Parallel runs** (`playwright.config.ts`, `e2e/competition-day.spec.ts`).
  `fullyParallel` with four workers locally and two on CI. The one blocker
  was the landing branch in `competition-day.spec.ts` (see "What blocked
  parallel runs"), now fixed. Four workers was stable over five runs in a row.
- **WI-5 Guards** (`e2e/guards.ts`, applied by an automatic fixture and by
  `onAnotherPhone`). Fail on `pageerror`, `console.error`, an engine 5xx, an
  engine 4xx not declared with `expectRefusal(code)`, and serious or critical
  `axe-core` violations.
- **WI-6 Coverage report** (`e2e/coverage-reporter.ts`). Records engine paths
  called and routes visited; after the run lists what `src/` uses that the
  run never reached. Report only.

## Verification

- **Gates:** `npm run lint`, `format:check`, `build` and `npm test` green;
  `npm run e2e` 18 of 18 on the phone and desktop projects, three runs in a
  row after the review fixes.
- **Review:** `ui-reviewer` found no law break. Its four P2s are fixed
  ("Guard review fixes" above); its P3s are in `tech-debt.md`.
- **Viewport (2026-12-18):** the only app change is the incidents dialog's
  close button name on Detailed results. Checked at 375 px and 1280 px, with
  the dialog closed and open: no sideways page scroll (`scrollWidth` equals
  `clientWidth` in all four), the dialog reads cleanly, and on the phone the
  results table scrolls inside its own region.

## Before starting

- **Read** `playwright.config.ts`, `e2e/personas.ts`, and the five specs.
- **Cross-check:** seeding through the API happens in the test harness only.
  The app is still a pure client (law 2), and every screen under test still
  sends one intent per action (law 5). Confirm the owner agrees.
- **Decide** how the fixture finds which values a class leaves to the CD:
  read `/class-definition` generically (law 4 applies to test code too, so
  `e2e-every-class.md` can reuse it), not a per-class table.
- **Decide** whether the axe check runs at both projects' widths or only
  the phone's.
- **End-to-end:** see the Plan's **End-to-end** line.
