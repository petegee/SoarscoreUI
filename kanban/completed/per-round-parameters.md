# Story — Per-round class values (Organise)

**Status:** Complete, built 2026-11-17 (code 2026-11-03; browser-checked,
reviewed and landed 2026-11-17) · **Raised:** 2026-10-23 (deferred from
`class-parameters-and-instruments.md`, "Scope agreed 2026-10-05")

## What

Let the organiser bind a class's `PerRound` parameters for a drawn round
(for example a working time chosen on the day), with one `/bind-parameter`
per value carrying `phaseOrdinal` and `roundOrdinal` (law 5).

- Which parameters, their kinds, units and allowed values come from the
  adopted class definition (law 4), as on the setup page.
- Show each round's current value: its round-scoped binding, else an
  unscoped binding, else the class default.
- The setup page today only names these values ("chosen during the day")
  and offers no input (`ParametersPanel.tsx`).

## Why it matters

Serves **O3** (Organiser: configure the rules for this event). Classes that set
values per round can't have them chosen anywhere in the UI. Until they are,
those rounds score on the unscoped binding or the class default, so the engine
does not score the event as the organiser intends.

## Before starting

- **Why it waited.** The owner scoped `class-parameters-and-instruments.md`
  to `CompetitionSetup` and `BeforeFlying` values on 2026-10-05, and put
  per-round values with the day's running. The story doesn't record a
  decision against building them, so this is waiting work, not a deferred
  decision.
- **Where it lives.** Not on the organiser's day board: the owner kept
  it apart from `organiser-day-board.md` on 2026-10-27, since it is setup
  done on the day, not chasing or correcting scores. Settle with the owner
  whether it goes beside the draw's rounds or in the setup page's
  parameters panel (`ParametersPanel.tsx`).
- **No engine change found.** SoarScore2 already takes round-scoped binds
  (`BindParameter{phaseOrdinal?, roundOrdinal?}` in `src/api/schema.d.ts`;
  `SoarScore2/kanban/completed/per-round-parameter-bindings-plan.md`). Its
  refusals (SoarScore2 `src/Soarscore.Domain/Competitions/Competition.cs`,
  `ValidateRoundScope`, read 2026-10-23): `roundScopeIncomplete`,
  `roundScopeNotPermitted`, `roundNotFound`, `notConsumedByTask` and
  `roundFrozen` (any task-round in the round has left `Drawn`). Re-check
  these, and that `/competition` shows round-scoped bindings, before
  planning.
- Offer the input whenever the bind is structurally possible; disable only
  on those structural refusals (law 6).
- Give each code plain words in `explainCommand.ts`.

## Plan

Placement settled with the owner (2026-11-03): the class-values panel on the
setup page (`ParametersPanel.tsx`), not the draw's rounds.

- **WI-1 — Read model (done 2026-11-03: `roundParameterValues` in `parameters.ts`, unit-tested).** Per-round parameters with, for each drawn round, its
  value: round-scoped binding, else unscoped binding, else class default
  (`parameters.ts`). `ParameterBinding` already carries `phaseOrdinal` and
  `roundOrdinal`, so `/competition` supplies them. Unit-test the fallback order.
- **WI-2 — Bind (done 2026-11-03: `changedRoundValues` in `parameters.ts`, sent by `runSave` in `PrepareDetailsPage.tsx`).** One `/bind-parameter` per round value the organiser
  changes, with `phaseOrdinal` and `roundOrdinal`, through the page's Save as
  the settings exception (law 5). Unchanged values send nothing.
- **WI-3 — Refusals (done 2026-11-03 for the wording and the frozen check).**
  Plain words for `roundScopeIncomplete`, `roundScopeNotPermitted`,
  `roundNotFound`, `notConsumedByTask`, `roundFrozen` and `roundInProgress`
  in `explainCommand.ts`. Checked against SoarScore2 `Competition.cs`
  (`ValidateRoundScope`, read-only, 2026-11-03): the engine also refuses with
  `roundInProgress` (flights already opened in the round), which the story
  first missed. `isRoundFrozen` in `parameters.ts` tells the page when a
  round's task-rounds have left `Drawn`, so WI-4 can disable that round's
  input (law 6). The other refusals need engine knowledge (whether a task
  uses the value, whether flights are open), so the page offers those inputs
  and shows the refusal against the row on Save rather than disabling them.
