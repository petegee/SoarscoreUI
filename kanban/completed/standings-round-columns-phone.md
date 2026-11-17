# Story — Round columns fit on a phone (Results)

**Status:** Complete, built 2026-11-17 · **Raised:** 2026-11-17 (from
`tech-debt.md`, both entries split out of `results-standings-round-scores.md`)

## What

Keep the overall Score reachable when Results' round columns are open on a
phone, and give a round column whose read failed its own retry or refusal
instead of a bare dash.

## Why it matters

Serves **R1** (a Results viewer reading the standings). At 375 px the round
columns make the table scroll inside its own container, so the page never
scrolls sideways — but the Score the viewer came to read is off to the right,
behind a weak scrollbar hint. A failed round read degrades to dashes with no
explanation, so a viewer cannot tell stale from not yet recorded.

## Before starting

- The share component is `src/common/Standings.tsx`; it is read-only and used
  by Results (with round columns) and Close (without). Any change must keep
  Close's rows unchanged.
- No engine change, no new reads: the data is already there. If a column's
  read fails, reuse the existing retry/refusal patterns (`LoadFailed`,
  `RefusalNotice`) rather than inventing new ones.
- The persona floor is 375 px on every screen and about 1280 px on Organiser
  and Contest Director screens (CLAUDE.md "Definition of done"). Results is a
  viewer screen, so both matter: round columns open by default on a big screen
  and only on request on a phone.

**End-to-end:** none new — the change is table layout and a retry on a read the
fake engine already refuses; Vitest covers the header, the stuck Score column
and the retry. `npm run e2e` is run because Results and Close are screens the
existing journeys drive, and they already assert no sideways page scroll.

## Plan

- **WI-1 — Score stays visible on a phone.** In `src/common/Standings.tsx`,
  stop forcing round headers onto one line: let a two-worded header such as
  "Round 1 - Thermal duration" wrap over two or more lines and give the round
  columns a narrow width, so more of them fit before scrolling. Pin the Place
  and Score cells to the table's edges with a solid background so Score never
  scrolls out of sight, and add a one-line hint when round columns are open on
  a phone. Keep Close's no-columns table unchanged and keep the page free of
  sideways scroll — `<story>.md WI-1`.
  **Done 2026-11-17:** round headers wrap at word boundaries to about 140 px
  on a phone (two lines for "Round 1 - Thermal Duration (NDC)"), Place and
  Score are pinned with an opaque background, and a one-line hint appears at
  375 px. Windows keep one-line headers and no hint; Close is unchanged.
- **WI-2 — A failed round column explains itself.** Each round column already
  knows its read's error. Give it a plain-words refusal and a "Try again"
  button that retries only that read, using the existing `scoreRefusal` /
  `explainLoadFailure` wording; keep the current summary line for the overall
  picture — `<story>.md WI-2`.
  **Done 2026-11-17:** a notice below the table for each failed column, with
  `.waiting` for viewers and `.fix` plus a retry (one button per column) for
  organisers, as `RefusalNotice` does. `results.test.tsx` pins one notice per
  failed column and that only the clicked column's URL is re-read.
- **WI-3 — Close out.** Lint, format, build, test and e2e green; 375 px and
  1280 px checks; `ui-review`; tick both discharged entries in
  `tech-debt.md` — `<story>.md WI-3`. **Done 2026-11-17**, recorded below.

## Review

`ui-review` run 2026-11-17 over the diff. Four findings, all fixed:

- **P1** the retry button was `compact-xs` (22 px) — now `xs`, within the
  repo's ≥44 px coarse-pointer rule;
- **P2** the refusal and retry sat inside the `<th>`, making its computed name
  a long sentence re-read for every cell — they now live in a notice below the
  table, so headers read as their label again;
- **P2** `refusal.fix` is organiser-facing copy, shown to every viewer —
  viewers now get `.waiting`, organisers `.fix`, and only organisers get a
  retry for a state-only refusal;
- **P2** the retry test did not pin per-column behaviour — it now asserts one
  notice/button per failed column and that only the clicked column's URL is
  re-requested.

Nothing new went to `tech-debt.md`; both discharged entries were ticked.

## Verification

- **Gates (2026-11-17):** `npm run lint`, `npm run format:check`,
  `npm run build` (260.9 kB gzipped first load, budget 285 kB) and `npm test`
  (948/948) green; `npm run e2e` 18/18 on phone and desktop. `api:check` not
  run: no wire shape changed.
- **Browser check (2026-11-17):** against the local engine as Pete on a
  four-round ALES competition at 375 px and 1280 px. At 375 px headers wrapped
  to two lines, Place and Score were sticky and Score's cells were visible at
  the right edge with no page overflow; the hint showed. At 1280 px headers
  stayed on one line with no hint and no overflow. A forced `/task-round-result`
  400 showed the organiser's refusal and a Try again button that issued one
  re-read; console clean throughout.
