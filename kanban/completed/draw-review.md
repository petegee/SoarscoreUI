# Story — Draw review (Organise)

**Status:** Complete, built and verified 2026-10-03 · **Raised:** 2026-10-02 (LADR-0001)

## What

- **Get a draw:** generate one (`/draw-phase`) or import one (`/prescribe-draw`).
- **Review it** before deciding:
  - the groups per task-round (from `/competition`);
  - pairwise fairness (`/draw-matrix`);
  - protection violations (`/draw-diagnostics`);
  - the command's `warnings` envelope.
- **Decide:** accept (`/accept-draw`) or reject (`/reject-draw`, with a
  reason) and redraw.

## Why it matters

- Accepting the draw is what lets entries open.
- The organiser needs confidence the draw is fair and defensible, and the
  ability to reject it.

## Before starting

- **Depends on** `competition-setup.md`.
- Read integrators guide §5 (Phase A) and §7.9:
  - rejection removes the phase;
  - rejection is refused once entries exist;
  - a redraw needs no other edit.
- `/competition` is large, so read it per screen and never poll it.

## Plan, as built

**Scope.** This story is the draw a club needs before flying with phones:
generate it, review it, and accept or reject it. **Importing a paper draw**
(`/prescribe-draw`) became its own story (`backlog/draw-import.md`). It needs
a round-by-round group editor, and it serves typing up an event after the
fact, not running one live.

**Engine facts** (SoarScore2 `be4899e`):
- **One live phase** (`Competition.cs` `ResolveSchedule`).
  - `/draw-phase` is refused with `drawPhase.alreadyDrawn` while a phase exists.
  - `/reject-draw` removes the phase, so a redraw is the same command again.
  - The phase drawn is the class's phase at position `phases.length`, so it's
    the first phase until flyoffs are drawn (deferred in the engine).
- **`/draw-phase` takes `rounds` and, only where the phase's
  `rounds.kind` is `ChooseFromCatalogue`, one `taskRefs` entry per round.**
  - A `FixedSequence` phase refuses task choices
    (`drawPhase.taskSelectionNotPermitted`).
  - `rounds.maxRounds` caps the number of rounds.
  - `rounds.requireDistinctTaskPerRound` refuses repeated tasks.
  - All of this comes from the class definition the competition adopted
    (`competition.adoptedRules.definition`), so the form is driven by data
    (law 4).
- **Group sizes are the engine's to choose.** A group-size parameter that
  isn't bound refuses the draw (`drawPhase.parameterUnbound`). Binding comes
  with `class-parameters-and-instruments.md`; until then the UI explains the
  refusal.
- **Warnings.** A draw below a SHOULD-level minimum still goes through, with
  warnings.
  - They arrive in the command's envelope.
  - They are also kept on `phases[].warnings`.
  - The review reads them from the phase, so a reload still shows them.
- **Accept and reject.**
  - `/accept-draw` refuses `acceptDraw.alreadyAccepted` and
    `acceptDraw.noDrawnPhase`.
  - `/reject-draw` needs a reason (`rejectDraw.reasonRequired`).
  - Rejecting is allowed on an accepted draw until entries exist
    (`rejectDraw.entriesExist`).
  - All four draw commands are Organiser-only. The two reads (`/draw-matrix`,
    `/draw-diagnostics`) are open to anyone signed in.

**Work items:**

- **WI-1, draw data.**
  - **Reads.** `/draw-matrix` and `/draw-diagnostics`, read only while a
    phase exists.
  - **Commands.** `/draw-phase`, `/accept-draw` and `/reject-draw`. Each is
    one mutation that re-reads what it touched:
    - the competition;
    - `/competitions`, whose summary state changes;
    - the matrix;
    - the diagnostics.
  - `/competition` is read once per screen and never polled.
- **WI-2, the Draw page** (`/competitions/$id/organise/draw`, lazy-loaded).
  The setup page gains a short Draw section with the draw's state and a link
  to the page.
