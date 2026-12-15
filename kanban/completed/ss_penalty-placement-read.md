# Story — ss: place each penalty on its competitor and task-round in `/competition-penalties` (Results)

**Status:** Complete, built 2026-12-15 · **Raised:** 2026-12-13 (from a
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

## What shipped

SoarScore2 story `penalty-list-shows-task-round` (branch
`story/penalty-list-shows-task-round`). `CompetitionPenaltyView` now carries:

- `competitorRef`: the competitor id, non-null (`competitor` stays the display
  label, now non-null too);
- `taskRound`: one nested `TaskRoundCoordinate` (phase, round, task-round
  ordinals), null when a competition-scoped penalty names none.

The read's policy is unchanged (any signed-in caller).

UI side, built 2026-12-15: `schema.d.ts` regenerated from a local build of that
branch (the deployed engine did not have it yet); the detailed results view
reads `/competition-penalties` for everyone, polled while provisional
(`src/results/penalties.ts` `placePenalties`); the event-log read and its
parser are gone from the Results area. The organiser-only gating from the
earlier fix is no longer needed.

**End-to-end:** none, because Vitest covers the placement and the fake engine
mirrors the new shape.

## Before starting (as raised)

Wait for the engine change. Then: read `/competition-penalties` in
`DetailedResults` for everyone, drop `useEventLog` and `logPenalties`
(`src/results/penalties.ts`) if nothing else needs them, and run
`npm run api:generate`.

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
