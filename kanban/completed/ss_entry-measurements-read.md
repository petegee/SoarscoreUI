# SS Story — A read of one entry's flights and measurements

**Status:** Complete: landed in SoarScore2 2026-10-03, not yet deployed · **Raised:** 2026-10-03 (`score-capture.md`)

## What

SoarscoreUI needs to show a scorer what has been recorded for a pilot's
entry, value by value: its flights, each metric's current value, and the
corrections made to it. No engine read returns that today. This story asks
SoarScore2 for one, and records what the UI does until it lands.

## Blocking note

- **Nothing is fully blocked.** `score-capture.md` ships without it:
  - The form shows which metrics are recorded or missing (from
    `/task-round-recording`) and the engine's scored breakdown (from
    `/task-round-result`), but not the recorded values themselves.
  - An amendment names its flight and metric without seeing the value it
    replaces.
  - A replayed capture refused `captureMeasurement.alreadyCaptured` is
    adopted as done only when this device sent the same value for it on an
    earlier attempt. The UI can't check what the engine stored.
- **When it lands**, a follow-up UI story shows recorded values on the
  pilot's form, prefills the amendment with the current value, and adopts an
  `alreadyCaptured` replay by comparing with the stored value.

## Hand-over to SoarScore2

This section stands on its own for an agent working in SoarScore2.

### What

An authenticated read of one entry, folded from its stream: its coordinate,
role, whether it is annulled, its flights in sequence order, and for each
flight every captured measurement with its current value, its instrument, and
its amendments (`newValue`, `instrument`, `reason`, `by`, `at`).

### Verified facts

Read in the SoarScore2 working tree (HEAD `e776a51`) and checked against a
local engine at `be4899e` in `mock` mode on 2026-10-03.

- **No query returns measurements.**
  - `/entries` (`src/Soarscore.Api/Queries/Queries.cs:30`) returns
    `EntrySummary`, which is the coordinate and role only, by design
    (`src/Soarscore.Application/Queries/Entries/EntrySummary.cs:8-11`). Its
    doc comment anticipates this read: "GetEntry (a future work item,
    mirroring GetCompetition) resolves by folding the stream" (`:24-26`).
  - `/task-round-recording` lists only flights with a missing metric, of
    entries with one
    (`src/Soarscore.Application/Queries/Scoring/TaskRoundRecording.cs:71`,
    `:341-343`). A fully recorded flight is invisible, and so is its
    sequence.
  - `/task-round-result` lists the **selected** flights only
    (`src/Soarscore.Application/Queries/Scoring/ScoreTaskRound.cs:321-331`).
    Their terms carry `metricConsumed`, which is what a term read (an assumed
    value, or `0` for a constant or conditional term,
    `src/Soarscore.Domain/Scoring/FlightInterpreter.cs:137`, `:318`), not
    what was captured. Flag metrics never appear.
  - `/competition-event-log?IncludePayload=true` has the raw
    `measurementCaptured` and `measurementAmended` events, but it is the whole
    competition's audit log, and its payloads are untyped (`JsonElement` in
    the OpenAPI document, decimals serialised as strings such as
    `"number": "512"`). A client folding it would duplicate the engine's
    entry fold.
- **Capture stores a rounded value**
  (`src/Soarscore.Domain/Entries/Entry.cs:445`). A `flightTime` of `512.7`
  under `Truncate` precision `1` is stored as `512`, so a client can't tell
  whether a stored value is "the same" as one it sends without applying the
  class's rounding itself.
- **`captureMeasurement.alreadyCaptured`** (`Entry.cs:404`) is returned
  whatever the stored value. The integrators guide (§8.3) and SoarscoreUI's
  architecture adopt it as done "when the value is the same", which a client
  can only check against a read of the stored value.
- **`openEntry.alreadyOpen`** (`src/Soarscore.Application/Commands/Entries/OpenEntry.cs:130`)
  carries no entry id. A client finds the live entry with `/entries`, which
  can't tell a live entry from an annulled one at the same coordinate.
- **Who may read:** every query is open to any signed-in caller
  (`src/Soarscore.Application/Auth/CommandPolicyTable.cs:89-118`); capture
  and amendment are capture-policy gated (`:82-85`).

### Why it matters to the UI

- **Scorers correct what they can see.** "I typed 215, it was 512" is the
  everyday amendment. Today the scorer has to remember what they typed, or
  read it off the scored breakdown when the metric happens to be scored.
