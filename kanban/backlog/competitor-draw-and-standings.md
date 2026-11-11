# Story — Competitor's draw and standings (Results)

**Status:** Backlog · **Raised:** 2026-11-11 (UX review against
`docs/jobs-to-be-done.md`)

## What

The competitor shell's other two tabs (`competitor-shell.md`), each centred
on the person.

- **My draw.**
  - One row per task-round the person is drawn in, in draw order: round,
    task, group, spot, group-mates by name, and the one-line task summary.
  - A "hide completed" filter, on the engine's task-round state.
  - Completed rows show the engine's task-round result for the person's
    group, with them highlighted, linking to the full task-round results.
  - Optional: how many times they meet each pilot, from `/draw-matrix`.
- **Standings.**
  - Opens scrolled to the person's row, with their neighbours above and
    below.
  - A pinned bar keeps their place, total and field size in view
    ("You: =7th of 32 · 4,812"); tapping it returns to their row.
  - Phone-sized rows (place, pilot, total); tapping a pilot opens their
    round-by-round breakdown.
  - Provisional or finalised, completeness, shared places and pending ties
    as the engine says them. No result is not zero.
  - A team toggle when they're in a scoring team, their team highlighted.

## Why it matters

Serves **C4, C5, C6, C7, C8** (Competitor). A pilot wants their plan for the
day, who they're up against and where they stand, on their phone. Today the
draw has no pilot view, and standings start at first place with nothing
marking the person.

## Before starting

- **Depends on** `competitor-shell.md` (the tabs).
- **Law 3.** No gap to the next place and no head-to-head tallies. Show the
  engine's values side by side; a derived figure would be an `ss_` story.
- **Not "up next".** My draw shows the plan; the pilot matches it to what's
  called on the field (`kanban/deferred-decisions.md` "No run-control").
- **Reads:** `/competition` (draw and groups), `/competition-roster`,
  `/competition-result`, `/task-round-result`, `/task-round-recording`,
  `/competition-team-result`, `/draw-matrix`. Poll as the other live views
  do (`docs/architecture.md` §7).
