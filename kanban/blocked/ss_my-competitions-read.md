# Story — ss: a "my competitions" / "my entries" read

**Status:** Blocked (awaiting SoarScore2) · **Raised:** 2026-11-12 (from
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
