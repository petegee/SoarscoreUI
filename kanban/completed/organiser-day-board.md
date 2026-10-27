# Story — The organiser's day board (Organise)

**Status:** Complete, built 2026-10-27 · **Raised:** 2026-10-02 (LADR-0001) · **Planned:**
2026-10-27 · **Owner decisions:** 2026-10-27

## What

The organiser's view of the day as it unfolds, and the Contest Director's
interventions that change results:

- **Outstanding scores** across every task-round: who isn't recorded, and
  which values are missing. This is the chase list for "all in before the
  day ends".
- **Task-round lifecycle:** reopen (with a reason) and annul (with a reason).
  Completing is already built.
- **Corrections and rulings:**
  - annul an entry;
  - entry and competition penalties;
  - tie-break outcomes.
- **Results' fix links** point at the screens this story builds.

### Already built elsewhere

These were in the original stub. Other stories have since built them, so
they're out of scope here:

- **Finalise:** `src/results/FinaliseCompetition.tsx` on Results
  (`results-and-standings.md`).
- **Complete a task-round:** on the task-round's results page, and "Complete
  all rounds" in the finalise dialog (`src/results/queries.ts`).
- **History:** `organise/history` (`competition-event-history.md`).

### Split out

- **Reflights and reflight rulings** are their own story, `reflights.md`
  (owner, 2026-10-27).
- **Per-round parameters** stay in `per-round-parameters.md`, off this board
  (owner, 2026-10-27).

## Why it matters

In v1 the Organiser also holds the Contest Director's authority. These are
the interventions that change results, and the chase list is how the
organiser gets every score in before the day ends. Without them, a
reflight, a penalty or a faulty round can't be recorded, and Results can
only explain a refusal (`score.reflightRequiresRuling`), not fix it.
Reflights themselves follow in `reflights.md`.

## Before starting

- **Read** integrators guide §1 ("The one law"), §7 in full (7.1–7.10), and
  §8.3.
  - Every correction is legal whenever the fact is known, including after a
    task-round is complete or the competition is finalised (law 6). Nothing
    here is gated on state except the structural refusals the engine names.
- **Who acts.** Every command here is organiser-only in the engine
  (`SoarScore2/src/Soarscore.Application/Auth/CommandPolicyTable.cs:65-73`,
  `:91-92`). `src/shell/access.ts` hides them from others, and the screens
  still handle `auth.*`.
- **`by` and `reason`.**
  - `reason` is required wherever the API asks for it.
  - `by` follows `FinaliseCompetition.tsx`: the signed-in person's name, or
    a typed name when there isn't one.
- **Law 4.** Penalties come from the class
  (`GET /class-definition` `penalties`: `infractionType`, `permittedScopes`).
  Tie-break choices come from the engine's `TieBreakDirective`. Never
  branch on a class.
- **Law 5.** One action, one command, named as the API names it.
- **The recording read.** The chase list starts on the per-task-round
  `/task-round-recording` reads that `useRecordings` already makes. When
  `ss_competition-recording-read.md` lands, it moves to the one read. It
  doesn't wait on it.
- **Owner decisions** (2026-10-27):
  1. **Where it lives.**
     - The board is a new page, `organise/day`, linked from the setup page
       beside the draw and history (Organise has no tabs; each is its own
       route in `src/router.tsx`). It holds the chase list, task-round
       reopen and annul, and competition penalties.
     - Each other correction sits on the screen that shows what it
       corrects, and the board links there:
       - annulling an entry and entry penalties on the pilot's Score page
         (`src/score/PilotPage.tsx`), for organisers;
       - tie-break outcomes on Results, beside the pending tie.
  2. **Reflights split** into `reflights.md`. This story ships WI-1 to WI-4,
     WI-6 and WI-7.
  3. **Per-round parameters stay apart**, in `per-round-parameters.md`.

## Engine facts

Read in SoarScore2 on 2026-10-27 (`master` at `d31afb3`) and in the UI's
generated `src/api/schema.d.ts`:

