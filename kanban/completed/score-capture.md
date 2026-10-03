# Story — Score capture (Score)

**Status:** Complete, built 2026-10-03; browser check at 375 px outstanding (see Verification) · **Raised:** 2026-10-02 (LADR-0001)

## What

The scorer's phone-first flow, used whenever they can, in any order:

1. **Choose the task-round.** Show each one's unrecorded count from
   `/task-round-recording`.
2. **Choose the pilot.** Flag who is unrecorded and who has metric gaps.
3. **Fill in the form.** Build it from the task's metrics in the class
   definition: `Number` is a numeric input, `Flag` is a checkbox, and
   multi-flight tasks get one row per flight with an explicit `sequence`.
4. **Save.** Send `open-entry` → `open-flight` → `capture-measurement` per
   metric. Adopt the replay codes (`openEntry.alreadyOpen`,
   `openFlight.duplicateSequence`, `captureMeasurement.alreadyCaptured` with
   the same value) as already done.
5. **Confirm.** Show the engine's result for that entry, from
   `/task-round-result`.

Corrections are `amend-measurement` with a reason (required), and `by` filled
from `/who-am-i`. Unsaved form input is drafted locally so a failed save or a
reload loses nothing.

## Why it matters

This is the core of v1. Scores are entered as the day goes on, sometimes
rounds late, and must all be in before the day ends for interim results.

## Before starting

- **Depends on** `draw-review.md`, because entries need an accepted draw.
- **Names** come from `/competition-roster`, which any signed-in caller may
  read (engine prerequisite 1, landed 2026-10-02).
- Read integrators guide §4 (transcription pitfalls), §7.7 (amendments) and
  §8.3.
- **Laws:**
  - never gate on time or order (law 6);
  - never derive the flight sequence from position;
  - no score arithmetic (law 3).
- **Who can do what:** scorers may capture and amend. Penalties and
  annulments are organiser-only, so they don't belong in this area.

## Plan, as built

**Scope.** The scorer's flow end to end: choose a task-round, choose a pilot,
fill in the class-driven form, save with the capture composite, see the
engine's result, and correct a recorded value with `amend-measurement`.
Three things stay out, each with a home:
- **Showing what was recorded, value by value.** No engine read returns an
  entry's measurements (Engine facts below). That is an engine change, raised
  as `blocked/ss_entry-measurements-read.md`. Until it lands the form shows
  which metrics are recorded or missing, the engine's scored breakdown shows
  what scoring read, and an amendment names its flight and metric.
- **Capture onto reflight entries** (`Entitled`/`Filler`). Opening those is
  the organiser's act (`organiser-day-board.md`, reflights), so capturing
  onto them belongs there. This story captures the competitor's `Original`
  entry in their drawn group.
- **Readings on a declared instrument** (`instrument` on capture). Nothing
  declares instruments yet (`class-parameters-and-instruments.md`). Without
  one a landing is a distance in the metric's unit, which is what the form
  sends.

**Engine facts** (SoarScore2 source read in its working tree, HEAD
`e776a51`; behaviour checked against the local engine at `be4899e` in `mock`
mode):
- **Who may call what** (`src/Soarscore.Application/Auth/CommandPolicyTable.cs:82-85`).
  `open-entry`, `open-flight`, `capture-measurement` and `amend-measurement`
  are gated by the competition's capture policy, so a scorer who isn't an
  organiser may capture and amend. A refusal is `auth.capturePolicy.denied`
  (403). Every read the flow needs is open to any signed-in caller (`:89-118`):
  `/competition`, `/competition-roster`, `/entries`, `/task-round-recording`,
  `/task-round-result`.
- **The task-rounds and groups** are on `/competition`
  (`phases[].rounds[].taskRounds[].groups[]`, with `state`), and the task's
  metrics are on `competition.adoptedRules.definition`, found by the
  task-round's `taskRef` across every phase definition (as the engine does,
  `Competition.cs` `OpenEntry`). No `/class-definition` read is needed.
