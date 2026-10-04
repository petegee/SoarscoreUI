# Story — Results and current standings (Results)

**Status:** In progress (2026-10-04) · **Raised:** 2026-10-02 (LADR-0001)

## What

For anyone signed in:
- current standings (`/competition-result`);
- per-round results (`/task-round-result`);
- team standings (`/competition-team-result`) where team classification is on.

All of it is polled: every 15–30 s on phones, 5 s on a big screen. Standings
are marked provisional with how much of each task-round is recorded
(`/task-round-recording`). Pending tie-breaks appear as annotations.

Score reads that refuse by design are shown as an actionable state, not an
error page. For example, `score.reflightRequiresRuling` reads as "waiting on a
ruling" for viewers, with a link to the fix for organisers.

## Why it matters

Interim results and standings are announced during the day. The owner's v1
scope is "current standings, to what is known at that point only", which is
exactly what the engine derives.

## Before starting

- **Names** come from `/competition-roster`, which any signed-in caller may
  read (engine prerequisite 1, landed 2026-10-02).
- **Law 3 (no score arithmetic).** Render engine values as they arrive.
  Consider a lint rule that forbids arithmetic operators in the
  score-rendering module.
- After finalisation, show any gap between derived and declared results.
  Never reconcile them (integrators guide §8.3).

## Plan

**Scope.** The Results area end to end, for anyone signed in: the current
standings, how much of each task-round is recorded, each task-round's
results, pending tie-breaks, team standings where they exist, and the
declared results beside the derived ones once finalised. Out of scope, each
with a home:
- **A scoresheet** (pilots × rounds with drops marked). No read says which
  task-round scores were dropped; working it out would be score arithmetic
  (law 3). Not raised yet: it is a want, not a v1 need.
- **The fixes themselves** (rulings, annulments, tie-break outcomes). They are
  `organiser-day-board.md`. Results only explains a refusal and links an
  organiser to Organise.

**Decisions.**
- **D1, how scores are shown** (owner, 2026-10-04, settling the tech-debt
  item "Engine scores are shown with every digit"). One UI-wide display rule:
  at most 2 decimals, never padded (1000 stays 1000, an engine-rounded 987.3
  stays 987.3), no thousands separator. It is display only: placings and
  every comparison stay the engine's. Applies to every score, total, raw
  score and term the UI shows, Score area included.
- **D2, a big screen** is a viewport at least 75em (1200 px) wide: it polls
  every 5 s. Anything narrower polls every 20 s. A hidden tab doesn't poll
  (TanStack Query's default).
- **D3, order.** Standings follow the engine's `placing`; a place two pilots
  share reads "=2". Disqualified pilots (no placing) follow, then roster
  pilots with no result yet ("no result is not zero"). A task-round's results
  are listed group by group in draw order, the engine's `winnerRef` marked:
  never sorted by score, which would be a placing the engine didn't give.
- **D4, finalisation.** The declared results are the latest
  competition-scope finalisation on `/competition` (read per screen, never
  polled: only an organiser's act changes it). Each pilot's declared place and
  score sit beside the current ones, and a pilot whose place or score differs
  is flagged. Nothing is reconciled.
- **D5, refusals by design** (integrators guide §7.10) read as what the
  standings are waiting on. Organisers also get what to do and a link to
  Organise; that link moves to the right screen when the day board builds
  it (`tech-debt.md`).

**Engine facts** (SoarScore2 working tree at `d4b4189`; payloads checked
against the local engine in `mock` mode):
- **Every read here is open to any signed-in caller**
  (`src/Soarscore.Application/Auth/CommandPolicyTable.cs:93,98,111-115`).
- **`/competition-result`** (`ScoreCompetition.cs:63-72`) is
  `{ scores: [{ competitorRef, score, disqualified, placing }] }`, in no
  particular order (Roster check came back placed 3, 2, 1). `placing` is null
  when disqualified. Only competitors with an entry appear: a task-round
  nobody has entered is skipped (`ScoringService.cs:308`), and Draw day lists
  4 of its 7 pilots. Scores carry up to 28 significant digits
  (`1979.1873141724479682854311199`). Shared places are equal `placing`s
  (Draw day: two at 2).
- **`/task-round-result`** without `GroupRef` gives every group:
  `{ groupRef, results[], winnerRef, validCount, isAnnulled }`, each result
  with `role`, `state` (`Valid`/`NoResult`), `rawScore` (normalised),
  `preNormalisationScore`, `awaitingCapture` and `warnings`.
- **`/competition-pending-tie-breaks`** (`GetPendingTieBreaks.cs`) is
  `{ ties: [{ phaseOrdinal, competitorRefs, sharedPlace, directive }] }`,
  `directive.$kind` naming what settles it (`tiebreakFlyoff`,
  `additionalFullRound`, `classificationRounds`, `undefinedRequiresRuling`,
  …). `equalPlaces` is settled, so it never appears.
- **`/competition-team-result`** (`ScoreTeamStandings.cs`) is
  `{ derived, declared }`: `derived` is null when team classification is off
  (`:69`), `declared` is null until a competition-scope finalisation.
- **Finalisations** are on `/competition` (`finalisations[]`, each with
  `scope`, `revision`, `by`, `at`, `declaredResults[]` of
  `{ competitorRef, aggregate, placing, promoted }`). Declared aggregates are
  stored as decimal strings (SoarScore2 `ladr-0001-event-store.md` rule 6),
  so an unchanged result reads back identical.
- **Score reads refuse by design** (integrators guide §7.10):
  `score.reflightRequiresRuling`, `score.reflightShapeUnsupported`,
  `score.reflightDestinationUnresolved`, `score.reflightDestinationConflict`,
  `score.zeroEffectUnanchored`. Each fails the whole read.

**Work items:**

- **WI-1, the display rule** (`src/shell/formatScore.ts`), used by Results
  and by the Score area's `EntryResult.tsx`. Discharges the tech-debt item.
- **WI-2, reads** (`src/results/queries.ts`): `/competition-result`,
  `/competition-pending-tie-breaks`, `/competition-team-result` and
  `/task-round-result` (all groups), each polled at D2's interval. The
  recording view, `/competition` and the roster are the Score area's and
  setup's reads, shared through the query cache. A refusal by design isn't
  retried.
- **WI-3, routes.** `results` (standings) and
  `results/$phase/$round/$taskRound` (one task-round), both lazy-loaded. The
  stand-in (`src/areas/AreaPages.tsx`, `ComingSoon`) goes.
- **WI-4, standings.** Place, pilot and score per D3, marked provisional
  until finalised.
- **WI-5, completeness.** Each drawn task-round with how many of its pilots
  are recorded and its state, linking to its results. A draw not yet accepted
  says so.
- **WI-6, a task-round's results.** Per group in draw order: each pilot's
  score and raw score, "no result" with what it waits for, not recorded, or
  withdrawn; the winner marked; an annulled task-round or group said so.
- **WI-7, pending tie-breaks** as annotations on the standings: the shared
  place, who shares it, and what will settle it.
- **WI-8, team standings** when `derived` or `declared` exists: place, team,
  total and counting members.
- **WI-9, declared beside derived** (D4), for pilots and teams.
- **WI-10, refusals** (D5), on the standings and on a task-round.
- **WI-11, a lint rule for law 3.** `src/results/**` (tests aside) may not use
  arithmetic operators, `Math` or `reduce`.
- **WI-12, tests** (`src/results/results.test.tsx`), backed by the result
  reads in `src/test/fakeEngine.ts`.
- **WI-13, docs.** `docs/architecture.md`: the results route, what a big
  screen is, and the display rule (owner-approved with D1).
