# Story — The competitions list shows mine by default (competitions)

**Status:** Complete, built 2026-12-27 · **Raised:** 2026-12-27 (owner request)

## What

- The competitions list opens on the person's own competitions: the ones they
  are in and the ones they organise. **Show all competitions** is off by
  default, at `/` and at `/competitions` alike.
- An organiser gets two switches, **Competitions I'm in** and **Competitions I
  organise**, both on, to narrow their own list to either. They show only
  while Show all competitions is off.
- Everyone gets **Only open competitions**, off by default. Open means not
  finalised, from the state the engine puts on the summary.

This revises `competitor-refinements.md` WI-1 and WI-2, where the list
defaulted to "mine" only for someone entered in more than one competition
today, and "in" meant today's only.

## Why it matters

Serves **C1**, **C6** (Competitor), **O1** and **D1** (Organiser, Contest
Director): each starts by finding their own competition, and other people's
only bury it. **R1** (Results viewer) is one switch away.

## Before starting

- `/competitions` still doesn't say whether the caller is entered
  (`ss_my-competitions-read.md`, re-checked 2026-12-27 against the deployed
  engine), so "in" is read from each competition's `/competition`.
- `/competition-roster` is smaller but names no person, so it can't answer it.

## Plan, as built

- **WI-1, entered in, at any date** (`src/competitions/myCompetitions.ts`):
  `useEnteredIn` reads the record of each candidate competition, keeps the
  answers for five minutes, and reports what is pending and what failed. "In"
  is a live (not withdrawn) entry, whatever the capture policy and whatever
  the person's role. Only competitions the answer could change are read: not
  those already listed as organised, nor those the other filters rule out.
- **WI-2, the switches** (`src/competitions/CompetitionsPage.tsx`,
  `filters.ts`): as in What. The filter bar's own "Competitions I organise"
  switch goes; the new one replaces it. The list shows what it knows while
  the rest is being checked, and says so; a failed check is said, with a
  retry.

- **WI-3, the landing decides once** (`src/competitions/LandingPage.tsx`):
  when one of today's records failed to load, the landing and the list
  unmounted each other without end, re-reading the record each time (695 reads
  in 2 s in a test). It now settles on the list.

**End-to-end:** none new, because the switches are list logic Vitest covers;
`e2e/competition-day.spec.ts` drives the landing, so the suite is run.

## Verification

- `npm run lint`, `format:check`, `build` and `npm test` (1040) pass;
  `npm run e2e` passes (87; 23 skipped by design, the phone-only class forms).
- Browser check as Pete against the local engine, 375 px and 1280 px: the
  switches and cards fit, with no sideways scroll, and a past competition Pete
  is entered in is listed. The empty-list messages were checked in Vitest
  only.
- `ui-reviewer`: no law breaks. Fixed: empty-list messages that claimed more
  than was known, organisers' needless reads, a sleep in a test, and "Try
  again" vanishing while retrying. Recorded in `tech-debt.md`: cards moving as
  records arrive, and the landing staying on the list after `/competitions`
  itself failed.
