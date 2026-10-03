# Story — Class parameters and instruments (Organise)

**Status:** Backlog · **Raised:** 2026-10-03 (split from
`competition-setup.md`)

## What

The class-driven parts of setup. The UI renders them from the class
definition and never from the class name (law 4).

- **Parameters** (`/bind-parameter`). For each parameter the class declares:
  - its current binding, or else the class default;
  - an input by `kind` (`Number` with its `unit`, `Flag`), or a choice when
    the class gives `allowedValues`.
  - Bound at `CompetitionSetup` (these freeze at draw acceptance,
    `competition.parameter.frozen`) or `BeforeFlying` (these stay bindable).
    `PerRound` parameters (for example F3K working times) belong with the
    day's running.
  - `by` is filled from `/who-am-i`.
- **Instruments** (`/declare-instruments`). The whole set of reading scales in
  force (a landing tape's marks map to distance readings). An empty set is
  valid for distance-only classes. Changes afterwards go through
  `/correct-instrument-declaration` with a reason.
- **Readings on an instrument in the scorer's form.** Once instruments are
  declared, a landing can be captured as a mark on a named tape
  (`instrument` on `/capture-measurement` and `/amend-measurement`; refused
  `captureMeasurement.readingNotOnScale` off the tape's reading set).
  `score-capture.md` sends plain distances, with no instrument.

## Why it matters

16 of the 17 seeded classes declare parameters. Some have no default, so
scores can't resolve until they are bound. Clubs whose tapes differ from
the class's assumptions need instruments declared before landings score
correctly.

## Before starting

- Integrators guide §5, Phase A: binding points, the freeze rules, and
  instruments as a whole-set declaration.
- Read the class model in `src/api/schema.d.ts`: `Parameter`,
  `ParameterBindingPoint`, `MeasuredValue`, `DeclaredInstrument` and
  `ReadingScale`.
- **The draw waits on some of these.** A group-size parameter with no value
  refuses `/draw-phase` (`drawPhase.parameterUnbound`). `draw-review.md`
  explains that refusal and points here.
