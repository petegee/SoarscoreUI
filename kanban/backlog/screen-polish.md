# Story — Small screen fixes from the design review

**Status:** Backlog · **Raised:** 2026-12-28 (design review)

## What

- **Prepare sub-menu:** on Field, both "Details & settings" and "Field" are
  highlighted (`src/organise/PrepareLayout.tsx`; the first link likely needs
  exact matching).
- **Competitions list:** when the person's competitions can't be read, "We
  don't know which competitions you're in" repeats the alert above it.
- **Locked class values** show as a label and value, not a faint disabled
  input.
- **Metric labels** don't repeat the unit: "Overfly seconds (s)".
- **Complete…** on a task-round is a normal-width button, still enabled
  (law 6).
- **Sign-in screens** say "SoarScore", not "Soarscore".

## Why it matters

Serves **O3** (locked values), **D2** (Complete), **C1** (labels, list).

## Before starting

- The metric label rule must be generic, from the name and unit, never per
  metric or class (law 4).
