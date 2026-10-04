# Story — The organiser's day board (Organise)

**Status:** Backlog · **Raised:** 2026-10-02 (LADR-0001)

## What

The organiser's view of the day as it unfolds:

- **Outstanding scores** across every task-round, from `/task-round-recording`:
  who hasn't been recorded and which metrics are missing. This is the chase
  list for "all in before the day ends".
- **Task-round lifecycle:** complete, reopen (with a reason) and annul (with
  a reason).
- **Corrections and rulings:**
  - annul an entry;
  - entry and competition penalties;
  - reflights: append a reflight group, assign spots, open Entitled/Filler
    entries, and capture onto them (`score-capture.md` captures only the
    competitor's `Original` entry);
  - reflight rulings;
  - tie-break outcomes.
- **Finalise** the competition.
- **History:** the competition event log, as an audit tab.

## Why it matters

In v1 the Organiser also holds the Contest Director's authority. These are the
interventions that change results and the act that freezes them.

## Before starting

- **Depends on** `score-capture.md` (it shares the capture-state reads).
- Read integrators guide §7 (exceptions) in full. Every one of these is legal
  whenever the fact is known, including after completion or finalisation.
- `reason` is required wherever the API asks for it; fill `by` from
  `/who-am-i`.
- **Re-point Results' fix link.** A refused score read sends organisers to
  the Organise page (`src/results/RefusalNotice.tsx`; `tech-debt.md`). Link
  each refusal to the screen this story builds for it: a reflight ruling,
  annulling an entry, re-recording a penalty.
