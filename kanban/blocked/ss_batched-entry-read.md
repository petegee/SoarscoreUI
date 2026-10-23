# SS Story — One read for a task-round's entries with their flights

**Status:** Blocked (awaiting SoarScore2) · **Raised:** 2026-10-23
(`engineering-rigour.md` WI-4; `kanban/tech-debt.md`, "One `/entry` read
per pilot on the Score task-round page")

## What

The Score area's task-round page shows each pilot's values entered so far.
To do it, it lists the task-round's entries (`GET /entries`), then reads
every entry's flights and measurements one by one (`GET /entry`), and polls
all of them every 15 s. For 20 pilots that is 21 reads every 15 s, about 80
a minute from each phone with the page open. This story asks SoarScore2 for
one read that returns a task-round's entries with their flights and
measurements.

## Blocking note

- **Nothing waits on it today.** At club scale the reads are cheap and the
  page works. It matters before a large event, when many phones hold the
  page open at once.
- **When it lands**, a small UI change swaps `useTaskRoundEntries` plus
  `useEntryViews` in `src/score/TaskRoundPage.tsx` for the one read, ticks the
  tech-debt entry and WI-11's per-entry item in `engineering-rigour.md`. The
  detailed results view (`src/results/DetailedResults.tsx`), which reads
  every entry of the competition once, can use it per task-round too.

## Hand-over to SoarScore2

### What

A query that returns every entry of one task-round, each with the same
flights and measurements `GET /entry` gives for one entry, in one call.

### Verified facts

Observed read-only on 2026-10-23 in the SoarScore2 working tree (branch
`master` at `2d09966`):

- The two reads the UI combines today are mapped in
  `src/Soarscore.Api/Queries/Queries.cs:47-48`:
  `FindEntries` at `/entries` (a list of `EntrySummary`) and `GetEntry` at
  `/entry` (one `EntryView`).
- `FindEntries` (`src/Soarscore.Application/Queries/Entries/FindEntries.cs:17-23`)
  filters by competition (required) and, optionally, phase, round,
  task-round, group and competitor. It resolves through the `entry_index`
  read model (`IEntryQuery.FindAsync`, `:29-35`) and returns summaries only:
  id, ordinals, group, competitor and role, with no flights.
- `GetEntry` (`src/Soarscore.Application/Queries/Entries/GetEntry.cs:53`)
  takes a single `EntryId`. It folds that entry's stream
  (`EntryLoader.LoadAsync`, `:59`) and returns `EntryView` (`:39-51`):
  the entry's identity and role, `CountsForRoundOrdinal`, `Reason`,
  `Annulment`, and `Flights`, each with its measurements' effective value,
  original, instrument, capture time and amendments (`:25-36`, `:67-87`).
- Both are open to any authenticated caller
  (`src/Soarscore.Application/Auth/CommandPolicyTable.cs:127-128`).
- `/task-round-recording` (`GetTaskRoundRecording`, `Queries.cs:50`) says who
  is recorded and which metrics are missing per group, but carries no
  measured values (the UI's generated `GroupRecordingView`: expected, not
  recorded, recorded-without-flight, metric gaps and spots).

### Why it matters to the UI

- **The fan-out.** `src/score/TaskRoundPage.tsx` reads `/entries` and then
  `/entry` for every entry, each polled every 15 s (SoarscoreUI
  `docs/architecture.md` §7 allows 15–30 s for live views). The read count
  grows with the field: 20 pilots is about 80 reads a minute per phone, and
  every scorer at the field may have the page open.
- **Law 7.** The server is the source of truth, so the UI re-reads rather
  than caching values it captured; it can't cut the polling by keeping its
  own copy.
- **Consistency.** One read gives one consistent snapshot of the task-round;
  separate reads can straddle a capture.

### Proposed shape (SoarScore2 to settle)

- Either a new query, such as `GET /task-round-entries` with
  `CompetitionRef`, `PhaseOrdinal`, `RoundOrdinal` and `TaskRoundOrdinal`
  (optionally `GroupRef`), returning a list of `EntryView`;
- or an option on `/entries` (for example `IncludeFlights=true`) that returns
  `EntryView` in place of `EntrySummary`.
- Annulled entries included, with their `Annulment`, as `/entry` gives them
  today: the UI already skips them.
- The D4 default: any authenticated caller, like `/entry`.

### Design questions

- A new endpoint, or an option on `/entries`? The option keeps one entries
  read, but its response type would vary with a flag.
- Fold each entry's stream per call, or serve it from a read model? Many
  phones will poll it every 15–30 s during a competition.
- Should the same read be offered competition-wide (every task-round), for
  the detailed results view?

### Acceptance

- One call returns every entry of a task-round, each with the flights and
  measurements `GET /entry` returns for it, field for field.
- It's in `/openapi/v1.json`, so the UI's `npm run api:generate` picks it up.
- `/entries` and `/entry` are unchanged for existing clients (NFR-2).
