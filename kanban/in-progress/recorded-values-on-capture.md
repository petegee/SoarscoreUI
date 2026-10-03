# Story — Recorded values on capture (Score)

**Status:** In progress (2026-10-03) · **Raised:** 2026-10-03 (follow-up to `score-capture.md`,
unblocked by `completed/ss_entry-measurements-read.md`)

## What

The engine now has `GET /entry`: one entry's flights and measurements, each
with its current value, its original, and its amendments. The pilot's form
uses it to:

- **Show what is recorded.**
  - Each flight lists its measurements with their current values.
  - A corrected value shows what it was, why, and who corrected it.
  - Flight numbers already used come from the entry itself, not from the gap
    and result views.
- **Correct from what is shown.** "Correct" beside a recorded value opens the
  amendment form for that flight and measurement, showing the current value.
- **Check replays against the engine.** On
  `captureMeasurement.alreadyCaptured`, read the entry:
  - adopt the capture as done when the stored value equals the one sent, or
    when this phone sent it before (the engine stores a rounded value, which
    the UI must not compute);
  - otherwise report the **stored** value, with the way to correct it. Today
    the panel shows the scorer's own typed value instead.
- **Find the live entry.** Where `/entries` lists more than one `Original`
  entry, read each with `/entry` and take the one with no `annulment`. Today
  this case is reported as ambiguous.

## Why it matters

- Scorers correct what they can see ("I typed 215, it was 512").
- A retried save is right only if the stored value is the one sent.
- Multi-flight entries need the flight numbers already used.

## Before starting

- **Needs the deployed engine to serve `/entry`.** Run
  `npm run api:generate`, then `npm run api:check`, which CI also runs. Never
  hand-write the types.
- **Read** `completed/score-capture.md`, especially WI-6 (the save journal and
  replays) and WI-9 (amendments). Then `completed/ss_entry-measurements-read.md`,
  "What shipped".
- **Discharges** the `tech-debt.md` items that cite
  `ss_entry-measurements-read.md`.
- **`docs/architecture.md` §5** says a replay is adopted "when the value is
  the same". This story makes that true, but the rounding caveat above may
  call for an owner-approved wording change there.