- **Reuse** `src/results/standings.ts` (rows already in the engine's order).
- **End-to-end:** decide at start.

## Plan

The competitor shell's other two tabs (`competitor-shell.md`), each centred on
the signed-in competitor, plus the per-pilot breakdown the Standings rows open:

- **My draw** — `/competitions/$competitionId/my-draw`;
- **Standings** — `/competitions/$competitionId/standings`;
- **a pilot's breakdown** — `/competitions/$competitionId/results/pilot/$competitorId`.

All three are read-only: no commands (law 5). The pages and their pure helpers
live under `src/results/**`, so the law-3 lint rule (`eslint.config.js`) covers
their score rendering and `standings.ts` is reused in place. My draw is a
read-only view of the draw, not an organiser screen; it still belongs with
Standings because both render the engine's results.

### Before starting, settled

- **Depends on `competitor-shell.md`** (planned). That story adds the bottom
  tabs (`src/shell/CompetitorTabs.tsx`), the `ownFirst` / `canEnterOwnScores`
  access rules, `ScoreGate`, the task summary (`src/common/taskSummary.ts`), and
  moves the shared binding lookups to `src/common/parameters.ts`. This story
  changes `CompetitorTabs.tsx`'s Standings target and adds its My draw tab
  (WI-8), and reuses `taskSummary`. Nothing here can be built before it lands.

- **My draw — where the person's rows come from: `/competition` +
  `/competition-roster`, no recording read.**
  - `/competition` (the folded record, read once per screen, never polled —
    `docs/architecture.md` §7) carries the draw: `phases[].rounds[].taskRounds[]`,
    each with its `state` and `groups[]`; a `Group` carries `competitorRefs[]`
    (its members) and `spots?[]` (`GroupSpot { competitorRef, spot }`, set by
    `/assign-group-spots`). So one read gives the person's drawn task-rounds,
    their group, group-mates and spot. `/competition-roster` turns member refs
    into names and numbers (shared key, no extra call).
  - The person's competitor id is `competitorEntry(person, competition).id.value`
    (`src/shell/access.ts`); `groupOf(taskRound, id)` (`src/common/taskRounds.ts`)
    finds their group; `drawnTaskRounds(competition)` gives draw order. Rows are
    the drawn task-rounds holding the person, in that order.
  - **No `/task-round-recording` read.** The queue in `competitor-shell.md` reads
    the recording view for status *and* spots; My draw needs neither status nor
    anything else the recording carries, so it reads spots off the draw group
    (`group.spots`), which is the same data (`TaskRoundRecording.cs:349`). One
    fewer polled read per task-round.

- **My draw — the meeting counts: in, and *not* from `/draw-matrix`.**
  - `/competition` already carries
    `pairwiseCoOccurrence: {competitorA, competitorB, count}[]`
    (`CompetitionView`, `GetCompetition.cs:42`), computed by the same
    `PairwiseCoOccurrence.ComputeEntries` as `/draw-matrix`'s aggregate
    `entries` (`GetDrawMatrix.cs:176`). So "how often I meet each pilot" costs
    **no extra read** and never needs `/draw-matrix`.
  - Decision: **in**, per group-mate — each row's group-mate shows the count of
    groups the pair shares across the draw ("Meets 3×"). A current group-mate's
    count is always at least 1 (this task-round counts), so no zero rows. The
    count is the engine's (law 3): no win/loss or head-to-head derivation.
  - `/draw-matrix` is **out**: it is the organiser draw-review read, refused
    when no phase exists (`drawMatrix.phaseNotFound`), and adds only the
    per-task-round partitioning and summary figures My draw doesn't show.

- **My draw — the "hide completed" filter.**
  - On the engine's task-round state, `Drawn | InProgress | Complete | Annulled`.
    "Completed" is `isClosed` (`src/common/taskRounds.ts`: `Complete` or
    `Annulled`) — the states that take no new entry.
  - **Default off** (show every task-round the person is drawn in).
    `docs/jobs-to-be-done.md` C4 reads "every task-round I'm drawn in", and C7
    wants a completed group's result; nothing is hidden until the pilot asks.
    The control is a Mantine `Switch` labelled "Hide completed rounds"; on,
    closed rows drop out.
  - The state is as of the `/competition` read (never polled): a round
    completing mid-session moves under the filter on the next refetch, exactly
    as `ResultsHome`'s Rounds list behaves. Recorded in `tech-debt.md` (WI-10).

- **My draw — a completed row's result: `/task-round-result`, polled.**
  - For the person's closed task-rounds only, read `/task-round-result` (all
    groups) with `useTaskRoundResults(refs, poll)` (`src/results/queries.ts`),
    polled at the results interval (20 s, 5 s on a big screen, `usePollInterval`),
    so an amendment or a ruling shows. The person's group is the group whose
    `results[]` holds their `competitorRef`; the row shows it compactly — each
    group-mate's normalised score (`formatScore`), the engine's `winnerRef`
    marked, the person highlighted — and a link to the full task-round results
    (`/competitions/$competitionId/results/$phase/$round/$taskRound`). No sum,
    and no within-group placing the engine didn't give (law 3).
  - A refused read (`score.*`, `docs/architecture.md` §5) reads as a short line,
    not a broken row; reuse `scoreRefusal` and the words in
    `src/results/refusals.ts`.

- **Standings — opens at the person's row, with a pinned bar.**
  - Rows are `standingRows(standings, roster, ties, finalisation)`
    (`src/results/standings.ts`, reused unchanged) — the engine's placing order,
    shared places ("=2"), "DSQ", then "no result yet" (no result is not zero).
  - The person's row is the one whose `competitorId` is their competitor id. On
    first render the row scrolls to centre (`scrollIntoView({ block: 'center' })`
    on a ref), unless the person has already scrolled. `src/router.tsx` sets
    `scrollRestoration: true`, so the scroll must run after the rows render and
    must not fight restoration on a back-navigation (checked in WI-11).
  - **Pinned bar** (sticky under the header): `You: =7th of 32 · 4812`, from the
    person's row's `place`, the row count (field size — a count of competitors,
    not score arithmetic) and `formatScore(row.score)`; "No result yet" when the
    row has none. Tapping it scrolls back to the row. The place gets its ordinal
    suffix through `formatPlace` (WI-7), display only.

