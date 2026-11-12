# Story — ss: expose the normalised-score breakdown per entry

**Status:** Complete 2026-11-12 — landed in SoarScore2 (commit `74fa333`), and
the UI reads it · **Raised:** 2026-11-12 (owner: landing points missing from the
entry card)

## What

Expose, per competitor entry, the contributions a class applies **after**
normalising (its `scoreNormalised` terms) — for example the ALES landing
points — so the UI can show them per value instead of only folded into the
final score.

## Hand-over to SoarScore2

### What

`CompetitorTaskResultView` (`GET /task-round-result`) carries `rawScore`,
`preNormalisationScore` and the **pre-normalisation** `flights[].terms`
(`ScoreTermView`), but no breakdown of the class's `scoreNormalised` terms. Add
the normalised-term contributions per entry.

### Verified facts

- A task has two term lists: `score` (pre-normalisation) and `scoreNormalised`
  (post-normalisation), both `ScoreTerm[]` (`src/api/schema.d.ts` `Task`,
  `ScoreTerm` around line 8487).
- ALES 200 (`NZMAA Section 5 Soaring, October 2024 Rev 3.0`), task D: `score` is
  one `piecewise` on `flightTime`; `scoreNormalised` is a `conditional` whose
  `then` is a `lookup` on `landingDistance` — `upTo 0 → 0`, `upTo 1 → 50`,
  `upTo 2 → 45`, … `upTo 10 → 5`, else `0` — applied only when
  `damagedAndNotSafelyFlyable` and `touchedByCompetitor` are both false.
- `GET /task-round-result?CompetitionRef=01a1cc68-…&PhaseOrdinal=0&RoundOrdinal=1&TaskRoundOrdinal=1`
  returns, per entry, a single `flights[].terms` entry
  (`metricRef: "flightTime"`), with `preNormalisationScore` = the flight-time
  points and `rawScore` = the normalised score **including** the landing bonus:
  a pilot with a 1 m landing has `preNormalisationScore: 595`,
  `rawScore: 1050` (= 1000 normalised + 50 landing).
- `CompetitorTaskResultView` has no field carrying the `scoreNormalised`
  contributions (`src/api/schema.d.ts` `CompetitorTaskResultView`,
  `FlightScoreView`, `ScoreTermView`).
- Observed against the local engine, ALES 200 competition
  `01a1cc68-c9be-7f0b-b4aa-22f639eecdad`, 2026-11-12.

### Why it matters to the UI

The entry card (`src/score/EntryOutcome.tsx`) shows each recorded value with the
points the engine gave it, built from `flights[].terms`. It therefore shows a
blank Points cell for the landing, and the landing's 50 points appear only
inside the final score (1050). The UI cannot itemise them without the read:
computing them would be client score arithmetic (law 3) over reconstructed class
rules (law 4).

### Proposed shape (SoarScore2 to settle)

- Add the normalised-term contributions per entry, e.g.
  `normalisedTerms: ScoreTermView[]` (or `{ sequence, terms }[]`) to
  `CompetitorTaskResultView`, same shape as the pre-normalisation terms; and/or
- a per-entry breakdown that names the term and marks it as post-normalisation.

### Design questions

- One list per entry, or per flight?
- How does the UI tell a normalised term from a pre-normalisation one (a
  `phase`/marker, or a separate field)?
- Some landing terms have no `metricRef` (a lookup) — name the metric it read.

### Acceptance

- `GET /task-round-result` exposes each entry's normalised-term contributions;
  the UI can show the landing points beside the landing distance.

## What shipped

Landed in SoarScore2 on 2026-11-12 as
`kanban/completed/normalised-term-score-breakdown.md` (full track; commit
`74fa333`, red commit `2f25430`). Read in the SoarScore2 working tree the same
day.

- **`normalisedTerms` on each flight of `GET /task-round-result`.** Each
  `FlightScoreView` now carries `normalisedTerms: ScoreTermView[]` beside its
  pre-normalisation `terms` — the same shape (`termIndex`, `metricRef`,
  `metricConsumed`, `points`), projected verbatim from the engine's own
  `TermContribution`s. The engine already evaluated the class's
  `ScoreNormalised` terms per selected flight; it now carries them out on
  `GroupResult.NormalisedTermScores` instead of discarding them. Additive: no
  computed number moves.
- **The design questions, as settled:**
  1. **Per selected flight** — the grain the engine evaluates at and the grain
     the entry card joins recorded values at.
  2. **A separate field**, not a marker: pre-normalisation stays `terms`,
     post-normalisation is its own `normalisedTerms`, so the UI never switches
     on a phase flag.
  3. **The metric is named.** A conditional unwraps to its taken branch's
     metric, so the ALES landing term reads `metricRef: "landingDistance"`
     (`null` only for a `ConstantTerm`, which consumes none).
- **Absence, never zero:** a row the engine did not evaluate carries an empty
  array; a gated-out conditional term is still surfaced with the engine's own
  award (which may be `0`).
- **No exact-sum promise:** the points are added after normalising and the
  total is then re-rounded and floored, so the per-term points need not sum to
  the delta in `rawScore`.
- The UI's `schema.d.ts` regeneration and the entry-card change are the
  `entry-card-normalised-points.md` story's.
