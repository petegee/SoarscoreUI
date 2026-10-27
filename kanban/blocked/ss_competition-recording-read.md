# SS Story — One read for what is recorded across a competition

**Status:** Blocked (awaiting SoarScore2) · **Raised:** 2026-10-27
(`engineering-rigour.md` WI-11; `kanban/tech-debt.md`, "One recording read
per task-round on the Score list")

## What

Three screens need recording status for every task-round in a competition:

- the Score area's round list (`src/score/ScoreHome.tsx`);
- Results' Rounds list (`src/results/ResultsHome.tsx`);
- the organiser's chase list of outstanding scores (`organiser-day-board.md`).

Today the only read is `GET /task-round-recording`, which covers one
task-round, so each screen reads it once per task-round and polls every
one. This story asks SoarScore2 for one read that returns the recording
status of every task-round in a competition.

## Blocking note

- **Nothing breaks without it.** At club scale the reads are cheap and the
  screens work. It matters before a large event, when many phones and a big
  results screen poll at once.
- **`organiser-day-board.md` doesn't wait on it.** Its chase list can start
  on the per-task-round reads and swap to this one when it lands.
- **When it lands**, a small UI change:
  - swaps `useRecordings` in `src/common/queries.ts` (used by `ScoreHome.tsx`
    and `ResultsHome.tsx`) for the one read;
  - ticks the tech-debt entry, and closes WI-11's last item in
    `engineering-rigour.md`;
  - moves the day board's chase list to the same read.

## Hand-over to SoarScore2

### What

A query that returns, in one call, what `GET /task-round-recording` returns
for each task-round of a competition: per group, who is expected, who isn't
recorded, who is recorded without a flight, which metrics are missing or
awaited, and the field spots.

### Verified facts

Observed read-only on 2026-10-27 in the SoarScore2 working tree (branch
`master` at `d31afb3`):

- `/task-round-recording` is mapped at
  `src/Soarscore.Api/Queries/Queries.cs:53` (`GetTaskRoundRecording`,
  returning `TaskRoundRecordingView`). Any authenticated caller may read it
  (`src/Soarscore.Application/Auth/CommandPolicyTable.cs:150`).
- The query
  (`src/Soarscore.Application/Queries/Scoring/TaskRoundRecording.cs:130-135`)
  takes `CompetitionRef`, `PhaseOrdinal`, `RoundOrdinal`, `TaskRoundOrdinal`
  and an optional `GroupRef`.
  - An unknown phase, round or task-round is
    `taskRoundRecording.taskRoundNotFound`, and an unknown group is
    `taskRoundRecording.groupNotFound` (`:152-183`).
- The view (`:120-128`) carries the coordinate, the `TaskRef`, the task's
  declared metrics with their assumed values (`DeclaredMetricView`, `:118`),
  and one `GroupRecordingView` per group (`:102-109`).
  - `GroupRecordingView` has the expected, not-recorded and
    recorded-without-flight competitors, the metric gaps (`EntryGapsView`
    and `FlightGapsView`, with `MissingMetrics` and `AwaitingCapture`,
    `:67-77`), and the spots.
  - The file's header (`:1-34`) settles that every field states a recorded
    fact and none a verdict. Nothing is "complete", and it gates nothing
    (NFR-4).
- The handler (`:140-243`):
  - loads the competition (`CompetitionLoader`);
  - finds the task definition;
  - slices `entry_index` at the task-round's coordinate (`:200-206`);
  - folds each matching entry stream (`EntryLoader.LoadAsync`, `:209-220`);
  - buckets the result with `RecordingCore.ComputeGroupViews` (`:231`, defined at `:264`), a pure
    function over already-loaded state.
- The comment at `:197-199` contrasts this per-task-round slice with
  `EntryCollector`'s whole-competition fan-out
  (`src/Soarscore.Application/Queries/Entries/EntryCollector.cs:19`). A
  competition-wide read would fold every entry stream of the competition.
- No SoarScore2 story or query for a competition-wide recording read was
  found (`kanban/`, `src/`).

### Why it matters to the UI

- **The fan-out.** Each screen issues one `/task-round-recording` read per
  drawn task-round, and polls every one:
  - the Score round list every 30 s;
  - Results' Rounds list every 20 s, and every 5 s on a big screen (SoarscoreUI
    `docs/architecture.md` §7).
  - An 8-round single-task competition is 8 reads per poll, about 7.5 kB
    each. At 5 s that is about 100 reads a minute from one screen. A
    multi-task class multiplies it.
- **The chase list.** The organiser's day board lists every outstanding score
  across the day. It is the same per-task-round fan-out, on the screen the
  organiser keeps open longest.
- **Law 7.** The server is the source of truth, so the UI re-reads rather
  than caching what it captured. It can't cut the polling by keeping its own
  copy.

### Proposed shape (SoarScore2 to settle)

- `GET /competition-recording` with `CompetitionRef` and an optional
  `PhaseOrdinal`, returning a list of `TaskRoundRecordingView`, one per drawn
  task-round, each equal to its `/task-round-recording`.
- A stable order between polls, for example phase, round, then task-round
  ordinal.
- Before the draw is accepted, or with nothing drawn: `200 []`, as
  `/task-round-entries` answers a filter that matches nothing.
- The D4 default: any authenticated caller, like `/task-round-recording`.
- `/task-round-recording` unchanged (NFR-2).

### Design questions

- **Fold per call or a read model?** Folding is every entry stream of the
  competition on every call, and several screens poll it every 5–30 s during
  a competition. A read model updated as entries change may be the better
  fit at this scale. That's the engine's call, and it may make this
  `/task-round-recording`'s backing too.
- **Which task-rounds?** All drawn ones, or should `Annulled` task-rounds be
  left out or flagged? The UI already knows each task-round's state from
  `/competition`, so including them, unmarked, is enough.
- **A summary flavour?** The round lists need only counts. They derive them
  from the lists' lengths, as the view intends. The chase list needs the
  full lists. One shape for both is simpler unless the payload is a
  problem; about 7.5 kB per task-round today.
- **`AwaitingCapture` and the assumed values** should ride along unchanged,
  so the chase list can say which gaps actually hold a score up.

### Acceptance

- One call returns the recording status of every drawn task-round of a
  competition (or one phase of it), each equal to its
  `GET /task-round-recording`, field for field.
- The order is stable between calls.
- It's in `/openapi/v1.json`, so the UI's `npm run api:generate` picks it up.
- `/task-round-recording` is unchanged for existing clients (NFR-2).