- **WI-4 — Panel and tests (done 2026-11-03; two tests added 2026-11-17).** The "chosen during
  the day" note is replaced by a `Chosen for each round` section in
  `ParametersPanel.tsx`: one input per PerRound parameter per drawn round,
  with a line saying where the value comes from (round, competition, class
  default, or none yet). A round whose task-rounds have left `Drawn` gets a
  disabled input (`isRoundFrozen`). Tests in `classParameters.test.tsx`
  cover the display, a round-scoped bind that sends nothing for unchanged
  rounds, and the disabled frozen round; the fake engine now stores
  round scope and refuses `roundNotFound`, `roundScopeNotPermitted` and
  `roundFrozen` as the engine does. Added on 2026-11-17 at `ui-review`: a
  test that a refused round bind shows its plain words against that round's
  row, and assertions that a saved row settles to the re-read binding and
  that a second Save sends nothing (bound drafts cleared).

Verified 2026-11-03 against a local engine rebuilt from SoarScore2 (cache
build, no SoarScore2 writes): `/competition` returns `phaseOrdinal` and
`roundOrdinal` on each binding, and the engine refused round-scoped binds
with `roundInProgress` (round with flights opened), `notConsumedByTask`
(task does not use the value) and `valueNotAllowed` (value outside the
class's allowed values). Two local test competitions now carry a round-scoped
or unscoped test bind.

**End-to-end:** none new — Vitest covers the panel, the round-scoped command
and the engine's refusals; no e2e journey sets up a competition with a class
that declares PerRound parameters. `npm run e2e` was run because the story
touches the Details & settings screen that `e2e/competition-day.spec.ts`
drives.

## Review

`ui-review` run 2026-11-17 over the story's code. No laws were broken (law 5's
settings exception holds: each changed round sends its own `/bind-parameter`,
unchanged values send nothing; law 6 disables only rounds that have left
`Drawn`). Three P2 findings were fixed rather than deferred:
- the refused per-round bind had no screen-level test — added one that flips a
  round out of `Drawn` before Save and finds the plain-words refusal against
  that round's row;
- the save test did not check the re-query or stale-draft clearing — it now
  asserts the row settles to the re-read binding and a second Save sends
  nothing;
- the story had no End-to-end line — recorded above.

Nothing from this story went to `tech-debt.md`.

## Verification

- **Gates (2026-11-17):** `npm run lint`, `npm run format:check`,
  `npm run build` and `npm test` (933/933) green; `npm run e2e` 16/16 on both
  the phone and desktop projects. The first `npm test` run, alongside a
  concurrent build, timed out once at `entryRulings.test.tsx:95` — the known
  busy-machine flake, now recorded in `tech-debt.md`; the suite passed alone
  straight after. `api:check` not run: the engine contract is unchanged.
- **Browser check (2026-11-17):** Details & settings driven against the local
  engine as Pete at 1280 px and 375 px, on F3K competitions with drawn rounds.
  Round 1's bound value read "Set for this round." and round 2's the class
  default; on a competition whose rounds are all Complete every round input
  was disabled with "This round has started…". Changing round 2's
  `workingTime.B` on a round flying task B sent one `/bind-parameter` with
  `phaseOrdinal: 0`, `roundOrdinal: 2` and `by: "Pete"`; after reload it read
  "Set for this round." with 420. On a round whose task does not consume the
  value the engine refused with `notConsumedByTask`, and the UI showed its
  plain words against that round's row. A dimmed `workingTime.B · Round 1`
  source note and all selects were readable at 375 px with no page overflow
  and a clean console.
