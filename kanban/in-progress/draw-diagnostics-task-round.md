# Story — Draw diagnostics names the task-round (multi-task follow-on)

**Status:** In progress · **Raised:** 2026-10-09 (split from
`ss_multi-task-round-draws.md` WI-5 audit; engine shipped
SoarScore2 `a148f53`)

## What

`GET /draw-diagnostics` reports one protection violation per co-located
task-round, with that task-round's ordinal
(`src/api/schema.d.ts` `DrawProtectionViolationView.taskRoundOrdinal`;
1-based within its round, SoarScore2 `Competition.cs:1419`). The review
screen drops it:

- `src/organise/DrawReview.tsx` `Protection` renders
  `Round {v.roundOrdinal}, group {v.groupOrdinal}`, with no task-round, so on
  an F3B round the same pair violating in task-rounds 1–3 reads as three
  identical lines.
- `src/test/fakeEngine.ts` already carries `taskRoundOrdinal` on its
  `violations` and sends it (default `1`), so the fake needs no change.
- `src/organise/draw.test.tsx` "reviews every task-round of a multi-task
  round" already has a task-round 2 violation, and asserts the ambiguous
  `Round 1, group 2: Kiri and Mere`.

## Scope

- Show the task-round in the violation line in the same words as the
  `Groups` heading (`Round 1, task 2 · Distance`), using the same per-round
  test (`round.taskRounds.length > 1`). Single-task output is unchanged.
- No matrix or filtering changes: per-task-round co-location counting is
  deliberate (engine story).

## Why it matters

Without the ordinal, multi-task diagnostics are ambiguous: an organiser
cannot tell which of the round's independent groupings put a protected pair
together.

## Plan

Product-owner audit (2026-10-30) corrected the stale premises above and
proposed this plan.

- **WI-1.** `Protection` takes `phase`. When the violation's round flies more
  than one task-round, the line reads
  `Round 1, task 2 · Distance, group 2: Kiri and Mere`; otherwise it stays
  `Round 1, group 2: …`.
- **WI-2.** Tests in `src/organise/draw.test.tsx`:
  - "names protected pairs the draw put together" keeps its single-task text;
  - "reviews every task-round of a multi-task round" expects
    `Round 1, task 2 · Distance, group 2: Kiri and Mere`;
  - new: the same pair in task-rounds 1 and 2 shows two lines that can be
    told apart.

**End-to-end:** none, because Vitest covers the rendering and no e2e
journey drives draw review.

## Acceptance

- On a multi-task draw, every violation line names its task-round in the
  same words as its `Groups` heading.
- Single-task output is unchanged.
- The draw review screen has had its 375 px check.
