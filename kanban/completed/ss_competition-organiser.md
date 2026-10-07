# ss_ — The engine to record and expose who organises a competition

**Status:** Done — SoarScore2 shipped 2026-10-08 (commit `9cab0e1`) ·
**Raised:** 2026-10-07

## What

SoarScore2 to record, per competition, the organiser who created it (and
expose that in the competition summaries the UI's list view reads), so the UI
can offer "Competitions I've organised" on the competitions page
(`kanban/in-progress/competitions-paging-and-filtering.md` WI-3).

## Verified facts

All observed at SoarScore2 `19a6f96aacd55412e3b0acebe641e2a413cce05b`.

- `src/Soarscore.Application/Commands/Competitions/CreateCompetition.cs:27-31`
  — the `CreateCompetition` command carries Name, Location, StartDate,
  EndDate, ClassContentHash: no organiser identity.
- `src/Soarscore.Domain/Competitions/CompetitionEvents.cs:68-76` —
  `CompetitionCreated` records none either, so the event stream holds no
  organiser to fold later.
- `src/Soarscore.Application/Queries/Competitions/CompetitionSummary.cs` — the
  `competitions` read model's row has no organiser column; `GET /competitions`
  (`src/Soarscore.Application/Queries/Competitions/FindCompetitions.cs`) returns
  these rows as-is.
- `src/Soarscore.Application/Auth/CommandPolicyTable.cs:53` — `CreateCompetition`
  is `OrganiserPolicy`, so at creation time the pipeline already knows and
  authorises the caller; the identity exists in the request, it just isn't
  written down.
- The `Organiser` role is system-level (`Competitor` | `Organiser`), not
  per-competition: the UI's `isOrganiser` (`src/shell/access.ts`) therefore
  cannot distinguish "competitions I organised" from "every competition".

## Why it matters to the UI

The competitions page is one list for every competition. Organisers asking
"which ones are mine?" — for hand-over, review, or a second season — have no
way to narrow to the competitions they organised, and the UI cannot invent the
answer (it would hold client state the server owns; law 7).

## Proposed shape (SoarScore2 to settle)

- Stamp the creating organiser's `PersonId` on `CompetitionCreated` (the
  pipeline's authenticated caller), carry it on the aggregate, and project it
  as a column on `CompetitionSummary` — e.g. `organiserRef`.
- Whether "organisers" stays singular (the creator) or becomes a set (grant
  and revoke additional organisers per competition, the way capture policy is
  configured) is the engine's call; singular covers this story's need.

## Design questions

- Should a competition organised by a person be visible to them differently —
  or is this purely a list filter (the UI's ask)?
- Does the historic record need backfill (competitions created before the
  field existed have no organiser), or do they read as "unknown"?

## Acceptance

- `CompetitionSummary` names the organiser (by person id at least).
- The UI story's WI-3 filter ships from that field, read through
  `useCompetitions()` with no extra calls.

## What shipped

SoarScore2 `9cab0e1` (2026-10-08) stamps the authenticated caller's
`PersonId` on `CompetitionCreated` (null for competitions created before the
field existed, or by the system seeder), folds it onto the aggregate, and
projects it as `OrganiserRef` on `CompetitionSummary`. Singular organiser —
the creator; a per-competition organiser set stays open for a future hand-over
if the club ever wants co-organisers. Filter-only: no auth or query-filter
change. Both acceptance points met; WI-3 of
`kanban/in-progress/competitions-paging-and-filtering.md` is unblocked and
built the same day.
