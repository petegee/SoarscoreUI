# Story — Declare a competition below the class minimum rounds (Close)

**Status:** Completed · **Raised:** 2026-12-20 (a live NZ E-RES 2M competition
that drew three rounds on purpose could not be finalised; engine side
`ss_finalise-below-minimum-rounds.md`)

## What

Close lets the organiser finalise a competition that flew fewer rounds (or
distinct tasks) than the class minimum, giving a reason, and shows that
declaration for what it is.

## Why it matters

Serves **D7 Finalise** (and D6, since a competition that can't be declared can
only ever announce interim results). Organiser on a laptop, after the event.

**End-to-end:** none, because Vitest over the fake engine covers the dialog and
the record, and no e2e journey finalises below a minimum.

## Plan (as built)

- **WI-1** `FinaliseCompetition.tsx`: after `finalise.notEnoughRounds` or
  `finalise.notEnoughTasks` the dialog asks for the reason and sends the same
  `/finalise-competition` with `belowMinimumReason` (law 5, one command). It is
  never offered up front, because a reason sent with nothing unmet is refused
  (`finalise.reasonNotNeeded`). A blank reason is stopped in the form. Zero
  rounds flown stays a refusal and shows the engine's message.
- **WI-2** `explainCommand.ts`: the engine's detail for `notEnoughRounds` and
  `notEnoughTasks` (so "3 of 4" reaches the organiser), and
  `finalise.reasonNotNeeded`.
- **WI-3** `Standings.tsx`, `standings.ts` (`belowMinimumSummary`): the
  declaration line gains "Declared below the class minimum (3 of 4 rounds).
  Reason: …", read from `/competition`; everyone who sees the standings sees it.
- **WI-4** The draw advisory `…roundsBelowClassMinimum` already shows under
  "SoarScore drew this with warnings" (it isn't an operational note); a test
  pins it.
- **WI-5** `fakeEngine.ts`: the override, `reasonNotNeeded` and the zero-rounds
  refusal, as the engine does them.
