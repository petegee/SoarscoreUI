# Story — E2E journey: correcting a recorded score (Score)

**Status:** Complete, built 2026-12-18 · **Raised:** 2026-12-18 (Playwright coverage review)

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

## Plan

- **WI-1 — the journey.** `e2e/score-corrections.spec.ts`, one test on the
  phone and desktop projects, with `drawnCompetition` (F5J, Tama and Pete,
  capture policy competitors only):
  - Tama records her own flight and Pete's; the standings put her first.
  - Tama corrects her own time with a reason; the entry shows the new value
    with "was …" and the reason, and the standings flip.
  - Tama corrects Pete's time; Pete sees it on his own phone and the
    standings flip back.
- **WI-2 — gates.** lint, format:check, build, test, `npm run e2e`, review.

**End-to-end:** new spec `e2e/score-corrections.spec.ts`.

**Scope note.** D4 (an organiser fixing a score for anyone) and the refusal
paths (empty reason, a policy that bars the amender) are not in this journey;
the refusal messages stay in Vitest. Recorded in `tech-debt.md`.

## Verification

- **Built** 2026-12-18. `npm run lint`, `format:check`, `build` and
  `npm test` (985 tests) pass; `npm run e2e` passes 20/20, the new spec on
  both the phone and desktop projects.
- **Review:** `ui-reviewer` run over the diff. Fixed: the second correction
  now flips the placing and the standings are asserted; selectors tightened;
  the plan's work items added. Deferred: the organiser (D4) and refusal
  journeys, in `tech-debt.md`.
- No viewport check: a test-only change.