- **Standings — tapping a pilot opens their round-by-round breakdown.**
  - New page (WI-6) at
    `/competitions/$competitionId/results/pilot/$competitorId`. It reads
    `/competition` (the draw, once), `/competition-roster`, the standings (the
    pilot's total and place) and `/task-round-result` for each task-round the
    pilot is drawn in (polled), and shows one line per task-round with the
    engine's raw and normalised score for that pilot, or why there is none. **No
    scoresheet**: no dropped-score marking (no read says which scores were
    dropped) and no per-round totals (adding is law 3). The engine's final total
    only. A `deferred-decisions.md` entry records this (WI-10).

- **Standings — provisional/finalised, completeness, shared places, pending
  ties.**
  - All reused as `ResultsHome` renders them: the Provisional badge / "Finalised
    … by …" line, `latestFinalisation` with the declared-beside-derived notes,
    the pending-tie annotations (`settledBy`), and shared places. "Completeness"
    is the Provisional marker plus the engine's declared-vs-derived note — the
    competitor view does not repeat the Rounds completeness list or the full
    Teams table; a "Full results" link opens `/results` for those (R1/R2/R3 stay
    the Results viewer's). Recorded as a decision so a reviewer sees it was
    weighed.

- **Standings — the team toggle (`/competition-team-result`).**
  - Shown only when the person holds a scoring-team membership
    (`competition.scoringTeamMemberships`, matched by their competitor id —
    `scoring-teams.md`). A `SegmentedControl` switches Individual | Teams. Teams
    are `teamRows(teamStandings, roster)` (reused), the person's team (the
    membership's `teamRef`) highlighted; the pinned bar follows the toggle
    (`Your team: 3rd of 8 · …`). Read through `useTeamStandings`
    (`/competition-team-result`, polled); `derived` null and no `declared` hides
    the toggle. No organiser controls (finalise, tie-break outcomes) — an
    organiser-competitor gets the organiser frame (`ownFirst` excludes
    organisers), so this screen is the competitor's.

- **Law 3 boundaries.** No gap to the next place (no subtraction), no
  head-to-head tally, no projected placing. The meeting count is the engine's
  count of shared groups, not a win/loss tally. Every score and total goes
  through `formatScore`; the pages sit under the law-3 lint rule.

- **Law 6 boundaries.** My draw shows the plan in draw order and never says what
  is flying, "up next" or "your turn" (`kanban/deferred-decisions.md` "No
  run-control"; `docs/jobs-to-be-done.md` "What the app does not know"). It shows
  the state the engine reports, and no time or order gate.

- **Routes and gating.**
  - New: `/competitions/$competitionId/my-draw`,
    `/competitions/$competitionId/standings`,
    `/competitions/$competitionId/results/pilot/$competitorId`, all lazy
    (`src/router.tsx`). `/standings` and `/my-draw` are children of
    `competitionRoute`; the breakdown is a child under the `results` path.
  - `CompetitorTabs`' Standings target moves from `/results` to `/standings`, and
    its My draw tab (absent until now) points at `/my-draw` (WI-8). The existing
    `/results` page is unchanged and stays the Results viewer's.
  - Each page gates on a live competitor: `isLiveCompetitor(person, competition)`
    (`src/shell/access.ts`), matching the Score area's gate. A person with no
    live entry (or a withdrawn one) gets a short notice with a link to Results,
    not a broken page. The engine still authorises every read; an `auth.*`
    refusal is handled as the other areas do.

- **Owner.** `docs/architecture.md` §4 lists the areas' screens and reads; the
  three new screens and the changed Standings tab belong there. That is a
  `docs/` edit, so it waits for the owner (WI-10). No law or LADR changes.

**End-to-end:** extends `e2e/competition-day.spec.ts`, because every value on
these screens is engine-computed (placings, shared places, the person's group's
normalised scores, meeting counts) and the journey already builds a competition
with Tama entered under `CompetitorsOnly` and scored. The new steps drive Tama's
My draw and Standings tabs and assert the engine's values;
`src/test/fakeEngine.ts` can only imitate them. `npm run e2e` runs because the
journey's screens change.

### WI-1 — Routes (`src/router.tsx`)

- Add `competitionMyDrawRoute` (`my-draw`), `competitionStandingsRoute`
  (`standings`) and `resultsPilotRoute` (`results/pilot/$competitorId`), each a
  `lazyRouteComponent` of its page (WI-3, WI-4, WI-6). Add them to
  `competitionRoute`'s children. No redirects: the existing `/results`,
  `/results/$phase/$round/$taskRound` and `/results/detailed` are untouched.
- A router test (in `src/shell/navigation.test.tsx`) that each path resolves to
  its page.

### WI-2 — The person's draw rows (`src/results/myDraw.ts`, `src/common/pairs.ts`)

- `src/common/pairs.ts`: move `pairKey` from `src/organise/draw.ts` and
  generalise `meetingLookup` to `{competitorA, competitorB, count}[]` (both
  `/draw-matrix` `entries` and `/competition` `pairwiseCoOccurrence` match),
  re-exported from `src/organise/draw.ts` so `DrawMatrix.tsx` and `DrawReview.tsx`
  don't change.
- `myDrawRows(competition, roster, competitorId): MyDrawRow[]` — one row per
  drawn task-round holding the person, in draw order: `ref`, `label`
  (`taskRoundLabel`), `groupOrdinal`, `spot` (from `group.spots`), `state`,
  `closed` (`isClosed`), `mates` (each `{competitorId, name, number, meetings}`,
  in the group's order, the person excluded; `meetings` from
  `pairwiseCoOccurrence` via `meetingLookup`), and `task`/`summary` (the task and
  `taskSummary` from `competitor-shell.md` WI-8). No arithmetic.
- `hideCompleted(rows, hide): MyDrawRow[]` — the filter over `closed`.
- Tests in `src/results/myDraw.test.ts`: draw order; a multi-task round's label;
  group-mates and their meeting counts; a spot present and absent; the filter; a
  person with no entry returns `[]`.

### WI-3 — The My draw page (`src/results/MyDrawPage.tsx`)

- Route `/competitions/$competitionId/my-draw`, gated on `isLiveCompetitor`.
- Reads: `useCompetitionRecord` (`/competition`, once), `useRoster`
  (`/competition-roster`), and `useTaskRoundResults(closedRefs, poll)` for the
  person's closed task-rounds (`poll` = `usePollInterval()`); no recording read.
- Renders `myDrawRows` as phone-sized rows: round, task and the `taskSummary`
  line; group and spot; group-mates by name with their meeting count; the
  engine's state badge. The "Hide completed rounds" switch filters `closed` rows.
- A closed row shows its group's result (the person highlighted, the winner
  marked) with a link to the full task-round results; a `score.*` refusal reads
  in plain words. An open row shows no result ("No result is not zero").
- A "Full results" link to `/competitions/$competitionId/results` for the whole
  picture.
- Tests in `src/results/myDraw.test.tsx`: the rows render in draw order; the
  switch hides closed rows; a closed row shows the group's scores with the person
  highlighted and links to the task-round; a non-competitor is told so.

### WI-4 — The competitor Standings page (`src/results/CompetitorStandingsPage.tsx`)

- Route `/competitions/$competitionId/standings`, gated on `isLiveCompetitor`.
- Reads: `useStandings`, `usePendingTieBreaks`, `useRoster`,
  `useCompetitionRecord` (once) — the same as `ResultsHome`'s Standings, at
  `usePollInterval()`.
- Renders `standingRows` as phone-sized rows (place, pilot, total); the person's
  row highlighted and scrolled to (WI-5's bar returns to it); each row a link to
  the pilot's breakdown (WI-6). Provisional badge / finalised line, shared
  places, pending ties and declared-vs-derived as the engine says them.
- A "Full results" link to `/results` for the Rounds completeness list, the Teams
  table and the detailed view.
- Tests in `src/results/competitorStandings.test.tsx`: the pinned bar's text; a
  shared place reads "=2"; provisional vs finalised; a pending tie annotation;
  "No result yet" not zero; a row links to the breakdown; a non-competitor is
  told so.

### WI-5 — The pinned bar and the team toggle

- `StandingsBar`: sticky, `You: =7th of 32 · 4812` (from the person's row and
  `formatPlace`), tapping scrolls to the person's row. The scroll uses a ref and
  `scrollIntoView`, once the rows are present, and leaves the person's own
  scrolling alone after the first.
- `TeamToggle`: a `SegmentedControl` (Individual | Teams) shown only when the
  person holds a `scoringTeamMembership`; Teams renders `teamRows` with the
  person's team highlighted, the bar showing `Your team: 3rd of 8 · …`. Read
  through `useTeamStandings` (polled).
- Tests alongside WI-4's.

### WI-6 — The pilot's breakdown (`src/results/PilotResultsPage.tsx`)

- Route `/competitions/$competitionId/results/pilot/$competitorId`, gated on a
  signed-in caller (any signed-in person may read results); no competitor gate.
- Reads: `useCompetitionRecord` (once), `useRoster`, `useStandings` (the pilot's
  total and place), and `useTaskRoundResults(refs, poll)` for each task-round the
  pilot is drawn in (polled). The pilot's group's result per round comes through
  a shared `pickResult`, moved from `DetailedResults.tsx` to
  `src/common/resultMetrics.ts` and reused by both.
- Renders the pilot's name, current place and total (`formatScore`), then one
  line per task-round: the label, the group, and the engine's raw and normalised
  score (or "Not recorded" / "No result" / "Withdrawn"), with awaiting-capture
  and warning lines as `TaskRoundResultsPage` shows them. **No sum, no drops, no
  per-round totals** (law 3); a back link to Standings.
- Tests in `src/results/pilotResults.test.tsx`: per-round engine scores; no
  arithmetic; a round with no result; the engine's total shown once.

### WI-7 — Place ordinals (`src/shell/formatPlace.ts`)

- `formatPlace(place: string): string` — the engine's place ("7", "=2", "DSQ",
  "") as people read it ("7th", "=2nd", "DSQ", "No result yet"), using
  `Intl.PluralRules('en', { type: 'ordinal' })` so no arithmetic runs under the
  law-3 lint. Display only; the engine's placing is unchanged.
- Tests in `src/shell/formatPlace.test.ts`.

### WI-8 — The tabs (`src/shell/CompetitorTabs.tsx`)

- Standings → `/competitions/$competitionId/standings`; add **My draw** →
  `/competitions/$competitionId/my-draw`. Enter is unchanged. Tests in
  `src/shell/navigation.test.tsx`: a live competitor's three tabs point at the
  three routes; the Standings tab no longer opens `/results`.

### WI-9 — Test support (`src/test/fakeEngine.ts`)

- `/competition` currently sends `pairwiseCoOccurrence: []`; compute it from the
  draw (the counts `drawMatrix` already builds) so the meeting counts render.
- `phaseRecord`'s groups carry `spots` (from `taskRound.spots`) so My draw shows
  spots.
- Reuse the existing task-round `state`, team memberships and classification; add
  only what a case needs.

### WI-10 — Inventories and follow-ups

- **`tech-debt.md`:**
  - My draw and the pilot breakdown read `/task-round-result` once per
    task-round (one per closed round; one per drawn round). A pilot-results read
    in the engine would make each one call; the engine answers it today, so no
    `ss_` story.
  - The competitor Standings and My draw read task-round state once
    (`/competition` is never polled): a round completing mid-session needs a
    refetch to move under the filter or show its result — the same as
    `ResultsHome`'s Rounds list.
- **`deferred-decisions.md`:** **No per-pilot scoresheet (dropped-score marking
  or per-round totals).** Decided 2026-11-11. The engine exposes no drop marking
  and no per-round totals, and adding scores is law 3; the breakdown shows the
  engine's per-round results and final total only. Reopen via an engine read.
- **New `backlog/` stub:** `results-row-links-to-pilot.md` — the Results
  viewer's standings rows should open the same breakdown (R2); split out so this
  story stays the competitor's.
- **`ss_` story:** none. The engine answers every read (the breakdown by N
  reads); nothing here needs an engine change.
- **Owner:** approve the `docs/architecture.md` §4 update naming the three
  screens and the changed Standings tab.

### WI-11 — Verify and ship

- `npm run lint`, `npm run format:check`, `npm run build`, `npm test`.
- `npm run api:check`: no engine change, so it passes unchanged.
- The 375 px check against the local engine, as Tama (a live competitor under
  `CompetitorsOnly`) and as Pete (organiser and competitor — the organiser
  frame, reaching the views by URL or not at all): My draw rows, the filter, a
  closed row's group result, the Standings scroll-to-row and pinned bar, a shared
  place, the team toggle, a pilot's breakdown. Confirm the first-render scroll
  doesn't fight `scrollRestoration` on a back-navigation.
- `npm run e2e` (the extended `competition-day.spec.ts`).
- `ui-reviewer` over the diff; fix or record each finding.
- Move to `in-progress/` with the status header when code starts (kanban skill,
  "Start a story", step 2); reconcile the inventories on completion.