| Act | Command | Body (besides the coordinate) |
|---|---|---|
| Reopen a task-round | `/reopen-task-round` | `reason`; Complete or Annulled → Drawn |
| Annul a task-round | `/annul-task-round` | `reason`; contributes 0, doesn't count for drops or finalisation |
| Annul an entry | `/annul-entry` | `entryRef`, `reason`, `by` |
| Entry penalty | `/record-entry-penalty` | `entryRef`, `infractionType`, `scope` (`Flight`, `Entry`, `TaskRound` or `Competition`), `by` |
| Competition penalty | `/record-competition-penalty` | `competitorRef`, `infractionType`, `scope`, optional `taskRound`, `by` |
| Tie-break outcome | `/record-tie-break-outcome` | `phaseOrdinal`, `directive`, `placings` (`competitorRef`, `placeInGroup`), `reason`, `by` |

- Pending ties come from `/competition-pending-tie-breaks`, which Results
  already reads (`usePendingTieBreaks`).
- **Task-round states.** `TaskRoundState` is `Drawn`, `InProgress`,
  `Complete` or `Annulled` (`Competition.cs:106`), but no event sets
  `InProgress`: completing, annulling and reopening set the other three
  (`:691`, `:702`, `:713`), and drawing sets `Drawn`. The board shows
  whatever state the engine reports and offers reopen and annul by the
  rules below, never by a state it expects.
- **Reopen and annul rules** (`Competition.cs:2340-2384`):
  - annul is refused only when already annulled
    (`annulTaskRound.alreadyAnnulled`), so a complete task-round may be
    annulled;
  - reopen is accepted only from `Complete` or `Annulled`, to `Drawn`
    (`reopenTaskRound.notClosed` otherwise);
  - both need a reason (`ReasonGiven`);
  - reopening leaves any finalisation alone, so declared and derived
    results may then differ, which Results already shows.
- **The recording read** (`TaskRoundRecordingView.groups[]`) gives, per
  group, `notRecordedCompetitorRefs`,
  `recordedWithoutFlightCompetitorRefs` and `metricGaps`. Each gap is per
  entry, then per flight (`FlightGapsView`), with `missingMetrics` (not
  recorded, which may be fine where the class assumes a value) and
  `awaitingCapture` (what holds the score up). The read's `metrics` carry
  only `name` and `whenNotRecorded`, so labels come from
  `GET /class-definition`, as on the Score pages.
- Verify the engine's refusal codes for each command in
  `SoarScore2/src/Soarscore.Application/Commands/` before building its
  screen, and test each refusal the screen handles (ui-review Q3).

## Plan

- **WI-1 — The chase list.** A day board at `organise/day` (decision 1):
  - every drawn task-round, in contest order, with its state from
    `/competition`;
  - under each, from `/task-round-recording`: who isn't recorded
    (`notRecordedCompetitorRefs`), who is recorded without a flight
    (`recordedWithoutFlightCompetitorRefs`), and each flight's values that
    hold a score up (`metricGaps` → `awaitingCapture`), named with the
    class's metric labels;
  - each pilot links to their Score page in that task-round, to enter or
    correct it;
  - facts, never verdicts: nothing says "complete" or "done" (the engine's
    view states only what's recorded). A task-round with nothing outstanding
    says so in those terms;
  - polled like the Score list (30 s); see `ss_competition-recording-read.md`.
- **WI-2 — Reopen and annul a task-round.** On the board's task-round rows,
  each with its reason, one command each, in an inline confirm. Annul is
  offered unless the task-round is annulled; reopen when it's complete or
  annulled (Engine facts). Re-read the
  competition, standings and recording after each.
- **WI-3 — Annul an entry, and entry penalties.** On the pilot's Score page
  for organisers (decision 1):
  - annul with a reason;
  - a penalty picked from the class's penalties, with a scope from the
    penalty's `permittedScopes`;
  - an annulled entry shows as annulled, with its reason.
- **WI-4 — Competition penalties.** On the board, per competitor,
  optionally against a task-round, from the class's penalties.
- **WI-5 — Reflights:** moved to `reflights.md` (decision 2). The number
  stays retired here so citations don't shift.
- **WI-6 — Tie-break outcomes.** On Results, beside each pending tie
  (decision 1): record the outcome with its directive, placings and
  reason.
- **WI-7 — Results' fix links.** Point `src/results/RefusalNotice.tsx` at the
  screen for each refusal this story builds (annulling an entry,
  re-recording a penalty, a tie-break). A reflight-ruling refusal keeps
  the Organise link until `reflights.md` builds the ruling. Tick the
  tech-debt item "Results' refusal notice sends organisers to Organise, not
  to the fix" for what this covers, and leave the reflight case open,
  citing `reflights.md`.
- **WI-8 — Tests and checks:**
  - Vitest through the screen for each command, its body and the re-reads
    that follow it, and each refusal the screen handles;
  - the 375 px check on every screen touched;
  - the end-to-end spec below.

**End-to-end:** new spec `e2e/organiser-day.spec.ts`. These acts change
what the engine computes, and the chase list depends on one person's capture
showing for another, which `fakeEngine.ts` can only imitate. The spec covers:

- a competitor's capture leaving the chase list;
- annulling an entry, which changes the standings;
- annulling and reopening a task-round;
- one entry penalty, which changes the score;
- one tie-break outcome, if the e2e engine's data can produce a tie;
  otherwise Vitest covers it, and the spec says so.

Reflights join it in `reflights.md`.

## As built (2026-10-27)

- **WI-1:** `src/organise/DayBoardPage.tsx` at `organise/day`, linked
  "Day board →" from the setup page. Each drawn task-round is a card with
  the engine's state, "n of m not recorded", and who it waits on
  (`src/organise/day.ts` `outstanding`). Waiting means: no entry, no
  flight, or a flight's `awaitingCapture` (values the class assumes aren't
  listed). Each pilot links to their Score page. Polled every 30 s, one
  recording read per accepted task-round (`useRecordings`).
