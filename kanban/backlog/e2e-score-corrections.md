# Story — E2E journey: correcting a recorded score (Score)

**Status:** Backlog · **Raised:** 2026-12-18 (Playwright coverage review)

## What

A journey against the real engine that corrects a recorded value:

- a competitor records a flight, then corrects one value with a reason
  (`amend-measurement`, from `src/score/AmendForm.tsx`);
- the entry shows the corrected value, with the original kept beside it;
- results and standings change to what the engine computes from the
  correction;
- a scorer corrects a value they recorded for someone else, and that pilot
  sees it on their own phone.

## Why it matters

Serves C3 and S3, and D4 for the organiser's corrections. Mistakes in the
field are common, and the rule that measurements are never altered (an
amendment is kept alongside the original) is the engine's. The fake engine
can only imitate it. No journey corrects anything today.

## Before starting

- **After** `e2e-foundations.md`, so setup is one fixture call.
- **Read** `entry-correction-placement.md` for where the Correct action
  sits, and the capture-policy rules on who may amend whose entry.
- **End-to-end:** new spec `e2e/score-corrections.spec.ts`.
