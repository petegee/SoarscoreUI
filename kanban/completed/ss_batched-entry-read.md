# SS Story — One read for a task-round's entries with their flights

**Status:** Complete 2026-10-27: landed and deployed in SoarScore2, and the UI reads it · **Raised:** 2026-10-23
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

## What shipped

Read in the SoarScore2 working tree on 2026-10-27, from its completed story
`kanban/completed/ui_task-round-entries-read.md` (red commit `9bab385`).
The deployed engine (`soarscore2-quiet-shadow-5419`) served it the same day.

- **`GET /task-round-entries`** with `CompetitionRef`, `PhaseOrdinal`,
  `RoundOrdinal`, `TaskRoundOrdinal` and an optional `GroupRef`, returning
  `EntryView[]`, each equal to its `GET /entry`. Any signed-in caller may
  read it. `/entries` and `/entry` are unchanged.
- **Design questions, as settled:**
  1. **A new query**, not a flag on `/entries`, so each route keeps one
     response type.
  2. **Folded per call**, not served from a read model: at most one
     task-round's streams, within the engine's stated scale.
  3. **No competition-wide variant.** The detailed results view calls it per
     task-round.
- **Also settled by the engine:**
  - A filter that matches nothing (an unknown competition, phase, round,
    task-round or group, or no entries yet) returns `200 []`.
  - The order is stable between polls: group ordinal, competitor number,
    role (`Original`, `Entitled`, `Filler`), then entry id.
  - A missing group, competitor or competition behind an existing entry is a
    data defect: `taskRoundEntries.inconsistent`, 500.
- **One reason here didn't hold.** "Consistency" above assumed one read is
  one snapshot. The engine corrected that (2026-10-27): it is one call, not
  one snapshot, so a capture committed mid-read can show on some entries and
  not others. The engine records a true snapshot as its own debt. For the UI
  the next 15 s poll catches up.

## The UI change

- `src/score/TaskRoundPage.tsx` reads the task-round's entries in one call
  (`useTaskRoundEntries`, `reads.taskRoundEntries`) in place of `/entries`
  plus one `/entry` per entry: one read per poll, whatever the field size.
  If it fails, the pilots still show from the recording view, with a line
  saying the values couldn't be loaded; `taskRoundEntries.inconsistent` asks
  the scorer to tell an organiser.
- `src/results/DetailedResults.tsx` reads each task-round's entries once with
  the same read, in place of `/entries` per task-round plus `/entry` per
  entry.
- A capture or correction re-reads the task-round's entries too.
- Checked against the local engine at 375 px on 2026-10-27: one
  `/task-round-entries` read, no `/entry` reads, values shown, no overflow.
