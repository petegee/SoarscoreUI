# Story — Run the day names who each task-round is waiting on

**Status:** Backlog · **Raised:** 2026-12-28 (design review)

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
