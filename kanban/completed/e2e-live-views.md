# Story — E2E journey: live views update without a reload (Results)

**Status:** Complete · **Raised:** 2026-12-18 (Playwright coverage review)

## What

A journey where one page stays open while another person acts, with no
`goto` or reload on the watching page:

- Standings open on one phone; a flight recorded on another phone shows in
  Standings within the poll interval;
- the organiser's task-round detail is open; a competitor's capture leaves
  its chase list;
- a penalty recorded by the organiser shows on a competitor's open Results.

Assert with `expect.poll` or `toHaveText` with a timeout set from the poll
interval, not a fixed sleep.

## Why it matters

Serves R1, C6 and D1. Law 7 says the app polls live views, and
`src/common/queries.ts` sets `refetchInterval` on them. Every journey today
navigates again after each action, so a broken poll (a missing
`refetchInterval`, a query key that stops matching) would pass every e2e
test while the phones in the field showed stale standings.

## Before starting

- **After** `e2e-foundations.md`.
- **Find** the poll interval the e2e build uses, and whether a shorter one
  for tests is worth an env setting (development-only, behind
  `import.meta.env.DEV`).
- **End-to-end:** new spec `e2e/live-views.spec.ts`.

## Plan

- **WI-1 Poll interval.** The app's live views poll at `POLL_MS` 20 s
  (`src/common/queries.ts`, `usePollInterval`; 5 s at 75 em and wider), and the
  organiser's task-round detail at 30 s (`TaskRoundDetail.tsx`). No test-only
  override: the e2e build waits out the real interval, with assertion timeouts
  derived from it (interval plus a margin), never a fixed sleep.
- **WI-2 Three journeys** in `e2e/live-views.spec.ts`, each with no `goto` or
  reload on the watching page after its first load: (a) standings on one phone
  follow a flight recorded on another; (b) the organiser's task-round detail
  loses an entry from its chase list when a competitor captures it; (c) a
  penalty the organiser records appears on a competitor's open detailed
  results. Values asserted are the engine's (law 3); no class branching (law 4).
- **WI-3 Fix what fails.** A view that does not update is a law 7 bug: fix if
  small, else record in `tech-debt.md`.

**End-to-end:** new spec `e2e/live-views.spec.ts`

## Verification

- `e2e/live-views.spec.ts`: three journeys, each run on the phone and desktop
  projects. The watching page is loaded once and never navigated again; the
  change arrives by the app's own poll (assertion timeout 40 s, from the 30 s
  longest interval). All three passed: no live view was found stale (no law 7
  bug).
- Gates: lint, format:check, build, `npm test` (1000 tests) green;
  `npm run e2e` 28 passed, twice.
- Debt: the guards' known-violation selectors vary with page state
  (`tech-debt.md`); two `KNOWN_AXE` patterns widened in `e2e/guards.ts`.
- Viewport checks: no screen changed.
