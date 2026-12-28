# Story — An organiser who flies gets the competitor's route on a phone

**Status:** Backlog · **Raised:** 2026-12-28 (design review; owner: an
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
