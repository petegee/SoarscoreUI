# Story — Score capture (Score)

**Status:** Backlog · **Raised:** 2026-10-02 (LADR-0001)

## What

The scorer's phone-first flow, used whenever they can, in any order:

1. **Choose the task-round.** Show each one's unrecorded count from
   `/task-round-recording`.
2. **Choose the pilot.** Flag who is unrecorded and who has metric gaps.
3. **Fill in the form.** Build it from the task's metrics in the class
   definition: `Number` is a numeric input, `Flag` is a checkbox, and
   multi-flight tasks get one row per flight with an explicit `sequence`.
4. **Save.** Send `open-entry` → `open-flight` → `capture-measurement` per
   metric. Adopt the replay codes (`openEntry.alreadyOpen`,
   `openFlight.duplicateSequence`, `captureMeasurement.alreadyCaptured` with
   the same value) as already done.
5. **Confirm.** Show the engine's result for that entry, from
   `/task-round-result`.

Corrections are `amend-measurement` with a reason (required), and `by` filled
from `/who-am-i`. Unsaved form input is drafted locally so a failed save or a
reload loses nothing.

## Why it matters

This is the core of v1. Scores are entered as the day goes on, sometimes
rounds late, and must all be in before the day ends for interim results.

## Before starting

- **Depends on:**
  - `draw-review.md` (entries need an accepted draw);
  - `blocked/ss_engine-prerequisites.md` item 1 for names, for scorers who
    aren't organisers. Until then, show competitor numbers.
- Read integrators guide §4 (transcription pitfalls), §7.7 (amendments) and
  §8.3.
- **Laws:**
  - never gate on time or order (law 6);
  - never derive the flight sequence from position;
  - no score arithmetic (law 3).
- **Who can do what:** scorers may capture and amend. Penalties and
  annulments are organiser-only, so they don't belong in this area.
