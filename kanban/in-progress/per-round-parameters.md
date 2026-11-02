# Story — Per-round class values (Organise)

**Status:** In progress · **Raised:** 2026-10-23 (deferred from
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

## Plan

Placement settled with the owner (2026-11-03): the class-values panel on the
setup page (`ParametersPanel.tsx`), not the draw's rounds.

- **WI-1 — Read model (done 2026-11-03: `roundParameterValues` in `parameters.ts`, unit-tested).** Per-round parameters with, for each drawn round, its
  value: round-scoped binding, else unscoped binding, else class default
  (`parameters.ts`). `ParameterBinding` already carries `phaseOrdinal` and
  `roundOrdinal`, so `/competition` supplies them. Unit-test the fallback order.
- **WI-2 — Bind (save path done 2026-11-03: `changedRoundValues` in `parameters.ts`, sent by `runSave` in `CompetitionSetupPage.tsx`; inputs come with WI-4, so the save is not yet exercised in the UI).** One `/bind-parameter` per round value the organiser
  changes, with `phaseOrdinal` and `roundOrdinal`, through the page's Save as
  the settings exception (law 5). Unchanged values send nothing.
- **WI-3 — Refusals (done 2026-11-03 for the wording and the frozen check).**
  Plain words for `roundScopeIncomplete`, `roundScopeNotPermitted`,
  `roundNotFound`, `notConsumedByTask`, `roundFrozen` and `roundInProgress`
  in `explainCommand.ts`. Checked against SoarScore2 `Competition.cs`
  (`ValidateRoundScope`, read-only, 2026-11-03): the engine also refuses with
  `roundInProgress` (flights already opened in the round), which the story
  first missed. `isRoundFrozen` in `parameters.ts` tells the page when a
  round's task-rounds have left `Drawn`, so WI-4 can disable that round's
  input (law 6). The other refusals need engine knowledge (whether a task
  uses the value, whether flights are open), so the page offers those inputs
  and shows the refusal against the row on Save rather than disabling them.
- **WI-4 — Panel and tests (done in code 2026-11-03).** The "chosen during
  the day" note is replaced by a `Chosen for each round` section in
  `ParametersPanel.tsx`: one input per PerRound parameter per drawn round,
  with a line saying where the value comes from (round, competition, class
  default, or none yet). A round whose task-rounds have left `Drawn` gets a
  disabled input (`isRoundFrozen`). Tests in `classParameters.test.tsx`
  cover the display, a round-scoped bind that sends nothing for unchanged
  rounds, and the disabled frozen round; the fake engine now stores
  round scope and refuses `roundNotFound`, `roundScopeNotPermitted` and
  `roundFrozen` as the engine does. Still to do: the 375 px browser check
  against a local engine with a drawn PerRound class, and the e2e journey
  if the story's End-to-end line asks for one.

Verified 2026-11-03 against a local engine rebuilt from SoarScore2 (cache
build, no SoarScore2 writes): `/competition` returns `phaseOrdinal` and
`roundOrdinal` on each binding, and the engine refused round-scoped binds
with `roundInProgress` (round with flights opened), `notConsumedByTask`
(task does not use the value) and `valueNotAllowed` (value outside the
class's allowed values). Two local test competitions now carry a round-scoped
or unscoped test bind.

Still open: the 375 px browser check of the round inputs, which needs a
persona sign-in in the dev app.
