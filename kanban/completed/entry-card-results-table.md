# Story — The entry card's Results table (score)

**Status:** Complete 2026-11-13 (built, verified) · **Raised:** 2026-11-13 (owner)

## What

On the pilot's entry card (`src/score/EntryOutcome.tsx`), which reads
"SoarScore's result" today:

- label the card **Results**;
- show a flight time as **M:SS**, not raw seconds ("8:32", not "512");
- drop the "Score 991.51 · before normalising in the group 584" line;
- split the one Points column into **Raw** and **Normalised**, so each
  recorded value shows the points the engine gave it before normalising and
  the points it gave it after, side by side.

## Why it matters

Serves C1, C3 and C7. The scorer confirms the save and reads the engine's
result on a phone (C1); a pilot checking a corrected value sees what the
engine made of it (C3); and the raw/normalised split is the engine's own
breakdown of the entry (C7). Raw seconds are not how a stopwatch reads, and
one combined points cell mixed two different figures with a wordy label.

## Before starting

- Law 3: every figure stays the engine's, as it arrives. Splitting the
  columns only sorts the engine's own terms by whether they came in
  `normalisedTerms`; nothing adds, scales or compares.
- Law 4: the M:SS rendering reuses `formatMeasurement` in
  `src/common/metricDisplay.ts`, which already carries the `flightTime` debt
  entry.
- The card's label is its region's accessible name, so tests and e2e that
  find `region { name: "SoarScore's result" }` move to `Results`.

## Plan

- **WI-1 — label and sub-heading.** The card's title and region label read
  "Results" whenever the engine has a result ("Recorded" stays for a card
  with none yet); the "Score … · before normalising in the group …" line goes.
- **WI-2 — M:SS recorded value.** The Recorded cell uses
  `formatMeasurement`, so a flight time reads M:SS; the label drops its
  seconds unit (a new `metricLabelForValue` in `metricDisplay.ts`, sharing
  the one `flightTime` check with `formatMeasurement`), and an amendment's
  "Was …" figure reads the same way.
- **WI-3 — Raw and Normalised columns.** The Points column becomes **Raw**
  (`terms`) and **Normalised** (`normalisedTerms`), joined by `metricRef`
  exactly as before; a value the engine awarded nothing on one side shows a
  dimmed dash there, like the other results tables. This discharges the
  combined-cell debt in `tech-debt.md`. The metric is the table's row header,
  and the per-row **Correct** buttons are removed (owner's review,
  2026-11-13): they crowded a 375 px phone, so a correction now opens from the
  "Correct a recorded value…" button below the card, where it already lived.
  Each row holds its label and shares one height (68 px: a two-line label plus
  its tape line at 375 px), so rows are even whatever their label wraps to.
  The tape a value was read on is a dimmed line under its label, the instrument
  name only; a correction with its reason sits as a dimmed note below the
  table (owner's reviews, 2026-11-13).
- **WI-4 — tests.** Vitest (`enter.test.tsx`, `score.test.tsx`): the region
  label, the column headers, a flight time as M:SS, a raw award, and a
  normalised award (including a zero) in its own column.

**End-to-end:** updates `e2e/competition-day.spec.ts` and
`e2e/entry-card-normalised-points.spec.ts`, because both find the region by
its old label and assert the removed sub-heading, and the ALES journey proves
the Normalised column against the real engine.

## Verification

- **Gates (2026-11-13):** `npm run lint`, `npm run format:check`,
  `npm run build` and `npm test` (923/923) clean.
- **End-to-end:** `npm run e2e` 16/16 on both the phone (375 px) and desktop
  projects. The real F5J class reads as "Results" with 8:32 recorded and 512
  raw; the ALES 200 class puts the 1 m landing's 50 in Normalised with a
  dimmed dash in Raw.
- **Viewport check (2026-11-13):** the pilot's Score page and the competitor's
  Enter page driven in the browser at 375 px and 1280 px against the local
  engine (ALES 200, "New UI"). At 375 px the flight table is 295 px of the
  295 px available — no page or card overflow — with every header visible, the
  dimmed dash where the engine awarded nothing, and both data rows 68 px tall;
  at 1280 px the same rows are 68 px and the columns spread without clipping.
  The tape sits under its metric's label and correction stays on its own
  button under the card.
- **UI review (2026-11-13):** six findings. Fixed: the tests read a value by
  its text rather than by tag; an empty side shows the results pages' dimmed
  dash; the metric is the row header; the per-row Correct buttons are removed;
  and the owner's follow-ups made every row the same height, with the tape
  under its label and correction detail as a note below the table. Recorded:
  the entry's overall score stays off the card (`deferred-decisions.md`), and
  the fake's inability to score one metric both ways is noted on the ticked
  `tech-debt.md` item.
- **`npm run api:check`:** not run; no engine contract change.