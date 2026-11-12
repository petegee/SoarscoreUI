# Story — Remove the task summary from the competitor's screens

**Status:** Complete, built 2026-11-12 · **Raised:** 2026-11-12 (owner review,
following the My-draw row)

## What

Remove the one-line task summary everywhere it is still shown to a competitor:
the entries list (`src/score/EnterPage.tsx`) and the own-entry form header
(`src/score/OwnEntryPage.tsx`, via `EntryHeader`). My draw already dropped it
(`competitor-refinements.md` WI-4). With no caller left, the `taskSummary`
module (and the helper only it used) is deleted.

## Why it matters

Serves **C1, C2** (Competitor). The class's task summary ("Working time ends
when the last flight lands · one launch · Flight time, …") is clutter on a
phone; the pilot already knows the task. The entries rows keep group and spot;
the form header keeps round, group, task name and spot.

## Before starting

- The task **name** stays in the header (`Round 2, Group 1, Task F5J`); only the
  summary line goes.

## Plan

- **WI-1 — the entries list.** `src/score/enterRows.ts`: drop `summary` from
  `EnterRow` and its computation; `src/score/EnterPage.tsx`: the row's
  description is group and spot only.
- **WI-2 — the form header and the module.** `src/score/EntryCapture.tsx`:
  `EntryHeader` loses its `summary` prop and line; `src/score/OwnEntryPage.tsx`:
  stop passing it. Delete `src/common/taskSummary.ts` and its test, and the
  `resolveNumberOrParam`/`ResolvedNumber` helper in `src/common/parameters.ts`
  that only the summary used (the binding lookups the organiser needs stay).
- **WI-3 — tests and gates.** `src/score/enterRows.test.ts`,
  `src/score/enter.test.tsx` updated; `npm run lint`, `format:check`, `build`,
  `test` and `npm run e2e` (the entries list is one the journey drives).

**End-to-end:** none added — it is rendering text, covered by Vitest, and
`e2e/competition-day.spec.ts` does not assert the summary; the journey still
runs because the entries list is one it drives.

## Verification

- **Built** 2026-11-12. `npm run lint`, `npm run format:check`, `npm run build`
  and `npm test` (918 tests) pass; `npm run e2e` passes 14/14 (phone + desktop)
  against the local engine.
- **375 px:** the entries list and own-entry form are competitor screens; the
  e2e phone project drives them at 375 px.
- **Review:** a read-only pass over the diff found only polish; stale comments
  were corrected and the helper the summary alone used was removed — the
  binding lookups folded back into `src/organise/parameters.ts`.
