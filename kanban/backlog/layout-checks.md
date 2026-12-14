# Story — Automated layout checks across phone widths

**Status:** Backlog · **Raised:** 2026-12-14 (from the Pixel 7 Pro report)

## What

- **A Playwright `layout` project** that visits every screen a persona uses
  at 360, 375, 412 and 430 px, with enlarged text emulated, and fails on:
  - sideways page scroll (`scrollWidth > clientWidth` on the document);
  - clipped text on buttons, tabs and labels (an element whose content is
    wider than its box);
  - controls meant to share a row that don't (top edges differ), such as
    the flight time minutes and seconds boxes.
- **Run it** in `npm run e2e` and in CI.
- **Triage what it finds today.** Fix each offender, or record it in
  `tech-debt.md`.
- **Optionally**, a few `toHaveScreenshot()` baselines for the key
  competitor screens (Enter, flight capture, My draw, Standings), if the
  review burden of intentional diffs looks worth it.

## Why it matters

The 375 px check in the definition of done is manual, and was missed: on a
Pixel 7 Pro (about 412 px, with Android font scaling) the competitor tabs
clipped ("My drav", "Standin"), Previous/Next round stacked, and the flight
time boxes sat at different heights. None of it was visible at 375 px in a
desktop browser, and the existing journeys check behaviour, not fit. Serves
the Competitor and Scorer jobs on a phone, outdoors (`docs/jobs-to-be-done.md`).

## Before starting

- **Read** `playwright.config.ts` (the `phone` project is fixed at 375 px)
  and `e2e/personas.ts`.
- **Decide how to emulate larger text.** Playwright has no font-scale
  setting. Options: a CSS override of the root font size, or a Chromium
  flag. Prototype both before committing to one.
- **Decide the route list.** Hand-listed, or read from `src/router.tsx`
  so a new screen is covered by default (preferred).
- **End-to-end:** this story is the check; its own spec must pass on the
  phone and desktop projects.
- Simulated devices don't reproduce real font rendering. Keep one real-phone
  look at each competitor screen in the definition of done.
