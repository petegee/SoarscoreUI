# Story — One grouped menu for the organiser (Organise)

**Status:** Complete, built 2026-12-29 · **Raised:** 2026-12-29 (owner: the main menu and the
Prepare sub-menu are confusing together)

## What

- The director sidebar is the only competition menu, grouped **Set up**
  (Details & settings, Field, Teams & protection groups, Draw, Score cards),
  **Run** (Run the day, Enter scores, Close) and **Records** (Results,
  History).
- The Prepare sub-menu and the header's stage marker go.
- Each setup page ends with a link to the next step, ending at Run the day.

## Why it matters

Serves **O2–O6** (Organiser, laptop) and **D1, D7** (Contest Director). The
next step after Teams was in a different menu from the steps before it, and
the stage marker named the stages a third way.

This supersedes the sub-menu of `director-prepare-and-draw.md` WI-1 and the
stage marker of `director-shell-run-the-day.md` WI-2.

## Before starting

- Law 6: the next-step links are shortcuts. Nothing is gated or ordered.
- URLs don't change.

## Plan

- **WI-1** Grouped sidebar; remove `PrepareLayout`, `preparePages`,
  `StageMarker` and `stage`.
- **WI-2** Next-step link on each setup page, hidden in print. Details &
  settings says when unsaved changes would be left behind.

**End-to-end:** extends `e2e/competition-day.spec.ts` (follows a next-step
link and the grouped menu); no new spec.

## Verification

- `npm run lint`, `format:check`, `build` and `npm test` green; `npm run e2e`
  passed (87, 23 skipped).
- Screenshots against the e2e engine: the menu fits 1280 × 720 and the phone
  burger; no setup page scrolls sideways at 375 px.
- `ui-reviewer`: no P0 or P1; its P2 and P3 findings fixed.
- On a phone, going back to an earlier setup page is through the burger; the
  sub-menu used to sit on the page.
