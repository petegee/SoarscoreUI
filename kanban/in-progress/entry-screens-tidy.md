# Story — Tidy the entry screens (one result card, less list copy)

**Status:** Complete, built 2026-11-12 · **Raised:** 2026-11-12 (owner review)

## What

- Remove the second sentence — "Nothing here is gated on time or order, and this
  never says which entry you just flew." — from the competitor's entries list
  (`src/score/EnterPage.tsx`); the list keeps "Enter your own scores, in any
  order."
- Merge the "SoarScore's result" box and the "Recorded" box, on the own-entry
  form and the scorer's pilot page, into **one card**: per flight, one row per
  recorded value, with the points the engine gave it and a **Correct** action.
  `src/score/EntryOutcome.tsx` replaces `src/score/EntryResult.tsx` and
  `src/score/RecordedValues.tsx`.

## Why it matters

Serves **C1, C2, S1**. The two boxes repeated the flight and metric detail
side by side; one card reads better and is less confusing. The list's second
sentence is noise on a phone.

## Before starting

- Law 3: the points and score are the engine's (`ScoreTermView.points`,
  `rawScore`); the card shows them as they arrive and computes nothing.
- The scorer's pilot page shows all of a pilot's entries; each entry's card
  carries its own result (matched by role) beside its form.

## Plan

- **WI-1 — the list copy.** `src/score/EnterPage.tsx`: drop the second sentence.
- **WI-2 — the merged card.** `src/score/EntryOutcome.tsx`: one card, a table
  per flight (`Metric | Recorded | Points | Correct`), joining each recorded
  value with the engine's terms for its metric, an extra row for a term with no
  recorded value (a lookup, `metricRef: null`), amendments and instrument shown
  with the value. Used by both routes (`EntryCaptureForm`; read-only when the
  form isn't shown). Delete `EntryResult.tsx` and `RecordedValues.tsx`; move the
  law-3 lint file list to `EntryOutcome.tsx`.
  - **Known limit:** on the pilot page's read-only case (someone else's page
    under `OwnEntryOnly`) the card shows the main entry's result only — a
    reflight's result is shown beside its own form, which isn't rendered there.
    The engine's `CompetitorTaskResultView` carries no entry id, so a result is
    matched to an entry by `role`.
- **WI-3 — tests and gates.** The existing Vitest suites (the result region, the
  "Recorded flight N" group and its Correct button, a refused score read) and
  `e2e/competition-day.spec.ts` still pass; `lint`, `format:check`, `build`,
  `test`, `e2e`.

**End-to-end:** none added — the merged card is driven by
`e2e/competition-day.spec.ts` (the "SoarScore's result" region after a save),
which runs; the merge itself is covered by Vitest.

## Verification

- **Built** 2026-11-12. `npm run lint`, `npm run format:check`, `npm run build`
  and `npm test` (919 tests) pass; `npm run e2e` passes 14/14 (phone + desktop).
- **Tests:** `src/score/enter.test.tsx` asserts the one card's columns
  (`Metric | Recorded | Points`), the recorded value and its `Correct` action;
  the existing suites still cover the amendment line, the `Recorded flight N`
  group and a refused score read.
- **375 px:** both screens are covered by the e2e phone project.
- **Owner item:** `docs/architecture.md` §8 still names
  `src/score/EntryResult.tsx` as the law-3 lint file; it now lives in
  `src/score/EntryOutcome.tsx` (an owner `docs/` edit).
