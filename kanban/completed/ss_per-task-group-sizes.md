# SS Story — Per-task-round group sizes for multi-task draws (F3B)

**Status:** Completed 2026-10-10 — engine SoarScore2 `00e4cff`, UI per-task inputs land here. · **Raised:** 2026-10-09 · **Engine observed at:** `master` @ `a148f53` · **UI at:** `kanban/completed/ss_multi-task-round-draws.md`

## What

Let an F3B draw shape each task-round's groups independently. NZ practice
(owner, 2026-10-09): Speed flies as one group (largest), Duration in 4s–5s,
Distance in 2s–3s. Today the engine accepts one `targetGroupSize` for the
whole draw and applies it to every task-round, so an organiser cannot ask for
Distance 3 while leaving Speed whole-field: typing 3 is SHALL-refused on
Speed (min 8), and typing 6 silently reshapes Distance upward.

## Why it matters

F3B is drawable since `a148f53`, but only blank (class minima) or a single
compromise size. A CD running NZ F3B shapes by task — the rulebook minima
differ per task precisely so the draws differ. Without per-task sizes the
organiser's choice is refuse-or-distort on at least one task every time they
touch the knob.

## Verified facts

Engine (`a148f53`, read-only):

- `src/Soarscore.Application/Commands/Competitions/DrawPhase.cs:30`:
  `record DrawPhase(CompetitionId, Rounds, TaskRefs?, TargetGroupSize?)` —
  one optional size for the whole draw.
- `src/Soarscore.Domain/Competitions/Competition.cs:1277-1300` (`DrawPhase`
  handler): passes the single `targetGroupSize` into `ResolveSchedule` and
  `PhaseDraw.BuildGroups`.
- `Competition.cs:1628-1880` (`ResolveSchedule`): resolves `minPerGroup`
  per task-round (`minPerGroupByTaskRound`, `:1746-1749`, loop `:1751-1790`)
  but the organiser override is the same `targetGroupSize` on every
  iteration (`:1769`, `:1811-1851`), with per-task-round warnings/refusals
  reusing the unchanged codes.
- `src/Soarscore.Domain/Competitions/PhaseDraw.cs:51-98` (`BuildGroups`):
  one entry of `minPerGroupByRound` per task-round
  (index `roundIndex * tasksPerRound + taskIndex`, `:46-47`), each shaped
  independently — the machinery for per-task sizes already exists; only the
  input is scalar.
- `tools/Soarscore.SeedData/json/20-f3b.json`: A Duration `minPerGroup: 5`
  (`:156-159`), B Distance `minPerGroup: 3` (`:343-346`), C Speed
  `minPerGroup: 8` (`:413-416`) — matches the owner's NZ reading (speed
  largest, distance smallest).
- Commands wiring: `src/Soarscore.Api/Commands/Commands.cs:37` maps
  `/draw-phase`; OpenAPI `DrawPhase` carries a single
  `targetGroupSize` (null/integer).
- `POST /prescribe-draw` already takes per-task-round groups
  (`taskRounds: [{groups}]`), so a CD can hand-shape per task today —
  generation is the gap, not prescription.

UI (this repo):

- `src/organise/draw.ts` `groupSizeInfo`: collapses the class minima to
  `max()` for validation/prefill (F3B → 8) and now also returns
  `perTask[]` (this story's part 1, landed).
- `src/organise/MakeDrawForm.tsx`: shows the per-task minima and per-task
  shapes, and states the single typed size applies to every task-round
  (part 1, landed). The input still sends one `targetGroupSize`
  (`src/organise/queries.ts` `useDrawPhase`).
- `src/test/fakeEngine.ts` `drawPhase`: applies one target to every
  task-round with per-task-round warnings, mirroring the engine.

## Blocking note

Blank F3B draws are correct per task (12 pilots → A [6,6], B [3,3,3,3],
C [12]); nothing here blocks drawing. What is blocked is *shaping* per
task. Do not work around it by sending the command repeatedly — one Draw
sends one `/draw-phase` (law 5).

## UI part 1 as it lands (this story, done)

- `draw.ts`: `GroupSizeInfo.perTask[]` (`{code, name, minimum, enforcement,
  paramName}`), resolved per task from literals/bound params.
- `MakeDrawForm.tsx`: multi-task hint reads e.g. "Class minima Duration 5,
  Distance 3, Speed 8. One size applies to every task-round and must satisfy
  each task's minimum." Blank previews one shape per task; a typed size
  previews what it draws on each task and flags SHALL breaches per task
  ("below the Speed minimum (8); the engine will refuse it") vs SHOULD
  warnings.
- `draw.test.tsx`: multi-task minima test (prefill = highest minimum,
  per-task blank shapes, per-task breach flag).

## Hand-over to SoarScore2

Standalone section for an agent working in SoarScore2. Paths below are
relative to the SoarScore2 repo root. Re-verify `path:line` before acting
(observed at `a148f53`).

### What

Accept per-task-round group shaping on `/draw-phase` for phases with
`TasksPerRound > 1`, so each of F3B's task-rounds (A Duration, B Distance,
C Speed) can be shaped from its own size while keeping the single-size
form working as today.

