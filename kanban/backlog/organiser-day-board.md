# Story — The organiser's day board (Organise)

**Status:** Backlog · **Raised:** 2026-10-02 (LADR-0001) · **Planned:**
2026-10-27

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
  - reflights: append a reflight group, assign spots, open Entitled and
    Filler entries, and capture onto them;
  - reflight rulings;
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

## Why it matters

In v1 the Organiser also holds the Contest Director's authority. These are
the interventions that change results, and the chase list is how the
organiser gets every score in before the day ends. Without them, a
reflight, a penalty or a faulty round can't be recorded, and Results can
only explain a refusal (`score.reflightRequiresRuling`), not fix it.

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
  Reflight and tie-break choices come from the engine's
  `ReflightSelection` and `TieBreakDirective`. Never branch on a class.
- **Law 5.** One action, one command, named as the API names it. Reflights
  are several acts (append a group, assign spots, open entries, capture),
  each with its own button, not one "Reflight" button.
- **The recording read.** The chase list starts on the per-task-round
  `/task-round-recording` reads that `useRecordings` already makes. When
  `ss_competition-recording-read.md` lands, it moves to the one read. It
  doesn't wait on it.
- **Owner questions** (settle before WI-1):
  1. **Where it lives.** A Day tab in the competition's Organise area
     (`organise/day`), next to setup, the draw and history? And do
     corrections live on the screens they correct (the pilot's Score page for
     an entry, Results for a tie), linked from the board?
  2. **Split reflights?** WI-5 is the largest piece. Make it its own story
     (a new "reflights" story) and ship WI-1 to WI-4 and WI-6 first?
  3. **Per-round parameters.** `per-round-parameters.md` asks whether
     binding them belongs on this board. Take it here, or keep it apart?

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
| Reflight group | `/append-reflight-group` | task-round coordinate, `members`, `reason` |
| Spots | `/assign-group-spots` | `groupRef`, `spots` (`competitorRef`, `spot`) |
| Reflight entry | `/open-entry` | `role` `Entitled` or `Filler`, `countsForRoundOrdinal`, `reason` |
| Reflight ruling | `/record-reflight-ruling` | `competitorRef`, `selection` (`ReflightSelection`), `reason`, `by` |
| Tie-break outcome | `/record-tie-break-outcome` | `phaseOrdinal`, `directive`, `placings` (`competitorRef`, `placeInGroup`), `reason`, `by` |

- Pending ties come from `/competition-pending-tie-breaks`, which Results
  already reads (`usePendingTieBreaks`).
- `/open-entry` is under the capture policy, not organiser-only
  (`CommandPolicyTable.cs:87`). Opening a reflight entry is still the
  organiser's act: the reflight group has to exist first.
- Verify the engine's refusal codes for each command in
  `SoarScore2/src/Soarscore.Application/Commands/` before building its
  screen, and test each refusal the screen handles (ui-review Q3).

## Plan

- **WI-1 — The chase list.** A day board at the place the owner chooses
  (question 1):
  - every drawn task-round, in contest order, with its state from
    `/competition`;
  - under each, from `/task-round-recording`: who isn't recorded, who is
    recorded without a flight, and the gaps that hold a score up
    (`AwaitingCapture`), named with the class's metric labels;
  - each pilot links to their Score page in that task-round, to enter or
    correct it;
  - facts, never verdicts: nothing says "complete" or "done" (the engine's
    view states only what's recorded). A task-round with nothing outstanding
    says so in those terms;
  - polled like the Score list (30 s); see `ss_competition-recording-read.md`.
- **WI-2 — Reopen and annul a task-round.** On the board's task-round rows,
  each with its reason, one command each, in an inline confirm. Re-read the
  competition, standings and recording after each.
- **WI-3 — Annul an entry, and entry penalties.** On the pilot's Score page
  for organisers (question 1):
  - annul with a reason;
  - a penalty picked from the class's penalties, with a scope from the
    penalty's `permittedScopes`;
  - an annulled entry shows as annulled, with its reason.
- **WI-4 — Competition penalties.** Per competitor, optionally against a
  task-round, from the class's penalties.
- **WI-5 — Reflights** (or its own story; question 2):
  - append a reflight group to a task-round, with its members and reason;
  - assign the group's spots;
  - open an Entitled or Filler entry for each member;
  - capture onto those entries, extending `score-capture.md`'s form, which
    captures only `Original` entries today;
  - record a reflight ruling where the class leaves the choice to the CD
    (`UndefinedRequiresRuling`).
- **WI-6 — Tie-break outcomes.** From Results' pending ties: record the
  outcome with its directive, placings and reason.
- **WI-7 — Results' fix links.** Point `src/results/RefusalNotice.tsx` at the
  screen for each refusal (a reflight ruling, annulling an entry,
  re-recording a penalty). This discharges the tech-debt item "Results'
  refusal notice sends organisers to Organise, not to the fix".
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
- one entry penalty, which changes the score.

Reflights and tie-breaks join it when they're built.
