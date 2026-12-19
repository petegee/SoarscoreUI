# Story — E2E journey: a reflight from order to result (Organise)

**Status:** In progress · **Raised:** 2026-12-18 (Playwright coverage review)

## What

A journey against the real engine:

- the organiser grants a reflight from the task-round detail;
- the reflight group shows on the day board, and still shows after a reload
  (it is read from the group's `kind`, not kept in the client);
- the competitor sees the reflight entry on their own phone and records it;
- results show the engine's choice of which entry counts.

## Why it matters

Serves D3, D1 and C1. `reflights.md` decided on no e2e test, because its
screens are forms over engine commands and the scoring is SoarScore2's to
test. Two things have changed what's at stake since: the reflight group's
`kind` is a wire shape the UI now depends on (`ss_reflight-group-marker.md`),
and the reflight entry has to appear for another person on another phone.
Both are reasons the kanban skill gives for an e2e test.

## Before starting

- **After** `e2e-foundations.md`.
- **Ask the owner** whether this reverses `reflights.md`'s end-to-end
  decision, or whether that decision stands and this story should be
  dropped.
- **End-to-end:** new spec `e2e/reflights.spec.ts`.
