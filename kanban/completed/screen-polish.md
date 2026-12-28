# Story — Small screen fixes from the design review

**Status:** Complete, built 2026-12-29 (built 2026-12-29; `ui-reviewer` still to run) · **Raised:** 2026-12-28 (design review)

## What

- **Prepare sub-menu:** on Field, both "Details & settings" and "Field" are
  highlighted (`src/organise/PrepareLayout.tsx`; the first link likely needs
  exact matching).
- **Competitions list:** when the person's competitions can't be read, "We
  don't know which competitions you're in" repeats the alert above it.
- **Locked class values** show as a label and value, not a faint disabled
  input.
- **Metric labels** don't repeat the unit: "Overfly seconds (s)".
- **Complete…** on a task-round is a normal-width button, still enabled
  (law 6).
- **Sign-in screens** say "SoarScore", not "Soarscore".

## Why it matters

Serves **O3** (locked values), **D2** (Complete), **C1** (labels, list).

## Before starting

- The metric label rule must be generic, from the name and unit, never per
  metric or class (law 4).

## Plan

- **WI-1 Prepare sub-menu.** The links match exactly (`activeOptions`), so the
  router no longer marks Details & settings current on Field or Teams.
- **WI-2 Competitions list.** When the person's competitions can't be read and
  the list is empty, the alert says so and nothing repeats it underneath.
- **WI-3 Locked class values.** A frozen setup or per-round value is shown as
  text under its label, with its unit; "No value" where none is bound and the
  class has no default. No required mark, and no note about what would change
  it: a locked round says only where its value came from. A draft typed before
  its round locked is dropped from Save.
- **WI-4 Metric labels.** `metricLabel` leaves the unit off when the last word of
  the name is the unit, as written or spelled out (s: sec, second; m: metre,
  meter). It reads the name and unit only (law 4). The same label prints on
  score cards.
- **WI-5 Complete….** Its own width, still enabled (law 6).
- **WI-6 Name.** "SoarScore" on the signed-out, development sign-in and
  configuration-error screens. The static `public/privacy.html` already said it.

**End-to-end:** no new journey, because these are rendering changes that
Vitest covers. `e2e/organiser-rulings.spec.ts` now expects a frozen per-round
value to have no input, and to keep the note of where it came from.

## Verification (2026-12-29)

- `npm run lint`, `format:check`, `build` and `test` (1081 tests) green;
  `npm run e2e` 87 passed, 23 skipped (phone and desktop).
- **Browser check,** a temporary Playwright spec against the e2e engine at
  375 px and 1280 px, screenshots looked at: development sign-in, privacy page,
  competitions list with `/my-competitions` failing, Field's sub-menu, locked
  class values, Complete… on Run the day, and the capture form ("Overfly
  seconds").
- **Not seen in a browser:** the signed-out Auth0 screen and the
  configuration-error page (text only), and a locked per-round value (Vitest
  only).
- `ui-reviewer`: one P1 (a locked round's typed value was still saved), one
  P2 and three P3, all fixed.
