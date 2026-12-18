# Story — E2E journey: live views update without a reload (Results)

**Status:** Backlog · **Raised:** 2026-12-18 (Playwright coverage review)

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
