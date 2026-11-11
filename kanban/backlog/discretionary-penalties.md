# Story — The CD's discretionary penalties (Organise)

**Status:** Backlog (unblocked 2026-11-11 by `ss_discretionary-penalties.md`; the recorded-penalties list can use `/competition-penalties` once it is deployed) ·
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

- **Engine first.** The engine refuses any infraction type the class
  doesn't declare (`recordPenalty.infractionTypeNotDeclared`), and a penalty
  carries no reason and no CD-chosen cost. The change is
  `ss_discretionary-penalties.md`; this story waits on it, and its shape
  follows what ships there.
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
