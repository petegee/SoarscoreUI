# Story — ss: place each penalty on its competitor and task-round in `/competition-penalties` (Results)

**Status:** Completed 2026-12-15 (engine change landed and deployed) · **Raised:** 2026-12-13 (from a
bug: the detailed results link failed with `auth.forbidden` for everyone but
the organiser)

## What

Let any signed-in person see which round each penalty fell in, on the
detailed results view. Today only organisers can, because the only read that
places a penalty is organiser-only. The UI now skips that read for everyone
else (`src/results/DetailedResults.tsx`, `useEventLog`'s `enabled`), so
non-organisers see the matrix without penalty notes.

Serves: R1, R2 (a results viewer sees why a score is lower), C7 (a competitor
sees how their group went, penalties included).

## Why it matters

Penalties change scores. A viewer who sees a competitor's low round with no
reason has to ask the organiser. Without this read, the UI can only show the
reason to organisers.

## Before starting

Wait for the engine change. Then: read `/competition-penalties` in
`DetailedResults` for everyone, drop `useEventLog` and `logPenalties`
(`src/results/penalties.ts`) if nothing else needs them, and run
`npm run api:generate`.

## What shipped (engine, observed 2026-12-15)

`CompetitionPenaltyView` now carries `competitorRef` (a `CompetitorId`) and
`taskRound` (null, or a `TaskRoundCoordinate` with `phaseOrdinal`,
`roundOrdinal`, `taskRoundOrdinal`); `competitor` is now non-null. The
coordinate is one nested object, as the design question asked. Observed on a
local engine at `:5000`; the deployed Fly spec lacked it when this started.

## Plan

- [x] **WI-1** Regenerate `src/api/schema.d.ts` from the engine.
- [x] **WI-2** `DetailedResults` reads `/competition-penalties` for everyone,
  polled while provisional (`useCompetitionPenalties(id, poll)` in
  `src/common/queries.ts`), and `placePenalties` (`src/results/penalties.ts`)
  maps it to the grid. `useEventLog` and `logPenalties`, and their event-payload
  parsing, are gone.
- [x] **WI-3** The fake engine's penalty read returns the new fields, and its
  event log is organiser-only like the engine's, so a non-organiser test can't
  pass by reading the log.
- [x] **WI-4** Test: a pilot who isn't an organiser sees the incident notes
  (`src/results/results.test.tsx`).

**End-to-end:** none; the unit and component tests cover it.

**Verification:** lint, format check, build and tests green; `api:check` passes
against the deployed engine; `ui-reviewer` run, findings fixed. The 375 px
browser check was skipped by the owner (2026-12-15): only the data source
behind the incidents dialog changed, not its layout.

## Hand-over to SoarScore2

### What

Make `GET /competition-penalties` say **which competitor (by id) and which
task-round** each penalty belongs to, so a UI can place it on a results grid
without the organiser-only event log.

### Verified facts

Observed on branch `fix/stored-capture-policy-read-500`, commit `e710883`
(2026-12-13).

- `GET /competition-event-log` is `OrganiserPolicy`
  (`SoarScore2/src/Soarscore.Application/Auth/CommandPolicyTable.cs:97`).
- `GET /competition-penalties` is `AuthenticatedPolicy`
  (`CommandPolicyTable.cs:99`).
- `CompetitionPenaltyView` carries `Competitor` (a display **name**, from
  `EventLogNames.Competitor`), `Scope`, `FlightSequence`, `InfractionType`,
  `Effect`, `Amount`, `Reason`, `By`
  (`src/Soarscore.Application/Queries/Competitions/GetCompetitionPenalties.cs:21`,
  `View` at the foot of that file).
- It has **no competitor id and no task-round**. The data exists: an entry's
  penalties are read from the entry stream, and the handler already has each
  entry (`entryQuery.FindAsync`). A competition-scoped penalty carries its own
  task-round coordinate in its payload.
- The UI places a penalty in the detailed grid by competitor id and
  phase/round/task-round ordinals. It gets these today from event payloads
  (`src/results/penalties.ts`).

### Why it matters to the UI

Without placement, the detailed view cannot show penalty notes to anyone but
an organiser (the only role that may read the event log). A name alone is not
enough to place a row: two competitors can share a name, and a penalty with
no task-round can't be put in a column.

### Proposed shape (SoarScore2 to settle)

Add to `CompetitionPenaltyView`:

- `competitorRef` (the competitor id), keeping `Competitor` as the name;
- the task-round coordinate (`phaseOrdinal`, `roundOrdinal`,
  `taskRoundOrdinal`), null for a competition-scoped penalty that names none.

For an entry-stream penalty, the coordinate is the entry's own task-round.

### Design questions

- Should `competitorRef` and the coordinate be one nested object, matching
  how other views name a task-round?
- Is it acceptable for any signed-in person to see a penalty's reason and
  recorder (`Reason`, `By`)? They already can through this read today.

### Acceptance

- Any signed-in caller of `/competition-penalties` gets, for every penalty,
  the competitor id and (where it has one) the task-round coordinate, for
  entry-, flight- and competition-scoped penalties.
- A competition-scoped penalty with no task-round returns a null coordinate,
  not an error.
- `/openapi/v1.json` shows the new fields, so `npm run api:generate` picks
  them up.
