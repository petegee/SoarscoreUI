# Story — Draw diagnostics names the task-round (multi-task follow-on)

**Status:** Backlog · **Raised:** 2026-10-09 (split from
`kanban/in-progress/ss_multi-task-round-draws.md` WI-5 audit; engine shipped
SoarScore2 `a148f53`)

## What

`GET /draw-diagnostics` reports one protection violation per co-located
task-round, with that task-round's ordinal
(`src/api/schema.d.ts` `DrawProtectionViolationView.taskRoundOrdinal`).
The review screen drops it:

- `src/organise/DrawReview.tsx` `Protection` renders
  `Round {v.roundOrdinal}, group {v.groupOrdinal}` — no task-round, so on an
  F3B round the same pair violating in task-rounds 1–3 reads as three
  identical lines.
- `src/test/fakeEngine.ts` `violations` type has no `taskRoundOrdinal` and
  hardcodes `1` in the `GET /draw-diagnostics` handler.

## Scope

- Show the task-round in the violation line (conditionally, as the `Groups`
  section already does with `taskRounds.length > 1` — e.g.
  `Round 1, task 2, group 3`), keeping single-task output unchanged.
- Extend the fake's `violations` shape + handler, add a multi-task case to
  `src/organise/draw.test.tsx`.
- No matrix/filtering changes: per-task-round co-location counting is
  deliberate (engine story).

## Why it matters

Without the ordinal, multi-task diagnostics are ambiguous: an organiser
cannot tell which of the round's independent groupings put a protected pair
together.