### Verified facts (observed at `a148f53`)

- Input: `src/Soarscore.Application/Commands/Competitions/DrawPhase.cs:30`
  — `TargetGroupSize` is a single `int?` for the whole draw.
- Application: `src/Soarscore.Domain/Competitions/Competition.cs:1277-1300`
  threads it into `ResolveSchedule`; `ResolveSchedule` at `:1628-1880`
  applies the same value on every task-round iteration (`:1769`,
  `:1811-1851`).
- Shaping core already per-task-round:
  `src/Soarscore.Domain/Competitions/PhaseDraw.cs:51-98`, index
  `roundIndex * tasksPerRound + taskIndex` (`:46-47`).
- Class data: `tools/Soarscore.SeedData/json/20-f3b.json` — A min 5
  (`:156-159`), B min 3 (`:343-346`), C min 8 (`:413-416`).
- Wiring: `src/Soarscore.Api/Commands/Commands.cs:37`; OpenAPI `DrawPhase`
  has one `targetGroupSize`.
- Precedent: `/prescribe-draw` already models per-task-round groups
  (`taskRounds`), and warnings already name the task-round
  (`Round R, task-round T ('X')`) with unchanged codes.

### Why it matters to the UI

The UI reads the class definition generically (law 4) and drives the draw
from `RoundComposition` + `tasks`. NZ F3B practice (owner 2026-10-09) shapes
by task — Speed whole-field, Duration 4–5, Distance 2–3. With a scalar knob
the UI can only show the compromise honestly (landed in part 1); it cannot
offer the control CDs need without class-specific hacks. The UI needs a
stable wire shape for per-task sizes it can render generically.

### Proposed shape (SoarScore2 to settle)

- Input, one of (engine to choose):
  - (a) `targetGroupSizes: int?[]` parallel to the resolved task-rounds
    (round-major, `roundIndex * tasksPerRound + taskIndex`, mirroring
    `minPerGroupByTaskRound`); `null` entries fall back to that
    task-round's class minimum. `targetGroupSize` stays as today and is
    refused when combined with `targetGroupSizes`.
  - (b) `targetGroupSizeByTask: { taskRef, size }[]` in definition order.
- Semantics: per-task-round SHALL/SHOULD handling and warning codes
  unchanged, evaluated against that task-round's size. A size below a
  SHALL minimum refuses the whole draw (atomic, as today) naming the
  task-round; SHOULD warns per task-round.
- Single-task phases: unchanged; scalar `targetGroupSize` keeps working,
  including on multi-task phases as "apply to all" shorthand (or refuse —
  state it).
- OpenAPI regenerates; document which arm the UI should send.

### Design questions

1. Array-parallel vs map shape for the new input — and its refusal codes
   when both arms are supplied, lengths mismatch, or an entry is `< 2`?
2. Does `targetGroupSize` remain as shorthand on multi-task phases, or is
   it refused there once the per-task arm exists?
3. Anything in `/draw-matrix` or `/draw-diagnostics` that needs to change?
   (Expectation: no — groupings are already per task-round.)
4. Flyoff interplay: out of scope (flyoff draws separately deferred) —
   confirm preliminary-phase only.

### Acceptance

- [ ] `/draw-phase` accepts per-task-round sizes on an F3B
  (`tasksPerRound: 3`) phase: e.g. Distance 3 + Speed blank/whole-field
  draws B in 2s–3s while C stays one group, with per-task-round warnings
  and refusal codes preserved per the design answers above.
- [ ] Scalar `targetGroupSize` position recorded (still applies-to-all, or
  refused on multi-task with a stated code).
- [ ] OpenAPI regenerates; new input wire shape documented for the UI's
  generic renderers.
- [ ] Existing single-task draws unchanged (steel thread + catalogue suites
  green).

## SoarscoreUI's part as it lands

- Render one size input per task (generic over `tasks`, no class branches),
  sending the decided arm; keep the scalar path working per the recorded
  position.
- `fakeEngine` + `draw.test.tsx`: mirror the real engine, including
  mismatched-length and `< 2` refusals.
- `npm run lint`, `npm run build`, `npm test` green.

## Acceptance (this story)

- [x] UI part 1 landed: per-task minima display + honest single-knob copy.
- [x] Engine ships per-task-round sizes per its acceptance above.
- [x] UI per-task inputs land end-to-end locally (verified 2026-10-10 against local engine rebuilt at `00e4cff`: `[null,3,null]` → A [6,6], B [3,3,3,3], C [12]; R=2 `[null,3,null,null,4,null]` → round-2 B [4,4,4]; both-arms / count-mismatch / entry-invalid / SHALL-breach refusals match the handover codes; matrix 66 pairs, diagnostics clean).
- [x] `npm run lint`, `npm run build`, `npm test` green (2026-10-10: 231 tests).

