# Story — Dummies at draw time (Organise)

**Status:** Complete, built 2026-11-27 · **Raised:** 2026-11-27

## What

- **Choose the dummy setting when drawing** (`/draw-phase`, `dummies`:
  `Off`, `Drawn` or `Open`; Off is the engine default). One setting per draw.
- **Show dummies on the draw sheet** (`GetCompetition`): each short group's
  "Dummy A", and for a Drawn dummy who flies it ("Dummy A, flown by Steve
  (102)").
- **Show an Open dummy as waiting** for the Contest Director to fill, and show
  `AwaitingDummy` on a group in `ScoreTaskRound` until its flight is scored.
- **Render dummy rows as reference-only** in score and round reads: labelled
  "Dummy X", greyed out, with raw and normalised score as the engine gives
  them, never with a rank, place or total.
- **Handle the prescribe-draw refusals** if `draw-import.md` lands first:
  `prescribeDraw.dummyLabelRepeated`, `prescribeDraw.dummyFlyerInGroup`,
  `prescribeDraw.dummyFlyerNotRegistered`.

## Why it matters

Serves **O6** (make a fair draw): an odd field no longer leaves a lone pilot,
and the Organiser can see who was asked to fly a dummy. Serves **D1** (see
what's outstanding) and **D4** (enter a score for anyone): an Open dummy is
something the Contest Director fills just in time from whoever is free. Organiser
and CD screens, so about 1280 px; every screen still works at 375 px.

## Before starting

- **Engine landed** in `SoarScore2/kanban/completed/filler-completes-a-regular-group.md`
  (`630fe8ac`, 2026-11-26). Read it for the decisions. Comp 118 is its worked
  example (`SoarScore2/kanban/completed/f3b-ni-round-2-2023-parallel-run.md`).
- **Regenerate the contract first:** `npm run api:generate`. The checked-in
  `src/api/schema.d.ts` has no dummy fields. Then confirm the real JSON shape of
  the draw sheet and `ScoreTaskRound` rows against `/openapi/v1.json`; the
  fields were not traced when this was raised.
- **Laws:**
  - 3: dummy scores are rendered as they arrive, nothing computed.
  - 4: no class branching; dummies come from the draw setting alone.
  - 5: the setting is a parameter of the one draw command. Filling an Open
    dummy is its own `open-entry` with `dummyLabel`, a separate action.
  - 6: display flags (`AwaitingDummy`, annulled) never block capture or the
    round.
- **Only the draw sheet and the event log name the flyer.** Entry, score, round
  and standings reads show "Dummy A" only (owner decision in the engine story).
- **Open question for the owner:** SoarScore2's backlog stub
  `SoarScore2/kanban/backlog/dummies-on-tasks-without-group-size.md` asks whether tasks with no group
  size should get dummies at all. Until it is decided, a draw on such a class
  can ask the CD to fly dummies that change nobody's score. Consider whether the
  setting needs a hint on those classes, without branching on class.
- **Where this lives:** `draw-review.md` (completed) built the draw screens.
  Start from `src/organise/MakeDrawForm.tsx`, `DrawPage.tsx` and `draw.ts`;
  `src/common/explainCommand.ts` will need the new refusal codes.

## Plan

**End-to-end:** none, because Vitest covers it: the form sends one setting, and
the rest is rendering of fields the fake imitates. An e2e check of the real
engine's dummy shape is worth adding once the owner wants it.

- **WI-1 Contract.** Regenerated `src/api/schema.d.ts`; `src/test/fakeEngine.ts`
  records the draw's `dummies` setting and carries a `dummySlots` knob, plus
  `referenceOnly` and `awaitingDummy` on score reads. *Done.*
- **WI-2 Draw form.** `MakeDrawForm.tsx` gains a Dummies select (No dummies,
  The draw picks who flies each dummy, The Contest Director fills each dummy on
  the day) sent as `dummies` by the one `/draw-phase`; Off sends nothing. *Done.*
- **WI-3 Draw review.** `DrawReview.tsx` lists each group's dummies, "flown by"
  a drawn flyer or "to be filled by the Contest Director on the day". *Done.*
- **WI-4 Score reads.** `common/GroupResults.tsx` shows dummy rows last, greyed,
  badged "Reference only", never as a winner, and flags a group "Waiting for the
  dummy's flight" from `awaitingDummy`. *Done.*
- **WI-4b Preview.** With dummies on, a single group size previews "full groups,
  then one short group made up with N dummies" (`describeDummyGroupSizes` in
  `draw.ts`) instead of the no-dummy shape; found in the browser check. *Done.*
- **WI-5 Gate.** `ui-reviewer` run, its findings fixed or recorded in
  `tech-debt.md`. Viewport checks against a local engine (2026-11-27): the
  draw form and review at 1280 px and 375 px, no sideways scroll, every control
  reachable; a Drawn draw of three pilots at size 2 gave "FieldRig, Dummy A,
  flown by Tama" and rotated the next round's dummy to Pete. Board reconciled and the story
  completed 2026-11-27; filling an Open dummy became `fill-open-dummy.md`. *Done.*

## Not in this story

- **Filling an Open dummy** (`open-entry` with `dummyLabel`) is its own action
  and needs a place in Run the day: raised as `fill-open-dummy.md`.
- **Prescribe-draw dummies** and their refusal codes belong to `draw-import.md`.
