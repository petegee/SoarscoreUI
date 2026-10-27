# Story — Per-round class values (Organise)

**Status:** Backlog · **Raised:** 2026-10-23 (deferred from
`class-parameters-and-instruments.md`, "Scope agreed
2026-10-05")

## What

Let the organiser bind a class's `PerRound` parameters for a drawn round
(for example a working time chosen on the day), with one `/bind-parameter`
per value carrying `phaseOrdinal` and `roundOrdinal` (law 5).

- Which parameters, their kinds, units and allowed values come from the
  adopted class definition (law 4), as on the setup page.
- Show each round's current value: its round-scoped binding, else an
  unscoped binding, else the class default.
- The setup page today only names these values ("chosen during the day")
  and offers no input (`ParametersPanel.tsx`).

## Why it matters

Classes that set values per round can't have them chosen anywhere in the UI.
Until they are, those rounds score on the unscoped binding or the class
default.

## Before starting

- **Why it waited.** The owner scoped `class-parameters-and-instruments.md`
  to `CompetitionSetup` and `BeforeFlying` values on 2026-10-05, and put
  per-round values with the day's running. The story doesn't record a
  decision against building them, so this is waiting work, not a deferred
  decision.
- **Where it lives.** Not on the organiser's day board: the owner kept
  it apart from `organiser-day-board.md` on 2026-10-27, since it is setup
  done on the day, not chasing or correcting scores. Settle with the owner
  whether it goes beside the draw's rounds or in the setup page's
  parameters panel (`ParametersPanel.tsx`).
- **No engine change found.** SoarScore2 already takes round-scoped binds
  (`BindParameter{phaseOrdinal?, roundOrdinal?}` in `src/api/schema.d.ts`;
  `SoarScore2/kanban/completed/per-round-parameter-bindings-plan.md`). Its
  refusals (SoarScore2 `src/Soarscore.Domain/Competitions/Competition.cs`,
  `ValidateRoundScope`, read 2026-10-23): `roundScopeIncomplete`,
  `roundScopeNotPermitted`, `roundNotFound`, `notConsumedByTask` and
  `roundFrozen` (any task-round in the round has left `Drawn`). Re-check
  these, and that `/competition` shows round-scoped bindings, before
  planning.
- Offer the input whenever the bind is structurally possible; disable only
  on those structural refusals (law 6).
- Give each code plain words in `explainCommand.ts`.