## UI completion record — part 2 (2026-10-10)

- Schema: `npm run api:generate` vs local engine; `DrawPhase.targetGroupSizes?: null | (null | number)[]` (+1 line; also picked up `PrescribedRound.taskRounds` + `PrescribedTaskRound` still missing locally, +4 lines). `tsc -b` clean.
- `src/organise/queries.ts` `useDrawPhase`: accepts `targetGroupSizes?: (number | null)[]`, omitted when undefined (omitted ≡ today's behaviour; `null` entries ≡ class minimum).
- `src/organise/MakeDrawForm.tsx`: multi-task phases render one `Group size — <task>` input per definition task (generic, broadcast across rounds — round-varying arrays stay engine-capable via prescription), prefilled from each task's own minimum, blank = class minimum. Submit sends one round-major `targetGroupSizes` array, omitted when all blank; scalar `targetGroupSize` never sent alongside (both-arms impossible from the UI). Preview shows one shape per task from its own input and flags SHALL breaches per task. Single-task path byte-identical.
- `src/organise/explainCommand.ts`: added `drawPhase.targetGroupSizesAndSizeBothSupplied`, `drawPhase.targetGroupSizesCountMismatch`, `drawPhase.targetGroupSizesEntryInvalid`.
- `src/test/fakeEngine.ts` `drawPhase`: mirrors `00e4cff` (both-arms / count-mismatch / entry-invalid refusals, per-k effective sizes, per-task-round warnings, round-varying plans). Scalar path behaviour unchanged.
- `draw.test.tsx`: per-task sizing test sends `[null,2,null,null,2,null]` for 2 rounds (broadcast proof); breach test names Speed and surfaces the engine refusal; blank-omitted path covered by the multi-task draw test.
- Follow-on still open: `kanban/backlog/draw-diagnostics-task-round.md` (untouched).

## Engine hand-over — SHIPPED 2026-10-09 (SoarScore2 `00e4cff`)

Engine story: SoarScore2 `kanban/completed/per-task-group-sizes.md`
(commits `c350f4d` → `00e4cff`). All engine acceptance bullets green;
suites green both stores (Domain 1022, Application 546, Architecture 19,
Acceptance 229). Decision recorded: **arm (a), flat parallel array** —
arm (b) rejected (would need task-code validation + broadcast rule).

### Wire shape the UI sends (`POST /draw-phase`)

- New optional field **`targetGroupSizes`**: `null` (or omitted — both mean
  today's behaviour) or an array of nullable ints, **one entry per resolved
  task-round, round-major** (`roundIndex * tasksPerRound + taskIndex`).
  A `null` entry falls back to that task-round's class minimum.
- Length MUST equal `rounds × tasksPerRound` (e.g. 1-round F3B → 3 entries
  `[A, B, C]` = `[Duration, Distance, Speed]`; 2-round F3B → 6).
- Scalar `targetGroupSize` **stays as apply-to-all shorthand**, including on
  multi-task phases. Supplying **both** arms is refused.
- OpenAPI: runtime-generated (`MapOpenApi()` — no checked-in spec); confirm
  `targetGroupSizes` (null/array-of-nullable-int32) in `/openapi/v1.json`
  from the running build.

### Refusal codes (`drawPhase.*`, whole draw atomic as today)

- Both arms supplied → `drawPhase.targetGroupSizesAndSizeBothSupplied`.
- Wrong length → `drawPhase.targetGroupSizesCountMismatch` (names expected
  vs actual).
- Non-null entry `< 2` → `drawPhase.targetGroupSizesEntryInvalid`, naming
  the task-round label, e.g. `Round 1, task-round 2 ('B')`.
- Per-task-round SHALL/SHOULD handling and existing warning codes unchanged,
  evaluated against that task-round's effective size: below a SHALL minimum
  refuses the whole draw naming the task-round; below a SHOULD minimum draws
  with a per-task-round warning.

### Verified oracles (mirror in `fakeEngine` + `draw.test.tsx`)

- Blank 12-pilot F3B → A [6,6], B [3,3,3,3], C [12].
- `[null, 3, null]` → same shape (B 3 = class min).
- R=2 sizes `[null, 3, null, null, 4, null]` → round 1 B [3,3,3,3],
  round 2 B [4,4,4] (pins round-major order — a by-task broadcast misread
  fails this).
- Scalar 8 → every task-round one group of 12.
- SHALL breach (e.g. C 3, min 8) → atomic refusal naming
  `Round 1, task-round 3 ('C')`.
- Single-task phases unchanged.

### `fakeEngine` deserialisation pitfalls (from engine `DrawPhaseJsonTests`)

- Omitted field and explicit `null` are identical (scalar path).
- `[null]` on a 1-round single-task phase is a *supplied* one-element list,
  NOT omitted; `[]` is supplied-empty and hits the count check.
- Send `undefined` (omit the key) for "today's behaviour"; `null` entries
  inside the array mean "class minimum for that task-round".
