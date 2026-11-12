# Story — Show the landing (normalised) points on the entry card

**Status:** Blocked (awaiting SoarScore2 — `ss_normalised-score-breakdown.md`) ·
**Raised:** 2026-11-12 (owner)

## What

In the entry card (`src/score/EntryOutcome.tsx`), show a value's
post-normalisation points — the ALES landing points — beside the recorded value,
as the pre-normalisation points already are. A landing at 1 m therefore shows
"50" in the Points column, matching the bonus in the final score.

## Why it matters

Serves C1/C7 and D6. The card shows each recorded value with its points; the
landing currently shows a blank Points cell even though the class scores it (the
50 lands only in the final normalised score).

## Before starting

- **Blocked on** `ss_normalised-score-breakdown.md`: the engine's
  `CompetitorTaskResultView` carries only the pre-normalisation
  `flights[].terms`. The UI must not compute the landing points itself (law 3;
  law 4 forbids reconstructing the class's lookup).
- When the read lands, join the normalised terms to the recorded values the same
  way `EntryOutcome` joins the pre-normalisation terms, and label them so a
  reader knows the points come after normalising.

## Plan

- **WI-1** — read the new field and extend the card's row join.
- **WI-2** — Vitest (`enter.test.tsx`, `score.test.tsx`) and the e2e step.

**End-to-end:** extend `e2e/competition-day.spec.ts` if the class it uses scores
anything after normalising.