- **Replays.** A phone that lost a response retries the save. Adopting
  `alreadyCaptured` as done is right only if the stored value is the one being
  sent; otherwise someone else recorded a different value and the scorer must
  decide whether to amend.
- **Multi-flight entries.** For hand-launch classes, the scorer needs the
  flight numbers already used, to add the next launch without colliding.

### Proposed shape (SoarScore2 to settle)

`GET /entry?Id=<entryGuid>` (Authenticated), folding the entry stream:

```json
{
  "id": {"value": "…"},
  "competitionRef": {"value": "…"},
  "phaseOrdinal": 0, "roundOrdinal": 5, "taskRoundOrdinal": 1,
  "groupRef": {"value": "…"},
  "competitorRef": {"value": "…"},
  "role": "Original",
  "annulled": null,
  "flights": [
    {
      "sequence": 1,
      "measurements": [
        {
          "metric": "flightTime",
          "value": {"kind": "Number", "number": 512},
          "original": {"kind": "Number", "number": 215},
          "instrument": null,
          "amendments": [
            {"newValue": {"kind": "Number", "number": 512}, "instrument": null,
             "reason": "Mis-keyed", "by": "Pete", "at": "…"}
          ]
        }
      ]
    }
  ]
}
```

`value` is the current value after amendments, as stored (rounded). An
alternative is the same shape for every entry at one task-round coordinate,
which the pilot list could read once.

### Design questions

1. One entry by id, or every entry at a task-round coordinate (optionally one
   competitor)? The UI's pilot form needs one; an "all values" grid would want
   the task-round.
2. Should `annulled` (reason, by, at) be on the view, so a client can tell
   live from annulled entries? `EntrySummary` deliberately has no annulled
   flag.
3. Should `openEntry.alreadyOpen` carry the live entry's id (for example in
   the ProblemDetails extensions), so a replay can adopt it without a read?
4. Is the authenticated default right, or should it follow the capture
   policy? Results viewers already see derived scores; raw values are no more
   sensitive.

### Acceptance

- [x] A scorer admitted by the capture policy, without the Organiser role,
  reads one entry's flights and measurements with current values and
  amendments, in one call.
- [x] A fully recorded flight appears, with its sequence.
- [x] An amended measurement shows its current value and its amendment
  (reason, by, at).
- [x] The read says whether the entry is annulled.
- [x] `/openapi/v1.json` types the response (`MapQuery<GetEntry, EntryView>`;
  to confirm on the deployed document).

## What shipped

Read in the SoarScore2 working tree on 2026-10-03, after the owner reported
the change landed. The deployed engine
(`soarscore2-quiet-shadow-5419`) didn't serve it yet: its `/openapi/v1.json`
had no `/entry`.

- **`GET /entry?Id=<entryGuid>`**, `AuthenticatedPolicy`
  (`src/Soarscore.Api/Queries/Queries.cs:31`,
  `src/Soarscore.Application/Auth/CommandPolicyTable.cs:103`). It folds the
  entry stream (`src/Soarscore.Application/Queries/Entries/GetEntry.cs`).
- **`EntryView`** has these fields:
  - `id`, `competitionRef`, the phase, round and task-round ordinals,
    `groupRef`, `competitorRef` and `role`;
  - `countsForRoundOrdinal`, `reason` and `annulment` (`reason`, `by` and
    `at`, or null);
  - `flights`, in sequence order and including empty flights. Each holds
    `measurements` in capture order:
    - `metric`;
    - `value`, the current value after amendments (latest by `at`);
    - `original`, the value first captured;
    - `instrument`, as it stands after any amendment;
    - `capturedAt`;
    - `amendments`, in stream order.
- **Design questions, as settled:**
  1. **One entry, by id.** There's no read per task-round.
  2. **`annulment` is on the view.** A client tells a live entry from an
     annulled one by reading each entry `/entries` lists. `EntrySummary` is
     unchanged.
  3. **`openEntry.alreadyOpen` still carries no entry id**
     (`OpenEntry.cs:130`). The client finds the entry through `/entries`,
     then `/entry`.
  4. **Any signed-in caller may read it**, the same as every other query.
- **Unblocks** `backlog/recorded-values-on-capture.md`, the UI follow-up this
  story named. It waits only for the deployed engine to serve `/entry`, so
  `npm run api:generate` can type it.
