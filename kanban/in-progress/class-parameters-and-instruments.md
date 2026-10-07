# Story — Class parameters and seed tapes (Organise)

**Status:** In progress · **Raised:** 2026-10-03 (split from
`competition-setup.md`)

## Blocking note (2026-10-06)

Parked on `blocked/ss_seed-tapes-read.md`: the owner set an MVP stance —
no tape authoring in the UI; setup picks from pre-defined seeded tapes and
new tapes are added out of band. Serving the seeds needs a small engine read
(handed over; the owner orchestrates from the SoarScore2 side). The interim
inline tape editor was fully reverted (nothing of it remains in the tree);
the club-wide library idea is recorded in `kanban/deferred-decisions.md`.

- **Parameters half: built, tested and wire-verified** (see Verification).
  Shippable as is.
- **Tapes half: awaits the seed read**, then a picker (seed list or
  distances only; later changes via correct-with-reason).
- Still owed before completing: the 375 px browser pass.

Unblock: engine serves the seeds → build the picker, browser-check, move to
`completed/`.


## Resumed 2026-10-06 — engine shipped `GET /tapes` + `GET /tape`

SoarScore2 `fc3dfcf` (`kanban/completed/ss_tape-catalogue-on-the-wire.md`):
read-only catalogue, `TapeView{key, displayName, unit, marks, offTapeReading}`,
keyed by file stem. Snapshot semantics hold: the UI copies a picked scale
into `/declare-instruments` field-for-field; the display name is used as the
declared instrument name (human-facing; audit reads the embedded scale).
`src/api/schema.d.ts` is generated against the local engine until the
deployed one serves the routes — CI's `api:check` (deployed) stays red till
then, same as the `/entry` precedent. Do not run plain `npm run api:check`
locally meanwhile: it rewinds the schema to the deployed shape.

## Scope agreed 2026-10-05, redirected 2026-10-06 (owner)

- Parameters bound at `CompetitionSetup` and `BeforeFlying` only.
- Tapes (MVP): setup picks from pre-defined seeded tapes, or distances
  only. No tape authoring in the UI; new tapes are added to the seed
  catalogue out of band. Blocked on `ss_seed-tapes-read.md`.
