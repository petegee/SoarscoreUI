# Story — Draw import (Organise)

**Status:** Backlog · **Raised:** 2026-10-03 (split from `draw-review.md`)

## What

- **Import a realised draw**, from paper or another system, with
  `/prescribe-draw`:
  - one round per entry, each with its task where the class leaves the choice
    open;
  - groups of competitors in flying order;
  - `by`, the person who prescribed it.
- **Review and decide** with the screens `draw-review.md` built: groups,
  fairness, warnings, then accept or reject.

## Why it matters

Integrators guide use-cases 1 and 3: an event run on paper, or a day flown
outside the system, is typed up afterwards. The paper draw is the truth, so
it must be reproduced exactly, not regenerated.

## Before starting

- **Depends on** `draw-review.md`.
- Read integrators guide §4 (use-case 1) and §6. Ordinals come from list
  position and are never supplied.
- **Engine refusals** (`Competition.cs` `PrescribeDraw`):
  - `prescribeDraw.competitorNotInField`;
  - `prescribeDraw.competitorRepeated`;
  - `prescribeDraw.competitorMissing`;
  - `prescribeDraw.groupTooSmall`;
  - `prescribeDraw.groupBelowClassMinimum` (a warning where the minimum is
    SHOULD-level);
  - `prescribeDraw.byRequired`.
- **The editor is the work.** Rounds × groups × competitors has to be usable
  at 375 px. Design it before building it.
