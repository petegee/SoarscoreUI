# Story — Class parameters and seed tapes (Organise)

**Status:** In progress — reviewed and browser-checked 2026-10-23, ready to
complete on the owner's sign-off · **Raised:** 2026-10-03 (split from
`competition-setup.md`)

## State on 2026-10-23

Nothing blocks this story. The notes below from 2026-10-06 are history: the
seed read landed the same day (`completed/ss_seed-tapes-read.md`, SoarScore2
`fc3dfcf`), and the picker was built on it.

- **Built and in the tree:**
  - parameters (`ParametersPanel.tsx`, `parameters.ts`) and the seed-tape
    picker (`TapesPanel.tsx`, `tapes.ts`, `useTapes`);
  - since `e15ae67` (2026-10-07) both are drafts saved by the setup page's
    one Save (`CompetitionSetupPage.tsx`), which sends one command per changed
    setting (`/bind-parameter`, `/declare-instruments` or
    `/correct-instrument-declaration`). The per-panel Save and mutation
    hooks in WI-1/WI-2 below gave way to it;
  - `src/organise/classParameters.test.tsx`, 22 tests.
- **The schema is no longer local-only.** `schema.d.ts` carries `/tapes` and
  `/tape` from the deployed engine (regenerated in `66cd44b`, 2026-10-22), so
  the drift warning under "Resumed" no longer applies.
- **375 px browser check: done 2026-10-23** (see Verification). It found one
  bug, fixed with a test.
- **Left before completing:** the owner's sign-off. The review, the
  deferrals and a second browser check were done later the same day (see
  "Review (2026-10-23)" and Verification). The owner ruled on the tape lock
  the same day, and settled the law 5 finding by amending law 5 (settings
  exception, CLAUDE.md and LADR-0001).

## Blocking note (2026-10-06, superseded)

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


## Resumed 2026-10-06 — engine shipped `GET /tapes` + `GET /tape` (superseded)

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
  `instrument` field (capture stays plain distances). Where each went is
  under "Review (2026-10-23)", "Deferrals".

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
- **375 px browser check, 2026-10-23**, as Pete against the running local
  engine (build of 2026-10-21) and the dev UI. Interacted at desktop size,
  checked layout at 375 px:
  - "Winter series" (F5J, being set up): bound `flyoffMinRounds` to 2 (one
    `/bind-parameter`, 200, "Saved."); picked the NZ F3J side tape (one
    `/declare-instruments`, 200); repicked ALES M 10 m: Save without a reason
    sent nothing, and with one sent one `/correct-instrument-declaration`
    (200). Distances only was drafted, shown and discarded unsaved.
  - "EventHisttory1" (F3J, draw accepted): every class value and the tapes
    say they can no longer be changed.
  - At 375 px, Class values and Landing tapes (with the reason field) fit
    with no sideways scroll.
  - **Bug found and fixed:** after a tape save, the pick and its reason
    stayed as drafts, so the page stayed unsaved and a second Save would
    re-send the correction with the old reason. `CompetitionSetupPage.tsx`
    now clears both once the tape command succeeds; the repick test checks
    that Save goes disabled, the reason clears and only one correction is
    sent.
  - Seen, not changed: "Winter series" shows F5J's parameters by name
    (`flyoffMaxGroup`) and "Reads landingDistance." The UI falls back to the
    name when the class gives no label, as designed; F3J has labels. Labels
    are the engine corpus's to add.
- **Review re-check, 2026-10-23**, after the review fixes:
  - `npm run lint` clean; `npm run build` passes, bundle check clean;
    `npm test` passes 546 (33 in `src/organise/classParameters.test.tsx`,
    12 of them new from the review, each failing on the code before it;
    the tape-lock test gave way to two after the owner's decision).
  - Not re-checked in the browser after the tape unlock (skipped as not
    quick: it needs the engine restarted and a draw-accepted competition
    with a landing table); the two new tests cover it.
  - Browser, as Pete against a local engine started for the check (build of
    2026-10-21, `mock` mode) and the running dev UI. At desktop size on
    "Winter series": `flyoffMaxGroup` 14 → 12, Save sent one
    `/bind-parameter` (200) and one `/competition` re-read; the input read
    12, its placeholder "Blank keeps 12", Save went disabled and "Saved."
    showed. Set back to 14 the same way. Landing tapes read "ALES M 10 m tape
    on landing distance" and "Reads Landing distance."
  - At 375 px: Class values and Landing tapes fit, with no sideways scroll
    (page scroll width 375).
  - Not re-checked in the browser: the unit beside an input (no seeded
    class on the local engine gives its parameters a unit; covered by a
    test), and the multi-metric repick (no seeded class has two landing
    tables there; covered by a test).
  - `api:check` not run: this review changed no engine contract.

## Review (2026-10-23)

`ui-reviewer` over the story's code as it stands in the tree (the picker and
parameters, with `e15ae67` and `fcd22b7` in the same files). Findings and
what was done:

