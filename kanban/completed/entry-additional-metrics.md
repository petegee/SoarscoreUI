# Story — The recorded entry's Additional Metrics panel (score)

**Status:** Complete 2026-11-13 (built, verified) · **Raised:** 2026-11-13 (owner)

## What

On the capture form under the entry card (`src/score/CaptureForm.tsx`), when
the entry is already recorded:

- rename **"Add missing values"** to **Additional Metrics** (the multi-flight
  form reads "Additional flights or metrics");
- fold the whole form into a collapsible panel, closed by default.

A new entry's form ("Record flight" / "Record flights") stays open: recording
is the job itself.

## Why it matters

Serves C1 and C3. On a phone the page opened with a full form of metrics under
the Results card even though the score had been recorded; the scorer should
see the result first and open the remaining values only when they mean to add
them.

## Before starting

- Law 3: the panel only shows and captures values; it adds no score.
- The correction form below the card is separate (`AmendForm`) and stays
  visible; only the capture form folds.
- Tests that work on a recorded entry's fields must open the panel first.

## Plan

- **WI-1 — the panel.** The recorded-entry form's heading and fields go inside
  a Mantine `Accordion` (separated variant) with no `defaultValue`, so it
  starts closed and any click opens it. The "Unsaved entry restored" alert
  stays outside the panel, so a restored draft is still announced. The
  new-entry form keeps its `Title` and is always open.
- **WI-2 — tests.** Vitest: the panel starts closed (its Save button absent)
  and opens from its control; the tests that work on a recorded entry's
  fields open it first (`score.test.tsx`, `reflightEntries.test.tsx`).

**End-to-end:** none, because no e2e journey adds values to a recorded entry;
`npm run e2e` still runs as the change touches the Score/Enter screen.

## Verification

- **Gates (2026-11-13):** `npm run lint`, `npm run format:check`,
  `npm run build` and `npm test` (923/923) clean.
- **End-to-end:** `npm run e2e` 16/16 on the phone and desktop projects. No
  journey adds values to a recorded entry, so none was added.
- **Viewport check (2026-11-13):** the pilot's Enter page at 375 px and
  1280 px against the local engine (ALES 200, "New UI"). The panel starts
  collapsed (`aria-expanded="false"`, no Save in the tree), opens from its
  control to show the missing metrics and Save, and neither width scrolls
  sideways.
- **UI review:** not run; a copy and disclosure change on an existing screen,
  with the tests updated for the closed default.
- **`npm run api:check`:** not run; no engine contract change.