# Story — Readability in sunlight

**Status:** Backlog · **Raised:** 2026-12-28 (design review)

## What

Decide whether a phone in dark mode should still get the dark scheme on the
field: keep following the phone, default to light, or offer a toggle.

## Why it matters

Serves **C1, C6**: "in sun and wind". The app follows the phone's colour
scheme (`src/main.tsx`), and dark screens are generally harder to read in
bright sun. This has not been tried on a phone outdoors.

## Before starting

- Try both schemes outdoors first. Close the story if dark reads well enough.
