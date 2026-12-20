# SS Story — Finalise a competition that flew fewer rounds than the class minimum

**Status:** Completed (landed in SoarScore2 PR 53, merge `814c17a`, 2026-12-20; UI in `finalise-below-minimum.md`) · **Raised:** 2026-12-20
(an organiser could not close a live NZ E-RES 2M competition; serves D7)

## What

An organiser drew 3 rounds on purpose, flew all three to Complete, and cannot
finalise: the engine refuses with `finalise.notEnoughRounds` because the class
requires 4. The draw let them create 3 rounds, so the organiser had no warning
and now cannot draw a 4th (the day is over). This story asks SoarScore2 to let
an organiser finalise below the class minimum, on the record, rather than
leave the competition provisional for ever.

## Why it matters

Serves **D7 Finalise** (and D6, since a provisional competition can only ever
announce interim results). The organiser is the Contest Director in v1, on a
laptop, after the event. Today the only outcome is a competition that can never
be declared, with no remedy in the UI.

## Blocking note

- **Nothing in the UI can work around it.** Finalise is one command
  (`/finalise-competition`, law 5) and the refusal is the engine's (law 7).
  The UI already shows the engine's own message
  (`src/common/explainCommand.ts`, `finalise.notEnoughRounds`).
- **When it lands**, regenerate `src/api/schema.d.ts` (`npm run api:generate`),
  then change `src/organise/FinaliseCompetition.tsx` to offer the new path
  (for example a "Declare below the minimum" confirmation carrying the
  organiser's reason) and cover it in `src/organise/close.test.tsx`.

## Hand-over to SoarScore2

### What

Let an organiser declare a competition's results when fewer rounds than the
class's `MinRounds` (or fewer distinct tasks than `MinTasks`) were flown,
as a recorded, deliberate act. Today `Finalise` refuses outright and there is
no override.

### Verified facts

Observed read-only on 2026-12-20 in the SoarScore2 working tree (branch
`publish-parallel-run-report` at `4032525`):

- `src/Soarscore.Domain/Competitions/Competition.Lifecycle.cs:91-145`:
  `ValidatePhaseValidity` runs on every `Finalise`. For each drawn phase it
  counts rounds whose task-rounds are all `Complete` (`IsFullyFlown`,
  `Competition.cs:317`) and fails with `finalise.notEnoughRounds` when that is
  below the resolved `MinRounds` (`:121`), or `finalise.notEnoughTasks`
  (`:136`) when `MinTasks` is not met.
- `src/Soarscore.Domain/Competitions/Competition.cs:1786`: `Finalise` calls it
  (after the by, declared-result and already-finalised checks) with no way to
  skip it. The command (`src/Soarscore.Application/Commands/Competitions/
  FinaliseCompetition.cs:70`) carries only the competition and `by`.
- `src/Soarscore.Domain/Competitions/Competition.Draw.cs:63-94`: the draw
  builds however many rounds the caller asks for (`roundCount`), and nothing
  at draw time compares it with `MinRounds`. So an organiser can draw below
  the minimum and is told only at the very end.
- `tools/Soarscore.SeedData/SeedNzREres2m.cs:110`:
  `Validity = new() { MinRounds = 4 }`, "NZ.7.9(f)(i) at least 4 rounds for an
  official contest". `MinRounds` is a `NumberOrParam`
  (`ClassDefinition.cs:121`), but this class gives a literal, so a competition
  cannot bind a lower value.
- The live case: competition `01a26dba-0e55-7ff8-a10d-76204e4f7be5` (NZ E-RES
  2M, 7 pilots, Rounds 1 to 3 all Complete, none annulled) is refused on
  Finalise.

### Why it matters to the UI

The organiser cannot reach D7 at all. The UI can only show the refusal. It
must not decide whether results below a minimum are acceptable (law 4 and the
domain vocabulary are SoarScore2's), so the rule and the record of the
exception have to come from the engine.

### Proposed shape (SoarScore2 to settle)

An optional field on the finalise command, for example `acceptBelowMinimum`
(or a `reason` string), that skips the validity check and records on the
`Finalised` event that the declaration was made below the minimum, and why.
The result then shows as declared, with that note beside it.

### Design questions

1. Should the exception be a flag, a required free-text reason (as rulings
   use), or both? The rulebook calls fewer than 4 rounds not an official
   contest, so the record should say so.
2. Should the check instead move to draw time (a warning or refusal when
   `roundCount < MinRounds`), as well as, or instead of, the override?
3. Should `finalise.notEnoughTasks` be overridable the same way?
4. Re-finalisation (`Competition.cs:1766-1781`): does the exception carry
   over, or must it be stated again?
5. Should the declared record and the result reads (`/competition-result`,
   `/competition`) expose the flag so viewers see "declared below the class
   minimum"?

### Acceptance

- Finalising a competition below `MinRounds` without the new field is still
  refused with `finalise.notEnoughRounds`, with the same message.
- With it, the command succeeds and the competition reads as finalised.
- The `Finalised` event and the competition read carry that it was declared
  below the minimum, and any reason given.
- Covered by tests for both `MinRounds` and `MinTasks`, and for
  re-finalisation.

## What shipped

SoarScore2 PR 53 (`814c17a`, deployed 2026-12-20; its story is
`kanban/completed/finalise-below-minimum-rounds.md` there):

- `/finalise-competition` takes an optional `belowMinimumReason`. A non-blank
  reason is the override, for both `MinRounds` and `MinTasks`. Without one the
  refusal is unchanged. With every minimum met, a non-blank reason is refused
  with `finalise.reasonNotNeeded`. Zero rounds flown is refused even with a
  reason. Re-finalising needs its own reason.
- `Finalisation` (on `/competition`) gains `belowMinimumReason` and
  `unmetMinima` (`{phaseOrdinal, minimum: MinRounds | MinTasks, required,
  achieved}`).
- `DrawPhase` and `PrescribeDraw` return the advisory
  `…roundsBelowClassMinimum` when fewer rounds are drawn than `MinRounds`.
