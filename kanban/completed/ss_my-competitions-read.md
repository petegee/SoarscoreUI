# Story — ss: a "my competitions" / "my entries" read

**Status:** Complete, built 2026-12-28 · **Raised:** 2026-11-12 (from
`competitor-refinements.md`)

## What

A read that answers, for the signed-in person, which competitions they are a
competitor in (and ideally which entries they have), across all dates — so the
UI's "My competitions" filter need not fold `/competition` for every
competition.

## Hand-over to SoarScore2

### What

Add a read that returns the signed-in person's competitions (the ones they hold
a competitor entry in), across dates, so the UI can filter the competition list
to "mine" without folding `/competition` for each one.

### Verified facts

- `GET /competitions` (`SoarScore2/src/Soarscore.Api/Queries/Queries.cs`,
  `FindCompetitions.cs`) takes only `OnOrAfter`/`ClassContentHash` and returns
  a `CompetitionSummary` carrying the capture policy and `organiserRef` but
  **no competitor list**.
- `GET /competition` returns `Competition.competitors[].personRef`, so the UI
  can tell whether the person is entered — one read per competition.
- `GET /entries` requires a `CompetitionRef`, so there is no cross-competition
  entry read either.
- Observed at SoarScore2 `78579f9` (2026-11-11).

### Why it matters to the UI

`competitor-refinements.md` defaults the competition list to "My competitions".
With no cross-competition read, the UI folds `/competition` for each competition
to learn which the person is in — the payload cost recorded in
`kanban/tech-debt.md` ("the landing folds `/competition` for each of today's
competitions"). Counting today's is cheap; counting the whole list is not.

**More pressing since 2026-12-27** (`my-competitions-by-default.md`): "My
competitions" is now the list's default for everyone, at any date, so opening
the list reads `/competition` for every competition the person doesn't
organise. The deployed engine still had no such read that day.

### Proposed shape (SoarScore2 to settle)

- `GET /my-competitions` (or a filter on `/competitions`), authenticated,
  returning the competitions the person holds a competitor entry in; a
  `Competitor`/`Withdrawn` state per row would let the UI mark withdrawn ones.
- Optionally `GET /my-entries` (competition, phase, round, task-round) for a
  "catch up" list across competitions.

### Design questions

- Should withdrawn entries count? The UI currently treats a withdrawn entry as
  not own-first (`isLiveCompetitor`).
- Does it belong on `/competitions` (a `MineOnly` flag) rather than a new
  route?

### Acceptance

- One authenticated read returns the person's entered-in competitions across
  dates; an unlinked or role-less person gets an empty list, not an error.
- The UI's "My competitions" filter can drop its `/competition` fold.

## What shipped

`SoarScore2/kanban/completed/my-competitions-read.md`, commit `f07799d` on
branch `story/my-competitions-read`. **Not yet on its `master`, nor deployed,
when this was built (2026-12-28):** this UI change must not be merged before
both, or the list can't find the person's competitions and CI's `api:check`
and e2e jobs fail.

- `GET /my-competitions`, no parameters: one row per competition the caller is
  a competitor in, at any date, `{ competitionRef, competitorRef, withdrawn }`.
- Withdrawn registrations are included and flagged. Someone with no linked
  person, or in no competition, gets an empty list. Roles don't matter.
- `/competitions` and `/competition` are unchanged.
- The optional entries read wasn't built; it is
  `SoarScore2/kanban/backlog/my-entries-read.md`. No screen here asks for it.

## Plan, as built

- **WI-1, one read for "mine"** (`src/competitions/myCompetitions.ts`,
  `src/common/queries.ts`): `useEnteredIn` asks `/my-competitions` once and
  leaves out withdrawn rows. The landing decides from that and the summary's
  capture policy. No `/competition` is read for either any more. The list waits
  for the one read, then shows everything together, so cards no longer move; if
  it fails, the organised ones still show, with a notice and a retry.
  Registering or withdrawing a competitor re-reads it (law 7).

Serves **C1**, **C6**, **O1** and **D1**, as `my-competitions-by-default.md`.

**End-to-end:** none new; `e2e/competition-day.spec.ts` drives the landing
through the real read, so the suite is run against an engine that has it.

## Verification

- `npm run lint`, `format:check`, `build` and `npm test` (1042) pass.
- `npm run e2e` against an engine built from `f07799d`: 87 pass, 23 skipped by
  design (the phone-only class forms).
- `src/api/schema.d.ts` was generated from that same build; the only change is
  the new path and type. `npm run api:check` can't pass until it is deployed.
- Browser check as Tama at 375 px and 1280 px against that engine: a past
  competition is listed, a withdrawn one and one Tama isn't in are not, from one
  `/my-competitions` read and no `/competition` read. No sideways scroll.
- `ui-reviewer`: no law breaks; every finding fixed.
