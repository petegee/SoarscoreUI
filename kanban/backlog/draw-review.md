# Story — Draw review (Organise)

**Status:** Backlog · **Raised:** 2026-10-02 (LADR-0001)

## What

- **Get a draw:** generate one (`/draw-phase`) or import one (`/prescribe-draw`).
- **Review it** before deciding:
  - the groups per task-round (from `/competition`);
  - pairwise fairness (`/draw-matrix`);
  - protection violations (`/draw-diagnostics`);
  - the command's `warnings` envelope.
- **Decide:** accept (`/accept-draw`) or reject (`/reject-draw`, with a
  reason) and redraw.

## Why it matters

- Accepting the draw is what lets entries open.
- The organiser needs confidence the draw is fair and defensible, and the
  ability to reject it.

## Before starting

- **Depends on** `competition-setup.md`.
- Read integrators guide §5 (Phase A) and §7.9:
  - rejection removes the phase;
  - rejection is refused once entries exist;
  - a redraw needs no other edit.
- `/competition` is large, so read it per screen and never poll it.
