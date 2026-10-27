# Story — Reflights (Organise)

**Status:** Backlog · **Raised:** 2026-10-27 (split from
`organiser-day-board.md` WI-5, owner decision 2)

## What

The Contest Director's reflights, from granting one to scoring it:

- append a reflight group to a task-round, with its members and reason;
- assign the group's spots;
- open an `Entitled` or `Filler` entry for each member;
- capture onto those entries;
- record a reflight ruling where the class leaves the choice to the CD
  (`UndefinedRequiresRuling`);
- point Results' `score.reflightRequiresRuling` notice at the ruling, which
  closes what `organiser-day-board.md` WI-7 leaves open of the tech-debt
  item "Results' refusal notice sends organisers to Organise, not to the
  fix".

## Why it matters

Without it a reflight can't be recorded, and a task-round whose class needs
a ruling can only be explained on Results, not fixed. It was split from the
day board because it is several acts and changes the capture form, while
the board's other pieces are each one command.

## Before starting

- **Builds on** `organiser-day-board.md` (the board at `organise/day`, and
  the `by`/`reason` pattern) and `score-capture.md` (the capture form).
- **Law 5.** Each act has its own button and command: no single
  "Reflight" button.
- **Law 4.** Reflight choices come from the engine's `ReflightSelection`
  (`Replacement`, `BetterOf`, `NotPermitted`, `UndefinedRequiresRuling`).
  Never branch on a class.
- **Engine facts** (read 2026-10-27, SoarScore2 `master` at `d31afb3`, and
  `src/api/schema.d.ts`):

  | Act | Command | Body (besides the coordinate) |
  |---|---|---|
  | Reflight group | `/append-reflight-group` | task-round coordinate, `members`, `reason` |
  | Spots | `/assign-group-spots` | `groupRef`, `spots` (`competitorRef`, `spot`) |
  | Reflight entry | `/open-entry` | `role` `Entitled` or `Filler`, `countsForRoundOrdinal`, `reason` |
  | Reflight ruling | `/record-reflight-ruling` | `competitorRef`, `selection` (`ReflightSelection`), `reason`, `by` |

  - Appending a group, assigning spots and recording a ruling are
    organiser-only (`CommandPolicyTable.cs:70-72`). `/open-entry` is under
    the capture policy (`:87`); opening a reflight entry is still the
    organiser's act, since the group has to exist first.
  - The engine doesn't check whether a member already flew, is entitled, or
    already holds a reflight entry when a group is appended
    (`Competition.cs:2391-2397`). Entitlement is the CD's ruling, recorded
    as the reason and the entry's role.
- **Open questions** (settle before planning):
  1. **Members.** How does the organiser pick the entitled pilots and the
     fillers, and does the screen suggest fillers or leave them to the CD?
  2. **`countsForRoundOrdinal`.** Where does it come from on screen: always
     the task-round's own round, or a choice?
  3. **Capture.** The Score area finds a pilot's `Original` entry
     (`src/score/queries.ts` `useOriginalEntry`, `src/score/status.ts`).
     What changes so capture and amend reach an `Entitled` or `Filler`
     entry, and how does the pilot's page show more than one live entry?
  4. **Ruling.** Where does the screen learn a ruling is needed: Results'
     refusal, the task-round result, or the class definition?
- Verify each command's refusal codes in
  `SoarScore2/src/Soarscore.Application/Commands/` before building its
  screen, and test each refusal the screen handles (ui-review Q3).
