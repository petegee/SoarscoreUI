# Story — E2E journey: the rest of the organiser's day (Organise)

**Status:** Complete, built 2026-12-19 · **Raised:** 2026-12-18 (Playwright coverage review)

## What

Cover the director screens and commands no journey drives yet:

- **Completing a task-round** on its own (`CompleteTaskRound`), with capture
  then disabled until it is reopened;
- **competition-level and discretionary penalties**
  (`CompetitionPenalties`, `DiscretionaryPenaltyForm`), with the placing
  the engine computes afterwards;
- **event history** (`organise/history`) listing what the journey did, in
  order and with who did it;
- **per-round parameters and tapes**, where the class leaves them to be
  chosen, and a capture that uses the bound tape;
- **score cards** (`organise/cards`), once `score-cards-print.md` is
  complete. **Left for later:** `score-cards-print.md` is still in progress,
  so this story leaves score cards out; `e2e-score-cards.md` (backlog) holds
  them.

## Why it matters

Serves D2, D3, D8 and O3. The engine decides what each of these changes,
and event history is the record a dispute is settled from (D8). None of
these screens has had an e2e run against the real engine.

## Before starting

- **After** `e2e-foundations.md`.
- **Read** `tech-debt.md` for open debt on these screens (the flight-scope
  entry penalty, "Zero the task" without a task-round) so the journey
  doesn't pin down a known defect as correct.
- **Decide** whether this is one spec or one per screen.
- **End-to-end:** new spec `e2e/organiser-rulings.spec.ts`, or extends
  `e2e/organiser-day.spec.ts` if a step fits there.

## Plan

One spec, `e2e/organiser-rulings.spec.ts`, three tests, each on the phone and
desktop projects. Pilots Tama, Pete and Mere; each test seeds with
`drawnCompetition`.

- **WI-1 — completing a task-round, penalties, event history** (F5J, capture
  policy competitors only):
  - Pete scores Tama and Pete; Tama leads.
  - Complete the task-round from Run the day: the badge reads Complete, the
    action goes, and Mere's pilot page offers no form ("Scores can't be
    entered here"). Reopen with a reason: capture is offered again, Mere is
    scored and stands third.
  - A competition-scope class penalty against Mere is listed "(by Pete)".
  - A conduct ruling (deduct points) against Tama is listed, and the engine
    now places Pete, Mere, Tama. Only placings are asserted (law 3).
  - Event history: the competition stream lists completed, reopened and the
    two penalties in that order, each by Pete; search by reason finds the
    ruling; "Done by" Pete keeps every event.
- **WI-2 — a landing tape and a capture that reads it** (F5J): pick a
  catalogue tape on Details & settings, save, and the pilot's form offers the
  tape's readings instead of a distance box; the saved result names the tape.
- **WI-3 — per-round values** (the class is read from the engine's class
  list: the first with a CD-chosen per-round value, two or more allowed
  values and a task that uses it): the rounds show the class default; a value
  chosen for round 1 is kept for round 1 only; completing round 1 freezes its
  value and leaves round 2 editable. The fixture gained `taskRefs` and draws a
  catalogue class's rounds from its definition.
- **WI-4 — gates.** lint, format:check, build, test, `npm run e2e` twice,
  `ui-reviewer`.

**End-to-end:** new spec `e2e/organiser-rulings.spec.ts`.

**Scope note.** Score cards are left for `e2e-score-cards.md`. Known defects
on these screens are avoided, not pinned: the penalty on one entry (flight
scope sent without a flight) and "Zero the task" without a task-round are not
driven; the penalty list is asserted by pilot and scorer, not by task-round.
The class penalty is recorded with a task-round chosen, because the engine
refuses a deduction without one (`tech-debt.md`).

## Verification

- **Built** 2026-12-19. `npm run lint`, `format:check`, `build` and `npm test`
  (1000 tests) pass; `npm run e2e` passes 28/28 on three runs, the new spec on
  both projects.
- **Score cards left out** (`score-cards-print.md` is not complete): raised as
  `e2e-score-cards.md`.
- **Review:** `ui-reviewer` run. Fixed: the penalty scope is now waited for.
  Recorded in `tech-debt.md`: the per-round test's dependence on the seed,
  index-based selections. App findings recorded there too: the penalty form's
  Task-round hint, per-round values offered for tasks that don't use them,
  and an unbroken competition name widening the phone's navigation drawer.
- No viewport check: a test-only change.
