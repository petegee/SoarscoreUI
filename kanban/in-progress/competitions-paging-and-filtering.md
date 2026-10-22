# Story — Competitions page: paging and filtering

**Status:** In progress — built, reviewed and browser-checked 2026-10-23, ready to complete on the owner's sign-off · **Raised:** 2026-10-07

## What

- The competitions page grows a filter bar: **Location** (matches part of the
  name, ignoring case), a **date range** (From / To — a competition is kept
  when the days it runs overlap the days asked for), **Class** (exact match;
  the options are the classes present in the list — none is invented), and a
  **Competitions I organise** switch (keeps the competitions whose
  `organiserRef` is the signed-in person; it stays nothing when the id isn't
  known, and historic competitions have none).
- The list **pages** (10 a page, client-side) once filtering leaves more than
  a page of competitions; the order within and across pages stays newest
  start-date first (`src/competitions/dates.ts`).
- Filtering happens in the client over the list `GET /competitions` already
  returned (pure client, law 2; the engine's list query takes no criteria).
  Changing a filter returns to page 1.
- **WI-3's engine prerequisite landed** the day after the hand-over
  (`kanban/completed/ss_competition-organiser.md`, SoarScore2 `9cab0e1`):
  `CompetitionSummary` now carries `organiserRef`.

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
  "Filter competitions" — Location, From, To, Class, and the "Competitions I
  organise" switch — one column at 375 px (`SimpleGrid`), Clear filters when
  any is active; `Pagination` beneath the cards when more than one page
  matches, resuming page 1 on every filter change; a distinct empty message
  when filters match nothing.
- **WI-3, the organiser filter** (`filters.ts` + the page's switch): the
  person's id comes from the session, compared case-insensitively with
  `organiserRef` the way `canScore` compares capturers; the engine prerequisite
  shipped as `kanban/completed/ss_competition-organiser.md`.

## Verification

- `src/competitions/filters.test.ts` covers the pure model (location part and
  case, class exactness, range overlap including a competition that spans the
  range, no criteria = everything, options list, and the organiser filter's
  matching, unknown-id and toggle-off cases).
- `src/shell/navigation.test.tsx` covers the page: filtering by location,
  class, range and the switch, paging onto page 2, and the filtered-empty
  message.
- The browser check at 375 px against the local engine was left for the
  owner's review pass (the dev sign-in needs a persona token, which this
  agent doesn't handle).
- **375 px browser check, 2026-10-23**, as Pete against the running local
  engine and the dev UI: the filter bar is one column, the cards and the
  four-page pagination fit, and there is no sideways scroll.

## Review (2026-10-23)

`ui-reviewer` over 12a1036 and 7d1b4c4. No law breaks. Findings and what was
done:

- **P2, fixed.** The status said Completed while the file sat in
  `in-progress/`. The status now says in progress, ready to complete; the
  owner moves it.
- **P2, fixed.** "Changing a filter returns to page 1" and clearing several
  filters at once had no tests. Added both to `src/shell/navigation.test.tsx`
  (the page-one test keeps every competition matching, so only the reset can
  pass it).
- **P3, fixed.** A card's `key` used the optional id `value` with no
  fallback.
- **P3, recorded** in `tech-debt.md` ("The competitions page forgets its
  filters and page"): filters and page lost on back, focus after a page
  change, the organise switch shown to non-organisers, and the stale "on its
  way" copy.
- **P3, left to `engineering-rigour.md` WI-3.** The page cites
  `in-progress/app-shell-and-navigation.md`, which is completed.
- **P3, noted.** The date-range tests use `fireEvent.change` because jsdom's
  date inputs don't take typed text; the new clear test says so.

`npm run lint`, `npm run build` and `npm test` pass after the fixes.
