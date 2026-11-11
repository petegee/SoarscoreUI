# Story — The CD's discretionary penalties (Organise)

**Status:** In progress (started 2026-11-11; unblocked by `ss_discretionary-penalties.md`) ·
**Raised:** 2026-10-27 (owner request)

## What

Let the Contest Director (the Organiser, in v1) record a penalty the class
doesn't list: unsporting behaviour, cheating, dangerous flying, or any other
ruling the CD makes in the moment. The CD says:

- who it's against, and optionally the task-round it belongs to;
- what it costs: points deducted, a zeroed flight, round or task, or
  disqualification;
- why, in their own words, so Results and the event history can show the
  reason.

It sits beside the class penalties already on the day board ("Penalties
against a pilot", `organiser-day-board.md` WI-4), and Results shows it with
its reason.

## Why it matters

CIAM General Rules `C.19.1` lets the CD impose penalties "up to
disqualification" for infringements, dangerous flying, cheating or unsporting
behaviour (SoarScore2 `docs/rules/00-general-rules.md` §6). National rules
add more discretionary zeros (`NZ.4.17(c)`, `NZ.4.17(f)`). Today the UI can
only record a penalty the class declares, with the effect the class fixes, so
a CD who rules on conduct has nowhere to record it. The result stays wrong,
or gets fixed outside the system.

## Before starting

- **Engine first (landed).** `ss_discretionary-penalties.md` shipped
  `POST /record-discretionary-penalty` (`competitionRef`, `competitorRef`,
  `taskRound` nullable, `effect` as `PenaltyEffectSpec`, `reason` required,
  `by` nullable). A `Penalty` now has `infractionType` null and
  `discretionary` + `reason` set when it is one. `GET /competition-penalties`
  lists them with effect, amount, reason and recorder, but names no
  task-round and no competitor id.
- **Engine refusals to explain:** a `ZeroRound` or `ZeroTask` effect needs a
  task-round; `Disqualify`, `ZeroRound`, `ZeroTask` take no points. The engine
  decides; the form only surfaces its refusal (`explainCommand.ts`).
- **Law 3.** The CD types the points to deduct; the engine applies them.
  The UI never adds up the effect itself, and shows the standings the
  engine returns after the command.
- **Law 4.** Whatever the engine ships (a class-independent penalty, or
  one each class declares) is read from the engine, never branched on by
  class.
- **Law 5.** One command, named as the API names it. A disqualification is
  the same command with a different effect, not a separate flow.
- **Vocabulary.** "Discretionary penalty" is a working name. The engine's
  glossary settles the term (CLAUDE.md, "The domain vocabulary is
  SoarScore2's"); rename this story's wording to match when it lands.
- **Related debt.** `tech-debt.md` "The day board's rulings drop focus" and
  "The rulings' missing-input messages sit apart from their fields" apply to
  this panel too; build it so it doesn't add to them.

## Plan

**End-to-end:** none, because Vitest with the fake engine covers the form,
its refusals and the lists; the engine's own acceptance tests cover the
scoring effect. Run `npm run e2e` anyway, since the day board is a screen a
journey drives.

- **WI-1** Mutation `useRecordDiscretionaryPenalty` in
  `src/organise/queries.ts` for `/record-discretionary-penalty`, refetching
  the competition and result keys as `useRecordCompetitionPenalty` does.
- **WI-2** Day board form "Record a conduct ruling…" beside "Record a
  penalty…" in `CompetitionPenalties` (`src/organise/DayBoardPage.tsx`): pilot,
  effect (the engine's `PenaltyEffect` values, in words), points only for
  `DeductPoints`, optional task-round, a required reason, and the recorder's
  name. One command, named as the API names it (law 5). Refusals via
  `explainCommandFailure`; add the new `code`s to `explainCommand.ts`. Build it
  so the focus and missing-input debt isn't added to.
- **WI-3** The recorded-penalties list on the day board reads
  `/competition-penalties` instead of `competition.penalties`: shows effect,
  amount and reason for a discretionary row, the infraction name for a class
  row. Remove the interim "Discretionary penalty" fallback.
- **WI-4** Results' detailed view shows a discretionary penalty with its
  effect and reason. `logPenalties` (`src/results/penalties.ts`) skips
  penalties with no `infractionType`, so teach it `discretionary` and `reason`
  from the event log, which still places a penalty at its round.
- **WI-5** Tests (Vitest, fake engine): the form's validation and command
  body, one test per refusal shown, the list, the Results row; 375 px check;
  `ui-reviewer`; reconcile `tech-debt.md`.
