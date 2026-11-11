# SS Story — Penalties at the CD's discretion

**Status:** Complete, landed in SoarScore2 (noted 2026-11-11) · **Raised:** 2026-10-27
(for `discretionary-penalties.md`)

## What

The UI story `discretionary-penalties.md` lets the Contest Director record a
penalty the class doesn't list (unsporting behaviour, cheating, dangerous
flying), choosing what it costs and saying why. The engine can't record one
today. This asks SoarScore2 for it.

## Blocking note

- **`discretionary-penalties.md` waits on it.** Nothing else does: class
  penalties already work on the day board and the Score page.
- **When it lands**, regenerate `src/api/schema.d.ts`, record what shipped
  here, complete this story and move `discretionary-penalties.md` on.

## Hand-over to SoarScore2

### What

Let an Organiser record a penalty against a competitor that the adopted
class doesn't declare, with the effect and (for points) the amount chosen
when it's recorded, and a reason in the CD's words. Scoring applies it like
any other penalty, and the reads that list penalties return it with its
reason.

### Verified facts

Observed read-only on 2026-10-27 in the SoarScore2 working tree (branch
`master` at `baa3bfb`):

- **The rule.** `docs/rules/00-general-rules.md` §6: the CD "may impose
  penalties up to disqualification for rule infringements, dangerous
  flying, cheating or unsporting behaviour (`C.19.1`)". It's a general rule,
  so it applies across every class. `docs/competition-class-notation.md`
  (around `:1609`) records `NZ.4.17(c)`'s "may assign a score of zero" as
  "a ruling, not a predicate", and `docs/rules/nz/00-nz-general-rules.md:124`
  has the same for `NZ.4.17(f)`.
- **Only declared infractions can be recorded.**
  `src/Soarscore.Domain/Competitions/Competition.cs:2846` `RecordPenalty`
  runs `ValidateInfractionType` (`:2919`), which refuses any type not in
  `AdoptedRules.Definition.Penalties` with
  `recordPenalty.infractionTypeNotDeclared`. The entry-side command checks
  the same list
  (`src/Soarscore.Application/Commands/Entries/RecordEntryPenalty.cs`).
- **The effect is fixed by the class.**
  `src/Soarscore.Domain/PublishedClassDefinition/ClassDefinition.cs:90`
  `PenaltyDefinition` carries `Effects` (`PenaltyEffectSpec(Effect,
  Points)`, `:88`). `PenaltyEffect` is `DeductPoints, ZeroFlight, ZeroRound,
  ZeroTask, Disqualify` (`Enumerations.cs:39`). The recorder can't choose
  either.
- **A penalty carries no reason.** `src/Soarscore.Domain/Shared.cs:41`
  `Penalty` has `InfractionType`, `Scope`, `By`, `CompetitorRef` and
  `TaskRound`. Annulments, by contrast, carry a `reason`.
- **No class declares a conduct penalty.** The `infractionType`s in
  `docs/verification/publish-*-body.json` are all specific (safety areas,
  winches, transmissions, unsigned score cards); none covers unsporting
  behaviour or cheating.
- **Commands today:** `/record-competition-penalty` and
  `/record-entry-penalty` (`src/Soarscore.Api/Commands/Commands.cs:53`,
  `:74`), both `OrganiserPolicy`
  (`src/Soarscore.Application/Auth/CommandPolicyTable.cs:69`, `:92`).

### Why it matters to the UI

- The CD's conduct rulings are part of every competition, and today the
  result stays wrong or gets fixed outside the system.
- The UI can't invent the infraction or work out its cost (laws 3 and 4):
  the engine has to own both, and return them on the reads so Results can
  show what was imposed and why.

### Proposed shape (SoarScore2 to settle)

- Either a class-independent discretionary penalty the engine always
  accepts, or a declared definition marked as discretionary, so its effect
  is chosen when it's recorded. The first fits `C.19.1` being a general
  rule; the second keeps every penalty in the class.
- At record time: the competitor, an optional task-round (as
  `/record-competition-penalty` takes now), one effect from
  `PenaltyEffect`, a points amount when it's `DeductPoints`, a required
  reason, and `by`.
- The reads that list penalties (`/competition`'s penalties, the event
  log, the detailed results) return the effect, the amount and the reason.

### Design questions

1. One general penalty, or one each class declares? Does `C.19.1` belong in
   the engine or in the class definition?
2. Its name in the glossary ("discretionary penalty", "CD sanction"?).
3. Can a reason be added to every penalty, not only discretionary ones?
4. Scopes: competition and task-round only, or also flight and entry
   (`NZ.4.17(c)`'s zero is about one launch)?
5. Any bounds on the amount (positive, a ceiling)? The negative-score floor
   at §6 still applies.
6. Withdrawing a penalty recorded in error: there's no command for any
   penalty today. In scope here, or separate?

### Acceptance

- An Organiser can record a penalty against a competitor that the class
  doesn't declare, with an effect, an amount where it applies, and a
  reason; a non-Organiser is refused.
- Standings and task-round results reflect it like any declared penalty,
  including disqualification.
- The reads that list penalties return its effect, amount and reason.
- The OpenAPI document describes the new or changed command and read
  fields, so the UI can regenerate its client.

## What shipped (noted 2026-11-11)

SoarScore2's `kanban/completed/discretionary-penalties.md` (started 2026-11-03)
landed, and the deployed engine's OpenAPI now carries it. The UI regenerated
`src/api/schema.d.ts` on 2026-11-11:

- **Command:** `POST /record-discretionary-penalty` (`RecordDiscretionaryPenalty`):
  `competitionRef`, `competitorRef`, `taskRound` (nullable), `effect`
  (`PenaltyEffectSpec`), `reason` (required), `by` (nullable). Returns
  `CompetitionId`. Organiser only.
- **Penalty shape changed:** `infractionType` is now optional (`null | string`),
  with `discretionary` (`PenaltyEffectSpec`) and `reason` alongside, so a
  penalty is either a class infraction or a discretionary one.
- **List read:** SoarScore2's `kanban/completed/penalty-list-read.md` adds
  `GET /competition-penalties` (competitor, scope, effect, amount, reason,
  recorder, flight number; any authenticated person). It is in the engine
  source but **not yet in the deployed OpenAPI** (checked 2026-11-11), so the
  UI can't use it until the engine is redeployed.
