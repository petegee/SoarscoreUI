# SS Story — Multi-task round draws (F3B)

**Status:** Completed 2026-10-09 — engine SoarScore2 `a148f53`, UI multi-task draws land here. · **Raised:** 2026-10-08 · **Engine observed at:** `master` @ `7907ee8` · **UI at:** `f68e7c3`

## What

Draw an F3B-style phase: `FixedSequence` with `tasksPerRound: 3`. Every round
flies three tasks (A Duration, B Distance, C Speed) and each round therefore
holds three task-rounds, not one.

Today the engine structurally refuses this with
`drawPhase.unsupportedRoundComposition`, and the UI stops the organiser on the
draw page with a "not yet supported" notice instead of sending the command.

## Why it matters

F3B is a core FAI class, not an edge case. An organiser creating an F3B
competition (e.g. local comp `01a11a76-…`, reported 2026-10-08) can enter the
field and bind class values but cannot draw, so the competition cannot proceed
to scoring at all. The current notice names the refusal code but offers no path
forward.

## Verified facts

Engine (`7907ee8`, read-only):

- `src/Soarscore.Domain/Competitions/Competition.cs:1561-1567`: `ResolveSchedule`
  returns `{codePrefix}.unsupportedRoundComposition` when
  `phaseDefinition.Rounds.TasksPerRound != 1`, with the message the UI reporter
  saw ("This phase schedules more than one task per round, which is not yet
  supported by the draw."). Comment cites
  `catalogue-choice-draws-plan.md`'s Out of scope and calls it "a real
  algorithmic gap".
- `Competition.cs:1572-1591`: a second `unsupportedRoundComposition` for
  `FixedSequence` with `tasksPerRound: 1` but `Tasks.Length != 1` ("the draw
  has no rule for choosing within it"). No corpus class is in this state.
- `Competition.cs:1506-1528`: `ResolveSchedule` is shared by `DrawPhase` and
  `PrescribeDraw` (prefix parameterised), so both commands refuse multi-task
  phases identically.
- `Competition.cs:1468-1500`: the emit builds exactly one `TaskRound` per
  `Round` (`TaskRounds = [ single ]`, `TaskRef = resolvedTaskRefs[roundIndex]`).
  Multi-task output has nowhere to go in this shape.
- `src/Soarscore.Domain/Competitions/Competition.cs:392-409`: `TaskRound` and
  `Round { Ordinal, TaskRounds }` — the model already holds N task-rounds per
  round; only the draw never fills more than one.
- `src/Soarscore.Domain/PublishedClassDefinition/ClassDefinition.cs:104-115`:
  `RoundComposition { Kind = FixedSequence, TasksPerRound = 1,
  RequireDistinctTaskPerRound, MaxRounds? }` — `TasksPerRound` defaults to 1.
- `src/Soarscore.Domain/Competitions/PhaseDraw.cs:13-60`: `BuildGroups`
  returns one partition of the field per round (group count/sizes from
  `minPerGroup`, membership minimising repeat pairings). It has no task
  dimension — one grouping per round, not per task-round.
- `tools/Soarscore.SeedData/json/20-f3b.json:70-98`: the seeded F3B class —
  `rounds: { kind: FixedSequence, tasksPerRound: 3 }`, tasks `A` Duration, `B`
  Distance, `C` Speed.
- `kanban/deferred-decisions.md` (Draw section): "Multi-task rounds (F3B)…
  structurally rejected … A different problem from catalogue choice, refused
  at the same single check."
- `kanban/completed/catalogue-choice-draws-plan.md:123-124` Out of scope:
  "Multi-task rounds (F3B) — a third, separate deferral; this thread keeps
  refusing it, with a narrower and clearer failure code."
- `src/Soarscore.Api/Commands/Commands.cs:37-38`: `/draw-phase` and
  `/prescribe-draw` mapped commands (`DrawPhase`, `PrescribeDraw` records
  in `Soarscore.Domain`).

UI (this repo, at `f68e7c3`):

- `src/organise/draw.ts:23-55`: `drawShape` reads `tasksPerRound ?? 1` and
  flags `unsupported: 'multiTask' | 'fixedChoice' | null` (multi-task, or
  fixed-sequence with several tasks).
- `src/organise/MakeDrawForm.tsx:34-47`: unsupported phases render a yellow
  "The draw doesn't support this phase yet" notice and send no command.
- `src/organise/explainCommand.ts:37-38`: `drawPhase.unsupportedRoundComposition`
  maps to `error.detail` (both engine variants share the code, details differ).
- `src/api/schema.d.ts:6851-6858`: `RoundComposition { kind?, tasksPerRound?,
  requireDistinctTaskPerRound?, maxRounds? }`, generated — never hand-edit.
- `src/test/fakeEngine.ts:156,925-941`: fake mirrors both refusals with the
  engine's codes/messages; `src/organise/draw.test.tsx:115-152` covers both
  notices with zero commands sent.

## Blocking note

Blocks any F3B (or future multi-task) competition from being drawn, in the UI
or by any client: the refusal is in the domain, before group shaping. Does not
block single-task classes (F5J, F3K catalogue, F5K). The UI's interim notice is
deliberate — do not work around it by sending the command anyway.

Parks (UI-side, all small once the engine ships):

- `drawShape`/`MakeDrawForm`: drop the `multiTask` guard, show the 3-tasks-per-round
  shape (exact copy depends on the shipped wire shape).
- `fakeEngine.drawPhase` + `draw.test.tsx`: follow the real engine.
- Draw review/matrix/diagnostics and setup-page copy, if the shipped shape
  changes what a "group" means per task-round.

## Hand-over to SoarScore2

Standalone section for an agent working in SoarScore2. Paths below are
relative to the SoarScore2 repo root. Re-verify `path:line` before acting
(observed at `7907ee8`).

### What

Support drawing a phase whose rounds schedule more than one task
(`RoundComposition.TasksPerRound > 1`, today only F3B with 3) through
`/draw-phase` — and, by the shared `ResolveSchedule`, `/prescribe-draw`.
Remove or narrow the two `unsupportedRoundComposition` refusals in
`Competition.cs:1561-1591` once the schedule they guard exists.

### Verified facts (observed at `7907ee8`)

- Refusals: `src/Soarscore.Domain/Competitions/Competition.cs:1561-1567`
  (multi-task) and `:1572-1591` (fixed-sequence, several tasks).
- Shared validation: `Competition.cs:1506-1528` (`ResolveSchedule`, prefix
  parameterised over `drawPhase` / `prescribeDraw`).
- Emit (single task-round per round):
  `Competition.cs:1468-1500` (`TaskRounds = [ new TaskRound { … TaskRef =
  resolvedTaskRefs[roundIndex] } ]`).
- Model already N-per-round: `Competition.cs:392-409` (`Round.TaskRounds`,
  `IsCompleteOrAnnulled`/`IsFullyFlown` quantify over all).
- Grouping algorithm (no task dimension):
  `src/Soarscore.Domain/Competitions/PhaseDraw.cs:13-118` (`BuildGroups`
  → one partition per round; `GroupSizes(fieldSize, groupCount)`).
- Definition: `src/Soarscore.Domain/PublishedClassDefinition/ClassDefinition.cs:104-115`
  (`TasksPerRound` default 1); F3B instance
  `tools/Soarscore.SeedData/json/20-f3b.json:70-98` (`FixedSequence`,
  `tasksPerRound: 3`, tasks A/B/C).
- Deferral record: `kanban/deferred-decisions.md` Draw section;
  `kanban/completed/catalogue-choice-draws-plan.md:123-126`.
- Commands: `src/Soarscore.Api/Commands/Commands.cs:37-38`.

### Why it matters to the UI

The UI reads the class definition generically (law 4 — never branches per
class) and drives the draw from `RoundComposition` + `tasks`. With no
engine support it can only refuse upfront, which strands every F3B comp
before scoring. The UI needs a drawable multi-task phase and a stable wire
shape it can render (rounds × task-rounds × groups) without class-specific
code.

### Proposed shape (SoarScore2 to settle)

- Input: no new knobs proposed. F3B is `FixedSequence`, so `taskRefs` stays
  absent/refused; the round's tasks are the definition's tasks in order
  (A, B, C). Confirm, or state the ordering rule if it is not definition
  order.
- Output: each `Round` carries `tasksPerRound` `TaskRound`s (ordinals 1..3,
  `TaskRef` A/B/C). Open design: do the three task-rounds share one grouping
  (same groups fly A, then B, then C) or get independent groupings? The
  rulebook reading and the fairness objective differ materially between the
  two — needs an owner/rules decision, not a UI preference.
- Group sizing/fairness: confirm how `minPerGroup` resolution,
  `targetGroupSize` shaping, `SHOULD`-level warnings, protection pairs and
  the pair-meeting matrix extend across task-rounds (per task-round
  groupings, or per round with shared groups?). `/draw-matrix` and
  `/draw-diagnostics` shapes may need the task-round dimension.
- `PrescribeDraw`: same `Round × TaskRound × groups` shape or an explicit
  decision that prescription stays single-task.
- Codes: keep `unsupportedRoundComposition` for any composition still
  unsupported after this lands, with distinct `detail` per case as today.

### Design questions

1. Shared vs independent groups across a round's task-rounds (rules call)?
2. Pair-meeting fairness: counted per group co-occurrence regardless of task,
   or per task-round? Protection budget per round or per task-round?
3. `targetGroupSize` / warnings: per round or per task-round? Warning codes
   the UI branches on (`*.groupBelowClassMinimum`, `*.fieldTooSmall`,
   `*.operationalGroups`, `*.targetGroupSizeTooLarge`) — new codes or
   suffixed per task-round?
4. `GET /competition` round/task-round ordinals and `DrawWarning` messages
   for multi-task rounds — anything the UI's generic renderers
   (`DrawReview`, matrix, `TaskRoundPage`, results) cannot already handle?
5. Scoring/validity/drops already handle 3-task rounds (drops `ByTask` exist
   in the F3B seed) — confirm nothing else refuses `tasksPerRound > 1`
   downstream of the draw (capture, completion, finalise).
6. Flyoff interplay: out of scope (flyoff draws are separately deferred) —
   confirm this stays preliminary-phase only.

### Acceptance

- [ ] `/draw-phase` draws an F3B (`tasksPerRound: 3`) phase: N rounds × 3
  task-rounds with the decided grouping, group-size rules, warnings and
  refusal codes preserved per the design answers above.
- [ ] `/prescribe-draw` position recorded (supported with the same shape, or
  explicitly still refused with the existing code).
- [ ] Decision on shared vs independent groups recorded with its rules basis.
- [ ] OpenAPI regenerates; `Round`/`TaskRound`/`DrawWarning` wire shape
  documented for the UI's generic renderers.
- [ ] Existing single-task draws unchanged (steel thread + catalogue suites
  green).

## SoarscoreUI's part as it lands

- Regenerate (`npm run api:generate`) and fix what `tsc` flags.
- `draw.ts`: drop/adjust the `multiTask` guard; keep `fixedChoice` only if
  that refusal survives.
- `MakeDrawForm`: render the multi-task shape (e.g. "Every round flies
  Duration, Distance, Speed") and send the decided input.
- `fakeEngine` + `draw.test.tsx`: mirror the real engine, add multi-task
  draw + review tests.
- Check `DrawReview`, draw matrix/diagnostics, `TaskRoundPage` and results
  render N task-rounds per round without class-specific code; file
  follow-on stories for anything that needs more.

## Acceptance (this story)

- [x] Engine ships multi-task draws per its acceptance above; commit recorded here: SoarScore2 `a148f53` (on `master`, pushed to `Soarscore2` remote 2026-10-09).
- [x] UI guard lifted for the shipped compositions; F3B draws end-to-end locally (verified 2026-10-09 against local engine rebuilt at `a148f53`: 2-round draw on 12 pilots gives A [6,6], B [3,3,3,3], C [12]; prescribe `taskRounds` arm round-trips; matrix 66 pairs; refusals match the handover codes/details).
- [x] `npm run lint`, `npm run build`, `npm test` green (2026-10-09: lint 0, build ok, 229 tests / 17 files).

## UI completion record (2026-10-09, sub-agents per WI)

- WI-1 schema: `npm run api:generate` vs deployed engine; `PrescribedRound.taskRounds?: null | PrescribedTaskRound[]` + new `PrescribedTaskRound { groups }` (+4 lines in `src/api/schema.d.ts`, generated); `tsc -b` clean, no drift fixes.
- WI-2 `src/organise/draw.ts`: `DrawShape.unsupported` narrowed to `'fixedChoice' | null`; guard is now `(chooseTasks && tasksPerRound !== 1) || (!chooseTasks && tasks.length !== tasksPerRound)` — fixed-sequence F3B (3 tasks, `tasksPerRound: 3`) draws; catalogue+multi-task and count mismatches stay refused.
- WI-3 `src/organise/MakeDrawForm.tsx`: unsupported notice keeps fixedChoice copy only; fixed-sequence line renders "Every round flies Duration, Distance, Speed." for any task count; `taskRefs` still sent only when `chooseTasks`, so F3B sends none.
- WI-4 `src/test/fakeEngine.ts` + `src/organise/draw.test.tsx`: fake mirrors `a148f53` (F3B draws N task-rounds in definition order with independent groupings, `taskSelectionNotPermitted` + narrowed `unsupportedRoundComposition`, per-task-round warning names, matrix counts once per task-round, diagnostics `taskRoundOrdinal`); `FakePhase.rounds` gained optional `taskRounds` via a normaliser so old single-task fixtures pass unchanged. Tests: multi-task draw sends rounds-only POST and reviews 6 task-round accordions with independent groupings; stored-draw review asserts per-task-round matrix counting + a `taskRoundOrdinal: 2` violation.
- WI-5 generic-renderer audit: `DrawReview` groups, matrix, warnings, `TaskRoundPage`, `capture.ts`, score/results homes all loop `taskRounds` generically — OK, no class branching. One gap filed as `kanban/backlog/draw-diagnostics-task-round.md` (violation line drops `taskRoundOrdinal`; fake hardcodes 1).
- WI-6 `src/organise/explainCommand.ts`: added `drawPhase.taskSelectionNotPermitted`, `prescribeDraw.taskRoundsRequired`, `prescribeDraw.taskRoundsNotPermitted`, `prescribeDraw.taskRoundCountMismatch` entries; `unsupportedRoundComposition` unchanged.

## Engine hand-over — shipped (SoarScore2 `a148f53`, 2026-10-09)

The engine side is done. The blocker in the sections above is cleared. The
UI work below is not started. Decisions, the e2e run and the full story are in
SoarScore2 `kanban/completed/ss_multi-task-round-draws.md` and the captured
requests in SoarScore2 `docs/verification/multi-task-draw-e2e.http`.

### What the engine now does

- `POST /draw-phase` on a phase with `tasksPerRound > 1` (F3B today) draws every
  round with one task-round per definition task, in definition order (A, B, C).
  `taskRefs` stays absent or `[]`; a non-empty `taskRefs` is refused with
  `drawPhase.taskSelectionNotPermitted`.
- Each task-round has its own independent grouping. Group count is
  `max(1, field / minPerGroup[task])`, so for F3B with 12 pilots: A 2 groups of 6,
  B 4 groups of 3, C 1 group of 12 (confirmed in the captured run).
- `POST /prescribe-draw` accepts a new optional arm per round, `taskRounds`:
  `[{ "groups": [...] }, ...]`, one entry per task-round in definition order. The
  round-level `groups` must be `[]` when `taskRounds` is used, and `taskRef` must
  be omitted. Old `{taskRef, groups}` payloads are unchanged for single-task
  phases.
- `target group size` (`targetGroupSize`) and SHOULD-level warnings apply per
  task-round. Warning codes are unchanged. The message names the task-round,
  e.g. `Round 2, task-round 2 ('B'): …`. There are no suffixed codes.
- `GET /competition` returns `Round.taskRounds` with three entries per round,
  each with `ordinal`, `taskRef` and `groups`. The phase warnings list is
  unchanged.

### Wire shape for the generic renderers

`Round × TaskRound × groups`, always. A single-task phase is simply one task-round
per round, so a renderer that loops over `taskRounds` already handles both shapes.
Do not branch on the class.

Captured `GET /competition` for an F3B draw (abbreviated):

    round 1: task-round 1 'A' groups=[6, 6]
             task-round 2 'B' groups=[3, 3, 3, 3]
             task-round 3 'C' groups=[12]

### Codes the UI must handle (new or changed)

| Code | When | Suggested UX |
|---|---|---|
| `drawPhase.taskSelectionNotPermitted` | any non-empty `taskRefs` on a fixed-sequence phase (F3B) | Hide the task picker for fixed-sequence phases; if seen, show as input error. |
| `drawPhase.unsupportedRoundComposition` | `TasksPerRound > 1` combined with catalogue choice, or `Tasks.Length ≠ TasksPerRound` | Keep the notice, but its `detail` now names the specific case. F3B itself no longer triggers it. |
| `prescribeDraw.taskRoundsRequired` | a multi-task phase given a round with no `taskRounds` | Prompt for per-task-round groups. |
| `prescribeDraw.taskRoundsNotPermitted` | `taskRounds` on a single-task phase, both `groups` and `taskRounds` supplied, or a `taskRef` on a multi-task round | Input error; send one arm only. |
| `prescribeDraw.taskRoundCountMismatch` | `taskRounds` supplied with the wrong count (Groups empty) | "This class flies N tasks per round". |

Captured responses from the run (exact, abbreviated):

- Draw naming tasks on F3B: 400 `drawPhase.taskSelectionNotPermitted`, detail "This phase's rounds follow a fixed sequence; the class leaves no task choice to make."
- Prescribe two task-rounds where F3B flies three: 400 `prescribeDraw.taskRoundCountMismatch`, detail "Round 1: this phase flies 3 tasks per round; 2 task-round(s) were supplied."
- Prescribe with both `groups` and `taskRounds` in one round: 400 `prescribeDraw.taskRoundsNotPermitted`, detail "Round 1: supply either Groups or TaskRounds, not both."

### Matrix and diagnostics

- `GET /draw-matrix` counts a co-location once per task-round. A pair that meets
  in all three of F3B's task-rounds in one round counts three meetings. This is
  deliberate: each task-round is a separate co-location. The per-task-round
  `groups` view explains the count. Stats (min, max, mean, MAD) use the same
  counts. Do not add task-round filtering on the UI side to "correct" this.
- `GET /draw-diagnostics` reports one protection violation per co-located
  task-round, with that task-round's ordinal.

### Deliberately not modelled

- Task C starting order (inverted ranking, or Task A's order reused). The draw
  emits group membership only. The UI must not infer a flying sequence from
  group order. A later story would add it if a CD needs it.
- Shared grouping across a round's task-rounds. Rejected, see the engine story's
  Recommendation. A CD requirement for identical groups would be a new story.

### Work for SoarscoreUI (this story, unchanged scope)

1. `npm run api:generate` against the new engine; fix what `tsc` flags. The
   generated `RoundComposition`, `PrescribedRound.taskRounds` and
   `PrescribedTaskRound` types are new.
2. `src/organise/draw.ts` `drawShape`: remove the `multiTask` guard. Keep
   `fixedChoice` only if the engine still refuses that combination.
3. `MakeDrawForm.tsx`: render the three-task shape (for example "Every round flies
   Duration, Distance, Speed") and send no `taskRefs` for fixed-sequence phases.
4. `fakeEngine` and `draw.test.tsx`: mirror the real engine behaviour above.
5. Check the draw review, the draw matrix, the diagnostics, `TaskRoundPage` and
   results render N task-rounds per round without class-specific code. File
   follow-on stories for anything that needs more.
6. Known UI-side notes: `explainCommand.ts` maps
   `drawPhase.unsupportedRoundComposition` to `error.detail`; the new codes above
   need explaining entries too.

Acceptance for the UI side: `npm run lint`, `npm run build` and `npm test` green,
and an F3B competition drawn, prescribed and reviewed end to end locally.