- **WI-3, make the draw.** Number of rounds, then:
  - a task per round where the class leaves the choice open;
  - the task named where it doesn't.

  One Draw button sends one `/draw-phase`.
- **WI-4, review.**
  - **The engine's warnings.**
  - **The groups**, round by round, with competitor numbers and names.
  - **Fairness** from `/draw-matrix`: fewest, most and average meetings per
    pair, and how many pairs meet how often. The engine computes these
    figures; none is a score.
  - **Protection** from `/draw-diagnostics`: protected pairs drawn together,
    or a note that there are none, or that no protection groups are set up.
- **WI-5, decide.**
  - **Accept**, after a confirmation that says it closes entries.
  - **Reject**, with a required reason and a confirmation, which returns to
    WI-3.
  - The engine's refusals are put in the UI's own words.
- **WI-6, tests** against the fake engine:
  - the draw form for both kinds of class;
  - each command's body;
  - warnings shown from the phase;
  - groups and fairness rendered;
  - accept, then entries closed on the setup page;
  - reject with a reason, then the form back;
  - `rejectDraw.entriesExist` and `drawPhase.parameterUnbound` explained.
- **WI-7, verify and ship.** Draw, review, reject, redraw and accept in a
  browser against a local engine, at 375 px, then deploy.

**Added while building:**
- **Fairness rows.** The engine fills `/draw-matrix` `distribution` with every
  meeting count from 0 up. The table shows only the counts some pair has.
- **Plain words for a repeated task.** `drawPhase.taskSelectionNotDistinct`
  gets the UI's own wording.
- **Confirmation boxes.** These are Mantine `Alert`s given `role="group"`. An
  `Alert` defaults to `role="alert"`, which would announce a prompt as an
  error.

## Verification

- **Tests:** `npm test` passes 90. Twelve new ones in
  `src/organise/draw.test.tsx` cover:
  - a fixed-task class drawn in one command with no `taskRefs`;
  - a catalogue class asking for a task per round, with the Draw button
    disabled until each round has one;
  - warnings shown from the phase;
  - `drawPhase.parameterUnbound` explained;
  - the fairness summary and table;
  - no diagnostics read when no protection groups exist;
  - protected pairs named;
  - accepting only after confirming, then entries closed on the setup page;
  - rejecting with a required reason, then the form back, with the exact
    body checked;
  - `rejectDraw.entriesExist` explained;
  - the setup page linking to the draw;
  - organisers only.

  `src/test/fakeEngine.ts` gained draw state, the four draw routes and the
  engine's refusal codes.
- **Build:**
  - `npm run build` passes, and its bundle check finds no development code
    across 11 files;
  - the start-up chunk is unchanged at 770 kB (234 kB gzipped);
  - the Draw page is a lazy chunk of 47 kB (17 kB gzipped);
  - lint is clean.
- **In a browser at 375 px, as Pete, against a local engine at SoarScore2
  `be4899e` in `mock` mode:**
  1. **"Draw day" (F5J, 7 competitors).**
     - Drew 4 rounds. The form said "Every round flies Duration" and asked for
       no tasks.
     - Fairness read "meets 4 times… 4.0 on average" with one row (4 meetings,
       21 pairs), the zero rows hidden. "Kept apart" said no protection groups
       are set up. The groups were listed per round.
     - Rejected with a reason, and the form came back.
     - Redrew 5 rounds and accepted after confirming. The badge read
       "Accepted".
     - The setup page, reloaded, showed "Entries are closed" and "Accepted.
       Scores can be entered."
  2. **"Hand-launch day" (F3K, `ChooseFromCatalogue`, distinct tasks).**
     - Two rounds offered two task pickers.
     - The same task twice was refused by the engine, and its message was
       shown. That code now has the UI's own wording.
     - Last flight then All up, last down drew, and the rounds were labelled
       with those task names.

  The console was clean throughout.