- Deferred: `PerRound` parameter UI (day's running) and the scorer form's
  `instrument` field (capture stays plain distances).

## What

The class-driven parts of setup. The UI renders them from the class
definition and never from the class name (law 4).

- **Parameters** (`/bind-parameter`). For each parameter the class declares:
  - its current binding, or else the class default;
  - an input by `kind` (`Number` with its `unit`, `Flag`), or a choice when
    the class gives `allowedValues`.
  - Bound at `CompetitionSetup` (these freeze at draw acceptance,
    `competition.parameter.frozen`) or `BeforeFlying` (these stay bindable).
    `PerRound` parameters (for example F3K working times) belong with the
    day's running.
  - `by` is filled from `/who-am-i`.
- **Tapes** (MVP, blocked): setup offers the seeded tapes, or distances
  only. One `/declare-instruments` with the picked seed's full definition;
  later changes go through `/correct-instrument-declaration` with a reason.
- **Readings on an instrument in the scorer's form.** Once instruments are
  declared, a landing can be captured as a mark on a named tape
  (`instrument` on `/capture-measurement` and `/amend-measurement`; refused
  `captureMeasurement.readingNotOnScale` off the tape's reading set).
  `score-capture.md` sends plain distances, with no instrument.

## Why it matters

16 of the 17 seeded classes declare parameters. Some have no default, so
scores can't resolve until they are bound. Clubs whose tapes differ from
the class's assumptions need instruments declared before landings score
correctly.

## Before starting

- Integrators guide §5, Phase A: binding points, the freeze rules, and
  instruments as a whole-set declaration.
- Read the class model in `src/api/schema.d.ts`: `Parameter`,
  `ParameterBindingPoint`, `MeasuredValue`, `DeclaredInstrument` and
  `ReadingScale`.
- **The draw waits on some of these.** A group-size parameter with no value
  refuses `/draw-phase` (`drawPhase.parameterUnbound`). `draw-review.md`
  explains that refusal and points here.

## Plan, as built

**Engine facts** (SoarScore2, read-only; full report from research subagent):
- `BindParameter{competitionRef, parameterName, value: MeasuredValue, by,
  phaseOrdinal?, roundOrdinal?}`. Unscoped binds pass neither ordinal.
  `by` is a self-declared CD name, non-empty required
  (`competition.parameter.byRequired`).
- Bind refusals: `competition.parameter.notDeclared`,
  `.kindMismatch`, `.valueNotAllowed` (exact `MeasuredValue` membership),
  `.frozen` (only `CompetitionSetup` + accepted draw), plus `roundScope*`
  (out of scope: no round-scoped UI sends them).
- `DeclareInstruments{competitionRef, instruments, by}`;
  `CorrectInstrumentDeclaration{…, reason, by}`. Whole-set replacement;
  empty set valid (distances only). Lifecycle: `alreadyDeclared`,
  `notDeclared`, `reasonRequired`, `competition.instruments.byRequired`.
- Per-item: `instrumentBlank`, `duplicateInstrument`, `metricBlank`,
  `metricNotDeclared` (against adopted tasks), `metricNotNumeric`, plus
  `tapeComposition.*` passthrough (monotone marks, unit match, no straddled
  band). First defect wins.
- Wire: `GET /competition` carries `adoptedRules.definition.parameters`,
  `parameterBindings[]` and `declaredInstruments`. Effective value =
  last binding wins, else class `defaultValue`.
- Real examples: F5K `nlh` (BeforeFlying, 60 in [60,70]);
  F5K `minPerGroup` (CompetitionSetup, no default — the draw waiter);
  F3K `workingTime.B` (PerRound — deferred); `carryPenalties` (Flag).

**Work items:**
- **WI-1, data** (`src/organise/queries.ts`): `useBindParameter`,
  `useTapes` (catalogue, cached like class definitions),
  `useDeclareInstruments`, `useCorrectInstrumentDeclaration`; commands
  re-read `keys.competition`. `explainCommand.ts`: plain words for the
  bind and declare/correct codes.
- **WI-2, parameters** (`src/organise/parameters.ts`,
  `ParametersPanel.tsx`): list `CompetitionSetup` + `BeforeFlying` params
  from the adopted definition; current binding else default else "Needs a
  value". Input by `kind`, or choice when `allowedValues` non-empty.
  One Save per parameter → one `/bind-parameter` (law 5). `by` from
  `usePerson().name`, free-text fallback. Setup params lock after accept
  with the frozen reason. `PerRound` params noted as day's-running, no inputs.
- **WI-3, seed-tape picker** (`TapesPanel.tsx`): current set or "distances
  only". Undeclared → pick a seeded tape (display names) or confirm
  distances only; declared → repick with a required reason. The scale is
  copied field-for-field; the metric is the class's landing-table metric
  (lookup-consumed Number; fixed text when one). No authoring anywhere.
- **WI-4, setup page**: parameters panel in the `CompetitionSetupPage`
  stack (picker joins it when built).
- **WI-5, tests**: fake-engine binding state + `/bind-parameter` with real
  codes; panel tests for bodies, defaults, frozen, refusals in plain words.
- **WI-6, verify**: `npm test`, `lint`, `build`, `api:check`; browser at
  375 px as Pete against the local engine.

## Verification

- **Tests:** `npm test` passes 142 (10 new in
  `src/organise/classParameters.test.tsx`): 5 for binds (body, defaults,
  PerRound note, frozen, frozen refusal), 5 for the picker (field-for-field
  copy body, distances-only body, repick needs a reason + correct body,
  `tapeComposition.*` refusal in plain words, no-landing-tables note).
  The fake serves a 2-tape catalogue and answers declare/correct with the
  engine's real codes.
- **Build:** `npm run build` passes, bundle check clean. Lint clean.
- **Wire, against a local engine at SoarScore2 `fc3dfcf` in `mock` mode:**
  `GET /tapes` lists the 4 pinned tapes; declaring the served Tape measure
  scale copied onto `landingDistance` → 200 and reads back on the record.
  Bind checks from the earlier pass still hold (`flyoffMinRounds=2` → 200,
  `=5` → `valueNotAllowed`, unknown name → `notDeclared`).
- **Drift:** schema generated from the local engine; CI `api:check`
  (deployed, 61 paths, no `/tapes`) is red until SoarScore2 deploys.
- **Not done here:** the 375 px browser pass as Pete (no browser in this
  session). Worth one before completing: bind, pick a seed tape,
  distances-only, repick with reason, frozen params after accepting a draw.
