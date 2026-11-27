# Story — Fill an Open dummy (Run the day)

**Status:** In progress · **Raised:** 2026-11-27 (split from `draw-dummies.md`)

## What

- **Let the Contest Director fill an Open dummy** on the day, from whoever is
  free: `open-entry` with `dummyLabel` and the flyer as competitor, one action
  per dummy (law 5).
- **Show who has flown it** once filled, and clear the group's "Waiting for the
  dummy's flight" flag when the dummy is scored (the engine's `awaitingDummy`).

## Why it matters

Serves **D1** (see what's outstanding) and **D4** (enter a score for anyone):
`draw-dummies.md` lets the organiser choose Open dummies but gives the Contest
Director no way to fill one. Contest Director screens, so about 1280 px; every
screen still works at 375 px.

## Before starting

- Read `SoarScore2/kanban/completed/filler-completes-a-regular-group.md`: an
  open dummy is filled by opening an entry with a dummy label; each slot can be
  flown once, and the flight never scores for its flyer.
- Law 6: never gate on time or order; offer it whenever structurally possible.
- Find where Run the day lists outstanding work before designing; check the
  real `open-entry` refusal codes in the regenerated schema.
