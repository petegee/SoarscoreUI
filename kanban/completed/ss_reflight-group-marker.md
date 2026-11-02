# Story — Mark reflight groups in the recording read (engine)

**Status:** Done (landed in the engine 2026-11-03; local build only, not yet on the deployed engine) · **Raised:** 2026-11-02 (found building `reflights.md`)

## What shipped

- `Group` carries `Kind` (`GroupKind { Draw, Reflight }`, defaulting to `Draw`),
  stamped `Reflight` by `Apply(ReflightGroupAppended)`
  (`src/Soarscore.Domain/Competitions/Competition.cs`).
- `GroupRecordingView` carries `kind`, required, on `/task-round-recording`.
  `/competition`'s `Group` carries `kind`, optional.
- The UI regenerated `src/api/schema.d.ts` from a local engine build and reads the
  marked groups in `src/organise/reflights.ts` (`reflightGroups`).

The design questions are settled by what shipped: the flag is a kind, not a
boolean, and the reason stays with the append event, not the group.

## What

The UI can't tell which groups of a task-round are reflight groups. A group
appended with `/append-reflight-group` looks the same in `/competition` and
`/task-round-recording` as a group drawn at the draw. So the day board can only
list the reflight groups a CD appended in this visit, and after a reload they
show as ordinary groups. Their spots and entries can't be found again.

## Why it matters to the UI

`reflights.md` WI-1 to WI-3 act on a reflight group after it is appended. Without
a durable marker the CD can't return to a group to assign its spots or open a
member's entry once the page has been reloaded. The UI would have to keep a copy
of server state, which law 7 forbids.

## Hand-over to SoarScore2

**What.** Expose on each group whether it was appended as a reflight group,
and when, in the reads the UI already polls.

**Verified facts** (SoarScore2 read-only, `master`, observed 2026-11-02):

- `src/Soarscore.Domain/Competitions/Competition.cs:354-380`: the `Group`
  record has `Id`, `Ordinal`, `CompetitorRefs` and `Spots`. It has no flag
  for a reflight group.
- `Competition.cs:672`: `Competition.Apply(ReflightGroupAppended)` is the event
  that appends a group, so the fact exists in the event stream.
- The UI's `Group` wire type (`src/api/schema.d.ts`, `Group`) has `id`,
  `ordinal`, `competitorRefs` and `spots`. `GroupRecordingView` has no such
  field either.

**Why it matters.** See above.

**Proposed shape** (SoarScore2 to settle): a `reflight` boolean, or a
`kind` of `Draw` or `Reflight`, on `Group` and on `GroupRecordingView`, set
from `ReflightGroupAppended`.

**Design questions.**
- Should a reflight group also carry the reflight's reason and its members'
  entitlement, or is the flag enough?
- Is `ordinal` still the group's identity for a reflight group?

**Acceptance.** A group appended by `/append-reflight-group` reads back with the
flag set, and one drawn at the draw reads back without it. The day board can
then list every reflight group after a reload.
