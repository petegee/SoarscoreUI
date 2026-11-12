# Story — Correction form beside the recorded values

**Status:** Complete, built 2026-11-12 · **Raised:** 2026-11-12 (owner review)

## What

On the entry screens, place the correction form (`AmendForm`) directly below the
recorded-values/result card — whose **Correct** buttons open it — and above the
"Add missing values" box (`CaptureForm`), instead of below the whole form.

## Why it matters

Serves **C3, S3**. Clicking **Correct** on a value opens the form right where
the value is, not past the "Add missing values" box.

## Plan

- **WI-1 — the order.** `src/score/EntryCapture.tsx`: render the `AmendForm`
  block (and its divider) before `CaptureForm`.
- **WI-2 — gates.** `npm run lint`, `format:check`, `build`, `test`, `e2e`.

**End-to-end:** none — a placement change; the existing correction tests and
`e2e/competition-day.spec.ts` (which runs) cover it.

## Verification

- **Built** 2026-11-12. `npm run lint`, `npm run format:check`, `npm run build`
  and `npm test` (919 tests) pass; `npm run e2e` passes 14/14.
- **Review follow-up:** the correction form scrolls into view when it opens, so
  the "Correct it to…" panel below also opens it in sight; the placement
  comment cites this story.
