# Story — Run the day names who each task-round is waiting on

**Status:** Complete, built 2026-12-29 · **Raised:** 2026-12-28 (design review)

## What

Each row of Run the day's task-round list names the pilots still to record,
not only "3 of 3 still to record". A long list is cut short with a count of
the rest.

## Why it matters

Serves **D1**: "every task-round with who it is waiting on". Today the names
need each task-round opened in turn.

## Before starting

- The list already reads each task-round's recording
  (`src/organise/RunDayPage.tsx`), so this should need no new request.
- Decide what a phone shows.

## Plan

- **WI-1 Names in the row** (`src/organise/RunDayPage.tsx`). Under "n of m
  still to record", each row names those same pilots (no entry yet), in draw
  order, from the recording and roster the page already reads. Past four names
  it says "and n more".
- **Phone:** the same as a laptop, four names then the count. The list is the
  whole page at 375 px and a third of it at 1280 px, so a row is about as
  wide on both, and one rule serves both.

**End-to-end:** extends `e2e/organiser-day.spec.ts` with one assertion, that a
row names the pilots from the real engine's recording and roster.

## Verification (2026-12-29)

- `npm run lint`, `format:check`, `build`, `test` (1068) and `e2e` (87 passed,
  23 skipped) are green.
- Screenshots against the real engine, eight pilots with long names, at 375,
  800 and 1280 px: names wrap inside each row, the state badge stays beside
  them, and no sideways scroll.
- `ui-reviewer`: no P0 or P1. The four-name boundary is now tested; the
  unnamed incomplete entry is recorded in `tech-debt.md`.
