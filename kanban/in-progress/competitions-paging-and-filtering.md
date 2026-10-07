# Story — Competitions page: paging and filtering

**Status:** In progress — built and verified, awaiting review · **Raised:** 2026-10-07

## What

- The competitions page grows a filter bar: **Location** (matches part of the
  name, ignoring case), a **date range** (From / To — a competition is kept
  when the days it runs overlap the days asked for), and **Class** (exact
  match; the options are the classes present in the list — none is invented).
- The list **pages** (10 a page, client-side) once filtering leaves more than
  a page of competitions; the order within and across pages stays newest
  start-date first (`src/competitions/dates.ts`).
- Filtering happens in the client over the list `GET /competitions` already
  returned (pure client, law 2; the engine's list query takes no criteria).
  Changing a filter returns to page 1.
- **"Competitions I've organised" is not built** — the engine records no
  organiser per competition. Hand-over raised:
  `kanban/blocked/ss_competition-organiser.md`. That filter lands when the
  engine does.

## Why it matters

One list for every competition, everywhere, forever: a second season of the
same class buries today's competition under last season's. Filtering brings
the day's field back in two taps; paging keeps a phone-length list readable.

## Before starting

- `kanban/in-progress/app-shell-and-navigation.md` WI-4 built the page and its
  order; this story adds on top, changing nothing about who sees what
  (`src/shell/access.ts` decides that, untouched).
- Engine contract: `GET /competitions` returns every `CompetitionSummary` and
  accepts no criteria (SoarScore2 `Queries.cs`); filtering and paging are
  therefore client-side by construction.
- No new dependencies: the date inputs are the browser's own (`TextInput
  type="date"`); `@mantine/dates` stays out.

## Plan, as built

- **WI-1, the filter model** (`src/competitions/filters.ts`):
  `CompetitionFilters` (location text, `from`, `to`, `className` — `''` means
  don't-care), `NO_FILTERS`, `filtersActive()`, `filterCompetitions()` (pure;
  overlap semantics above), and `classOptions()` (distinct, alphabetical).
- **WI-2, the page** (`src/competitions/CompetitionsPage.tsx`): a Fieldset
  "Filter competitions" — Location, From, To, Class — one column at 375 px
  (`SimpleGrid`), Clear filters when any is active; `Pagination` beneath the
  cards when more than one page matches, resuming page 1 on every filter
  change; a distinct empty message when filters match nothing.
- **WI-3, the organiser filter — blocked** on
  `kanban/blocked/ss_competition-organiser.md`: a "Competitions I organise"
  toggle once `CompetitionSummary` says who organises.

## Verification

- `src/competitions/filters.test.ts` covers the pure model (location part and
  case, class exactness, range overlap including a competition that spans the
  range, no criteria = everything, options list).
- `src/shell/navigation.test.tsx` covers the page: filtering by location,
  class and range, paging onto page 2, and the filtered-empty message.