- **WI-2:** reopen and annul on each card, each with its reason in an
  inline confirm. One command each (`useTaskRoundRuling`), offered by the
  engine's rules (`mayReopen`, `mayAnnul`).
- **WI-3:** `src/score/EntryRulings.tsx`, the Rulings section on the
  pilot's Score page, for organisers. It reads `/task-round-entries` for
  the pilot and shows each entry: an annulled one with its reason, who
  ruled and when; a live one with "Annul entry…" and "Record a penalty…"
  (Flight or Entry scopes the class permits).
- **WI-4:** "Penalties against a pilot" on the board. It lists
  `/competition`'s penalties and records one (TaskRound or Competition
  scope, optional task-round). The engine's
  `recordPenalty.zeroEffectRequiresTaskRound` is explained, not
  pre-empted.
- **WI-6:** `src/results/TieBreakOutcomes.tsx`, "Ties to settle" under the
  standings for organisers. For each pending tie: places within the tie,
  a reason, and the engine's own directive sent back.
- **WI-7:** `ScoreRefusal.fixAt` (`src/results/refusals.ts`): an
  unanchored zeroing penalty links to the day board, an entry the engine
  can't score links to Score, and everything else links to Organise
  setup, including the reflight rulings that `reflights.md` will take.
- **Shared:** `src/common/penalties.ts` holds the class's penalties as
  choices, and `penaltyName`, which puts the infraction type into words
  and is now also used by the detailed results. `src/shell/RecordedBy.tsx`
  is the "who ruled" field, as `FinaliseCompetition` does it.
  `resultKeys` (`src/common/queries.ts`) is every read a ruling re-reads.
  Engine refusals are in `explainCommandFailure`.
- **WI-8:** Vitest in `src/organise/dayBoard.test.tsx`,
  `src/score/entryRulings.test.tsx` and `src/results/results.test.tsx`,
  with the fake engine's new commands. `e2e/organiser-day.spec.ts` covers
  the four acts above against the real engine; the tie-break is left to
  Vitest, and the spec says why (the seeded F5J's first phase states no
  tie-break). Checked at 375 px against the local engine: the day board
  and the pilot page's Rulings. The e2e phone project covers both again.
  Results' "Ties to settle" has no pending tie to show in either engine,
  so it's in tech-debt.md. 764 Vitest tests and 14 e2e tests pass.
- **Review:** the `ui-reviewer` found no law breaks. Fixed: an entry
  penalty now says what it recorded, refusal tests for annulling an entry,
  competition penalties and tie outcomes, plain copy for scope, directive
  and placing refusals, reflight roles in words, and a load failure shown
  in place of the Rulings. Recorded in tech-debt.md: focus and
  announcements after a ruling, field-tied input messages, the Score link
  for an unscorable entry, and the ties' 375 px check. Kept as is: the
  ruling buttons are 30 px (`size="xs"`), above the 24 px minimum. They
  are rulings, not the field capture that needs the larger targets.
