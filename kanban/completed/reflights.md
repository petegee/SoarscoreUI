# Story — Reflights (Organise)

**Status:** Done (2026-11-03) · **Raised:** 2026-10-27 (split from
`organiser-day-board.md` WI-5, owner decision 2) · **Planned:** 2026-11-02

**End-to-end:** none, because the new screens are forms over engine commands
and Vitest covers them with the fake engine. The one engine-computed result
(a ruling changing a score) is SoarScore2's to test.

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
- **Decisions** (owner, 2026-11-02, settling the open questions):
  1. **Members.** The organiser picks the entitled pilots and the fillers
     from the task-round's pilots. Nothing is suggested.
  2. **`countsForRoundOrdinal`.** Defaults to the task-round's own round, and
     is shown as a choice only when the reflight is flown with a later
     round's group, so the CD can file it to the round it replaces. Worked
     example: Ann's Round 2 Distance is interrupted; her reflight flown with
     the Round 3 Distance group must carry `countsForRoundOrdinal = 2`, or the
     engine files it to Round 3 and Round 2 stays empty.
  3. **Capture.** The pilot's page lists every live entry for the task-round
     (`Original`, `Entitled`, `Filler`), each with its own capture form and
     amend. The Score area reads by role, not by "the one `Original`".
  4. **Ruling.** The screen learns a ruling is needed from Results' refusal
     notice (`score.reflightRequiresRuling`), which names the pilot. Worked
     example: Pilot 3 has an original score of 850 and a reflight of 900 in a
     class whose rulebook is silent; Results refuses and names Pilot 3; the CD
     records `Replacement` (900 counts) or `BetterOf` (900 counts, as the
     higher). The class definition is not used to pre-warn: the engine's
     refusal is the state to follow (law 7).

**Lane note:** `engineering-rigour.md` is also in progress as a standing
list. This story was pulled in on the owner's instruction to finish it.

## Work items

- **WI-1 Reflight group.** On each task-round card of the day board, a
  "Reflights" section with "Add reflight group…": pick the members from the
  task-round's pilots, and give a reason. One command, `/append-reflight-group`.
  Refusals are shown against the form, never hidden.
- **WI-2 Spots.** Each new group gets its spots, one number per member, in
  one `/assign-group-spots` command, from the group's own row.
- **WI-3 Reflight entries.** Each member opens their entry with its own
  "Open entry…" button: role `Entitled` or `Filler`, the reason, and the
  counts-for round (default own round, per decision 2). One `/open-entry`
  per member.
- **WI-4 Capture reaches reflight entries.** The pilot page lists every live
  entry for the task-round, each with its own capture form and amend. The
  Score helpers (`status.ts` `gapsOf`, `queries.ts` `useOriginalEntry`,
  `capture.ts` `findOriginalEntry`) stop assuming the one `Original`.
- **WI-5 Reflight ruling.** "Record reflight ruling" on the day board for the
  named pilot: `Replacement` or `BetterOf`, reason, by. One
  `/record-reflight-ruling`.
- **WI-6 Results points at the fix.** `src/results/refusals.ts` sends
  `score.reflightRequiresRuling` and the `reflightDestination*` refusals to
  the screen that fixes them, closing the tech-debt item.
- Verify each command's refusal codes in
  `SoarScore2/src/Soarscore.Application/Commands/` before building its
  screen, and test each refusal the screen handles (ui-review Q3).

## Status at review (2026-11-02)

- **WI-1 to WI-6 built**, with `src/organise/reflights.test.tsx` (7 tests) and
  `src/score/reflightEntries.test.tsx` (4 tests). `npm test` (777 tests),
  `npm run lint`, `npm run format:check` and `tsc -b` are green.
- **Verified in the browser at 375 px:** the day board's Reflights section and
  its add-group form, against the local engine. Nothing was submitted.
- **Verified in the browser at 375 px, 2026-11-02:** the pilot page's reflight
  section, after an entry was opened on the local dev data. No sideways scroll.
- **Not verified:** `npm run build`'s bundle check; `npm run e2e` (none planned,
  see End-to-end).
- **Refusal tests** now cover `openEntry.reflightAlreadyOpen`,
  `openEntry.destinationNotEarlier`, `assignSpots.spotDuplicated` and
  `recordReflightRuling.classRuleSpeaks`.
- **Completed 2026-11-03.** The reflight groups now come from the engine's
  marked groups (`kind`, from `ss_reflight-group-marker.md`), so a reload finds
  them again. The panel keeps no copy of server state. A reload test covers it.
  - `npm run lint`, `format:check`, `npm run build` (bundle check included) and
    `npm test` (782 tests) are green.
  - The schema was regenerated from a local engine build, not the deployed one:
    `npm run api:check` against the deployed engine will differ until the engine
    ships. Those extra fields are the penalty changes (`flightSequence`,
    `maxDeduction`) that landed with the same build.
