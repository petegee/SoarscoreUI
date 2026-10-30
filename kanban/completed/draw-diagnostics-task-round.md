# Story — Draw diagnostics names the task-round (multi-task follow-on)

**Status:** Complete, built 2026-10-30 · **Raised:** 2026-10-09 (split from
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

**As built.** `DrawReview.tsx` gains `taskRoundHeading`, shared by the
`Groups` accordion and the violation line, so the words can't drift apart.
`violationPlace` falls back to `Round n` for a single-task round, a
task-round it can't find, or a violation from another phase (the engine
reports every phase's violations; ui-reviewer finding). The list is keyed by
the violation's coordinates, not its index. The multi-task test places the
repeated pair in task-rounds 1 and 3 (where the fake's groups really put
Kiri and Mere together), adds a task 2 · Distance line, and an
other-phase line that falls back; the fake now passes a violation's
`phaseOrdinal` through.

**End-to-end:** none, because Vitest covers the rendering and no e2e
journey drives draw review.

## Acceptance

- On a multi-task draw, every violation line names its task-round in the
  same words as its `Groups` heading.
- Single-task output is unchanged.
- The draw review screen has had its 375 px check.

## Verification (2026-10-30)

- `npm run lint`, `format:check`, `build` and `npm test` green.
- 375 px against the local engine: an F3B competition, eight competitors in
  one protection group, one round drawn. 84 lines read
  `Round 1, task n · <task>, group 1: …`, matching the three `Groups`
  headings, with no sideways scroll.
- ui-reviewer: no law breaks. Fixed: the other-phase fallback, the
  task 2 assertion, index keys. Recorded in `tech-debt.md`: whether this
  screen should show other phases' violations at all.
