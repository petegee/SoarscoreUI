# Story — An organiser who flies gets the competitor's route on a phone

**Status:** Complete, built 2026-12-28 · **Raised:** 2026-12-28 (design review; owner: an
organiser is usually also a competitor)

## What

On a narrow screen, an organiser who is a live competitor reaches their own
entries as quickly as any other competitor:
- the landing goes to today's entries, when there is exactly one such
  competition;
- the competition's card offers **Enter**;
- the score form carries no extra "Enter my scores" button above it.

On a laptop nothing changes, and the organiser's pages stay reachable on the
phone.

## Why it matters

Serves **C1, C2**. Organising, completing and finalising are likely done on a
laptop; entering their own scores is likely done on a phone
(`docs/jobs-to-be-done.md` "One person, several hats"). Today `ownFirst`
(`src/shell/access.ts`) excludes organisers, so on that phone they get the
competitions list, a card with no Enter button, and a taller score form.

## Before starting

- **This reopens a decision:** "An organiser who also competes keeps the
  organiser frame" (`kanban/deferred-decisions.md`, decided 2026-11-11). Its
  concern still stands: a flying Contest Director on a phone needs what's
  outstanding and the standings (**D1**, **D6**), so those must stay a tap or
  two away. Update that entry with whatever is decided.
- Decide what "narrow" means: viewport width or pointer type. It chooses
  layout only, never what is allowed.
- Decide the phone's bottom bar. It already shows Enter, My draw and
  Standings.

## Plan

### Before starting, settled

- **Only the route changes, not the frame.** An organiser-competitor on a
  phone keeps the organiser frame: the burger (Prepare, Draw, Run the day,
  Close and the rest) and the bottom bar (Enter, My draw, Standings). So
  Standings stays one tap away and what's outstanding (Run the day) two
  (**D1**, **D6**), which is the concern behind the 2026-11-11 decision.
  `ownFirst`, which picks the competitor frame, is unchanged.
- **"Narrow" is viewport width, below Mantine's `sm` (48em).** It is where
  the organiser's burger and bottom bar already take over, so the route and
  the frame switch together. Pointer type was not used: it would catch touch
  laptops. It chooses layout only, never what is allowed.
- **The bottom bar is unchanged.**

### WI-1 — The landing and the card (`src/competitions/myCompetitions.ts`)

- `useTodaysOwnFirst` offers an organiser their own entries on a narrow
  screen: a live competitor in today's competition. The landing goes there
  when there is exactly one, and its card offers **Enter**.
- The width is read on the first render, so the landing doesn't decide
  before knowing it. An organiser on a narrow screen waits for
  `/my-competitions`, as a competitor does; on a wide one they still don't.

### WI-2 — No "Enter my scores" above their own entry pages (`src/competitions/CompetitionLayout.tsx`)

- Below `sm` the button was already dropped above the entry forms
  (`score-form-save-reach.md WI-1`). It is now dropped above "Your entries"
  too, where the landing now puts them and it would link to the page itself.

**End-to-end:** extends `e2e/competition-day.spec.ts`, because the landing
reads the engine's `/my-competitions`, and the phone project has an organiser
who competes.

## Verification

- **Gates (2026-12-28):** `npm run lint`, `npm run format:check`,
  `npm run build` and `npm test` (1061) clean; `npm run e2e` 87 passed, 23
  skipped. The e2e step checks the card's Enter at both widths on
  `/competitions`; the landing's redirect is covered by Vitest, since
  parallel journeys change how many competitions the organiser has today.
- **Viewport check:** at 375 px an organiser who competes landed on their
  entries, the score form had no extra button, Run the day was reachable from
  the burger, and with two competitions the card showed Enter. At 1280 px
  they stayed on the list with no Enter on the card. No sideways scroll at
  either. Made in a browser against the e2e engine with a temporary spec.
- **`ui-reviewer`:** no P0 or P1; its two P2 and three P3 findings were fixed.
- **Not checked:** a real phone.