- **`/task-round-recording`** (`TaskRoundRecording.cs`) gives, per group,
  `expectedCompetitorRefs` (drawn, not withdrawn), `notRecordedCompetitorRefs`,
  `recordedWithoutFlightCompetitorRefs` and `metricGaps`, plus the task's
  metrics with their assumed values (`whenNotRecorded`). `metricGaps` lists
  **only flights with a missing metric, of entries with one** (`:71`,
  `:341-343`). `awaitingCapture` is the subset scoring waits on; a missing
  metric with no assumed value that isn't awaited (an `isRecorded` gate, such
  as F5J start height) zeroes the flight instead.
- **Opening an entry** (`Competition.cs:1714-1834`, `OpenEntry.cs:130`)
  refuses, in order: `openEntry.phaseNotDrawn`, `entry.drawNotAccepted`,
  `openEntry.roundNotFound`, `openEntry.taskRoundNotFound`,
  `openEntry.groupNotFound`, `openEntry.taskRoundClosed` (Complete or
  Annulled), `openEntry.competitorNotDrawn`, `openEntry.competitorNotRegistered`,
  `openEntry.competitorWithdrawn`, `openEntry.parameterUnbound` (a working
  time the organiser hasn't bound, as on the F3K seed), then
  `openEntry.alreadyOpen` when a live entry exists. The refusal carries no
  entry id: the existing one is found with
  `/entries?CompetitionRef&PhaseOrdinal&RoundOrdinal&TaskRoundOrdinal&CompetitorRef`.
  `EntrySummary` is coordinate-only, with no annulled flag
  (`EntrySummary.cs:8-11`).
- **Flights** (`Entry.cs:316-343`) take an explicit positive `sequence`;
  gaps are legal, a repeat is `openFlight.duplicateSequence`, and a task's
  `maxLaunches` gives `openFlight.maxLaunchesExceeded`.
- **Capture is first-value-only** (`Entry.cs:359-450`): a second capture of a
  metric on a flight is `captureMeasurement.alreadyCaptured`, whatever the
  value. A number is stored rounded to the metric's declared precision
  (`:445`): `512.7` seconds is kept as `512`.
- **Amendment** (`Entry.cs:471-575`) needs the flight and metric captured
  already (`amendMeasurement.flightNotFound`, `amendMeasurement.notCaptured`),
  the right kind, a `reason` (`amendMeasurement.reasonRequired`) and `by`
  (`amendMeasurement.byRequired`).
- **No read returns an entry's measurements.** `/task-round-result` flights
  are the **selected** flights only (`ScoreTaskRound.cs:321-331`), with each
  score term's `metricRef`, `metricConsumed` and `points`: what scoring read,
  not what was recorded. `/competition-event-log?IncludePayload=true` has the
  raw events, but it is the whole competition's audit log, its payloads are
  untyped (`JsonElement`, numbers as strings), and folding them would copy the
  engine's fold into the client (law 7). Hence the `ss_` story.
- **`/task-round-result`** (filterable by `GroupRef`) gives each competitor's
  `state` (`Valid`/`NoResult`), `rawScore`, `preNormalisationScore`,
  `awaitingCapture` and per-flight terms.
  Score reads can refuse by design (`score.reflightRequiresRuling` and
  others, integrators guide §7.10).

**Work items:**

- **WI-1, capture data** (`src/score/queries.ts`).
  - **Reads:** `/competition` once per screen (never polled), the roster,
    `/task-round-recording` per task-round (polled: 30 s on the task-round
    list, 15 s on a task-round's pilots), `/entries` for one competitor in one
    task-round, and `/task-round-result` for one group.
  - **Commands:** `open-entry`, `open-flight`, `capture-measurement` and
    `amend-measurement`, each re-reading the recording, the entries and the
    result once the action ends (law 7).
- **WI-2, routes and access.** `score` (the task-rounds),
  `score/$phase/$round/$taskRound` (its pilots) and
  `score/$phase/$round/$taskRound/$competitorId` (the form), lazy-loaded.
  Every page keeps the capture-policy gate the placeholder had.
- **WI-3, choose the task-round.** Round by round, each task-round's task
  name, its state where it is closed, and how many drawn pilots are still
  unrecorded (the length of the engine's lists). A draw not yet accepted reads
  as "draw pending", not an error.
- **WI-4, choose the pilot.** Group by group in draw order, number and name
  from the roster, spot where assigned, flagged *not recorded*, *no flights*,
  *missing values* (missing metrics with no assumed value, by flight) or
  *recorded*. Withdrawn pilots are shown and can't be chosen.
- **WI-5, the form.** Built from the task's metrics: `Number` is a decimal
  input with its unit; `Flag` is a three-way choice, *not recorded* (naming
  the assumed value), *yes* or *no*, because officials record exceptions and
  an unticked box must not capture `false`. One card per flight, each with an
  explicit, editable flight number. The first rows follow the task's flight
  selection (`count` for last-N, best-N and exactly-N; otherwise one); more can
  be added, up to a numeric `maxLaunches`. For a pilot already recorded, the
  flights with missing values show only those metrics. Capture is disabled
  only on structural refusals: a closed task-round, a withdrawn pilot.
- **WI-6, save** (the one composite, law 5). `open-entry` (or the entry the
  reads already know), then per filled flight `open-flight` with its
  sequence, then one `capture-measurement` per filled metric. Each step's
  success is journalled in the local draft, so a retry resumes rather than
  repeats. Replays are adopted as done: `openEntry.alreadyOpen` (the entry
  is found with `/entries`), `openFlight.duplicateSequence`, and
  `captureMeasurement.alreadyCaptured` **when this device sent the same value
  for it on an earlier attempt**. The engine can't yet confirm the stored
  value (`ss_entry-measurements-read.md`); any other `alreadyCaptured` is
  shown as "already recorded", with the way to amend it.
- **WI-7, drafts.** The form, its save journal and an amendment in progress
  are kept in local storage per competition, task-round and pilot, so a
  reload or a failed save loses nothing. A complete save clears them. Storage
  that throws or is empty never breaks the form.
- **WI-8, confirm.** After a save, the pilot's result from
  `/task-round-result`: valid or no result, the engine's scores, what scoring
  still waits on,
  and each selected flight's terms as the engine reports them. A refused score
  read is explained, not shown as a crash. Then on to the next unrecorded
  pilot.
- **WI-9, amend.** For a recorded pilot: flight number, metric, new value, a
  required reason, and `by` from `/who-am-i` (asked for only when the person
  has no name). One `amend-measurement`.
- **WI-10, refusals in plain words** (`src/score/explainCapture.ts`), for every
  code above.
- **WI-11, tests** against the fake engine, which gains entries, flights and
  measurements, the four capture routes with the engine's refusal codes, and
  the three reads.
- **WI-12, verify and ship.** At 375 px against the local engine, as Pete and
  as Tama with the capture policy opened: choose, capture, confirm, reload a
  draft, amend, replay a save; then deploy.

**Added while building:**
- **The engine's `rawScore` is the normalised score.** On
  `/task-round-result`, `rawScore` is the score after normalising within the
  group (1000 for the group's winner) and `preNormalisationScore` is the
  flight's own score (`ScoreTaskRound.cs` doc comment on
  `CompetitorTaskResultView`). Found against the real engine, not the plan's
  reading of the field names. The confirmation shows "Score 1000 · before
  normalising in the group 514.5", and says it is provisional.
- **A closed task-round or a withdrawn pilot refuses only a new entry.**
  `open-flight`, `capture-measurement` and `amend-measurement` don't check
  either (their handlers in `src/Soarscore.Application/Commands/Entries/`), so a
  pilot already entered keeps the form for missing values and corrections
  (law 6).
- **The form isn't held back while the entry is looked up.** A save finds the
  entry itself (`openEntry.alreadyOpen`), and unmounting the form mid-save would
  lose its outcome.
- **A refused capture is forgotten in the journal.** When another device's
  value stops a capture, this device's send is struck from the journal, so a
  retry isn't taken for a replay of it.
- **Plain words for a refused score read** (`score.reflightRequiresRuling` and
  the other `score.*` codes) on the confirmation.
- **Startup.** The Score pages are lazy chunks: the pilot page 18.5 kB (6.3 kB
  gzipped), the two lists 2–3 kB each, the shared capture code 11 kB.

## Verification

- **Tests:** `npm test` passes 107. Seventeen new ones in
  `src/score/score.test.tsx` cover:
  - task-rounds with unrecorded and missing-value counts, and a completed one
    marked;
  - "draw waiting to be accepted", with no recording read;
  - pilots flagged not recorded, missing values (by flight) and withdrawn;
  - a new pilot saved with the exact four command bodies, then the engine's
    result and the next unrecorded pilot;
  - a flag sent only when chosen, an assumed value never captured;
  - flights numbered as typed (1 and 3), not by position;
  - input checked before anything is sent;
  - a pilot already entered offered only the missing values;
  - a closed task-round refusing a new pilot, with the reason;
  - Tama, a Competitor, saving under `AnyRegisteredPerson`;
  - `auth.capturePolicy.denied` explained;
  - a refused score read explained;
  - a draft kept across a reload, and discarded;
  - a lost capture response resumed after a reload, the replay adopted, the
    entry and flight not asked for twice;
  - a lost open-entry response resolved through `/entries`;
  - another device's value reported as already recorded, then corrected with a
    reason and `by`, with the exact amendment body;
  - a missing reason caught, and `amendMeasurement.notCaptured` explained.

  `src/test/fakeEngine.ts` gained entries, flights and measurements, the four
  capture routes and three reads with the engine's refusal codes, and a way to
  lose a response after the command applied. `src/shell/navigation.test.tsx`
  now checks only that Score opens.
- **Build:** `npm run build` passes; its bundle check finds no development code
  across 20 files. Start-up is the 662 kB entry chunk plus a 110 kB chunk
  Rolldown now splits out of it (772 kB, 237 kB gzipped, against 770 kB
  before). Lint is clean.
- **Against the local engine** (SoarScore2 `be4899e`, `mock` mode), the UI's
  own capture code (`saveFlights`, `findOriginalEntry`, `pilotStatus` and the
  generated client) was driven from a scratch Vitest file outside the repo, as
  **Tama** (Competitor role only), after setting "Draw day" and
  "Hand-launch day" to `AnyRegisteredPerson` and accepting the
  "Hand-launch day" draw:
  1. **"Draw day" (F5J), round 2, #2 Ana:** flight time 498.6, start height
     75, landing 2.4 saved with nothing refused.
  2. **Every response lost:** a fresh attempt knowing only what it sent got
     `openEntry.alreadyOpen`, found the same entry through `/entries`, and
     adopted `openFlight.duplicateSequence` and three
     `captureMeasurement.alreadyCaptured` as done.
  3. **Another device, flight time 512:** reported as already recorded, not
     adopted.
  4. **Amended** flight time to 512 with a reason, by Tama. The result read
     Valid, score 1000, before normalising 514.5, with terms flight time
     512 → 512, start height 75 → −37.5, landing 2.4 → 40.
  5. **"Hand-launch day" (F3K), round 1 (Last flight):** flights typed as 3
     then 1 were opened with those numbers; the engine scored flight 3, the
     last by label, at 88.
  6. **Round 2 (All up, last down, `launches.C` = 3):** a fourth launch was
     refused `openFlight.maxLaunchesExceeded`.
  7. Before the policy change, Tama's capture was refused
     `auth.capturePolicy.denied`.
- **Not verified in a browser.** Signing the dev UI in needs a persona token
  pasted in, and reading one was refused by this session's permissions. The
  screens at 375 px, a draft surviving a real reload, and the console are
  unchecked (`tech-debt.md`).