- **P0, for the owner.** The setup page's one Save sends a command per
  changed setting (binds, tapes, capture policy, back-to-back), and Save &
  Draw does the same. Law 5 and LADR-0001 say no batch hides behind one
  button, and nothing records an exception. The page design is `e15ae67`'s
  and is shared with the capture policy and
  `completed/back-to-back-policy.md`, so it isn't reversed here. Recorded
  in `tech-debt.md` ("The setup page's one Save sends several commands").
  **Settled 2026-10-23 (owner):** law 5 and LADR-0001 now have a settings
  exception. Save sends one command per changed setting, each named as the
  API names it, with refusals shown against their setting. The page already
  works that way, so no code changed.
- **P1, fixed.** Parameter drafts were a copy of every binding taken at
  mount and never refreshed. After a re-read showed another organiser's
  binding, the stale copy counted as a change, and Save would rebind the old
  value over theirs. Drafts now hold only what was typed; an untouched row
  reads the server's value at render, and a bound row's draft clears once
  the re-read lands. Save & Draw's check uses the same fallback. Two tests.
- **P1, fixed on the owner's decision.** Tapes locked once the draw was
  accepted (added in `4a38228`), but SoarScore2's declare and correct have
  no draw gate, and a correction with a reason is its path for a tape found
  wrong mid-event. The owner decided on 2026-10-23 to allow repick with a
  reason after the draw (law 6 in spirit: block nothing the engine wouldn't
  refuse). `TapesPanel.tsx` and the setup page's Save no longer lock tapes;
  the fake already gated as the engine does. The lock test gave way to two:
  a repick after the draw needs a reason and saves, and a refused one is
  explained. The `tech-debt.md` entry is ticked.
- **P2, fixed.** The parameter freeze read only the latest phase; the engine
  freezes when any phase has an accepted draw (`HasAnAcceptedDraw`).
  `isParameterFrozen` now asks the same. Unit-tested. The other setup gates
  that read the latest phase are noted in the tape entry above.
- **P2, fixed.** A whitespace-only value parsed as 0, binding 0 and hiding
  the "Values still needed" warning. Input is trimmed first. Tested.
- **P2, fixed.** A parameter's `unit` was never shown. It now sits beside
  the input and in each allowed value ("70 m"). Tested.
- **P2, fixed.** A correction always sent one instrument, so where tapes
  were declared for two metrics, repicking one dropped the other. The new
  set keeps the other metrics' tapes and swaps the chosen one; distances
  only still clears all, and the note now says so. Tested.
- **P2, fixed.** No test covered `auth.forbidden` or `valueNotAllowed`, and
  the fake's bind, declare and correct skipped the engine's organiser-only
  policy. The fake now refuses non-organisers (tested), and screen tests
  cover a forbidden bind, a forbidden declaration and a value not allowed.
  The `/competition` re-read after a bind is covered by the stale-draft
  tests.
- **P2, recorded.** Test fixtures and the fake cast with `as never`
  (`tech-debt.md`).
- **P3, fixed.** The placeholder said "Blank keeps <default>" even with a
  binding in force; it now names what a blank keeps (the binding, else the
  default).
- **P3, fixed.** Each value's group was named by slug; it is now named by
  its label, like the input.
- **P3, fixed.** Tapes named metrics by slug ("Reads landingDistance."); they
  now use `metricName` from `src/score/capture.ts` ("Reads Landing
  distance.").
- **P3, recorded.** Focus stays on Save after a refusal (`tech-debt.md`).
- **P3, fixed.** Leftover indentation in `runSave`, a comment with no code
  under it, the unused `formatDefault`, and a stale comment on `useTapes`.
  The setup page's header now cites `competition-setup.md` and
  `draw-review.md` in `completed/`.
- **P3, fixed.** `deferred-decisions.md` cited this story in `blocked/`; it
  now cites `in-progress/`. The completion move should repoint it again.

### Deferrals

- **`PerRound` parameter UI → `kanban/backlog/per-round-parameters.md`.**
  The owner scoped it out on 2026-10-05 as the day's running, but nothing
  records a decision against it, so it is waiting work. No engine change is
  needed as far as read: round-scoped binds and their refusals are in
  SoarScore2.
- **The scorer form's `instrument` field → built outside this story;
  `tech-debt.md`.** `4a38228` (2026-10-08) already made capture and amend
  offer a declared tape's readings and send `instrument`, with
  `readingNotOnScale` in plain words. So it is neither a deferred decision
  nor a backlog feature. What it lacks is tests and a phone check, recorded
  as "Tape readings on the scorer's form have no tests and no browser
  check".

