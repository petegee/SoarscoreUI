# SS Story — A duration hint on the metric definition

**Status:** Blocked (awaiting SoarScore2) · **Raised:** 2026-10-23
(`engineering-rigour.md` WI-7; discharges the law-4 `flightTime`
entry in `kanban/tech-debt.md`)

## What

The Score area shows and takes a flight time as minutes and seconds (`7:05`),
because that is how a timekeeper reads a stopwatch. Today it decides which
metric is a flight time by the metric's **name**, `flightTime`. That is a name
a class declares, so it breaks law 4. This story asks SoarScore2 to say on the
metric definition itself that a metric is a duration meant to be read as
minutes and seconds, so the UI can read the hint instead of the name.

## Blocking note

- **Nothing in the UI waits on it.** Capture works today; the debt is that a
  class whose duration metric has another name (`glideTime`, `targetTime`)
  gets plain seconds, and that the UI knows a class's vocabulary.
- **When it lands**, a small UI change regenerates `src/api/schema.d.ts`,
  reads the hint in `src/common/metricDisplay.ts` (`formatMeasurement`,
  `formatConsumed`) and `src/score/typed.ts` (`isFlightTime`), drops the three
  `eslint-disable-next-line laws/no-class-specific-logic` lines there, and
  ticks the tech-debt entry.

## Hand-over to SoarScore2

### What

Add an optional, additive presentation hint to `MetricDefinition` saying that
a `Number` metric is a duration to be shown and entered as minutes and
seconds. Declare it on the seeded metrics that should read that way.

### Verified facts

Observed read-only on 2026-10-23 in the SoarScore2 working tree (branch
`master` at `2d09966`):

- `src/Soarscore.Domain/PublishedClassDefinition/ScoringVocabulary.cs:39`:
  `MetricDefinition` has `Name`, `Kind` (`:43`), `Unit` (`:45`, a free
  string), `DeclaredBeforeLaunch`, `Precision` (`:51`) and `WhenNotRecorded`.
  Nothing says how a value should be read by people.
- `tools/Soarscore.SeedData/Authoring.cs:111`: `Metric.Number(name, unit,
  mode, precision, …)` builds every numeric metric. Every time metric in the
  corpus has unit `"s"`, but they don't all read the same way:
  - `flightTime` (`SeedF3J.cs:25`, `SeedF5J.cs:38`, `SeedF3K.cs:23`,
    `SeedF3B.cs:26` and the NZ classes): a duration of minutes, read off a
    stopwatch as M:SS.
  - `glideTime` (`SeedX5j.cs:30`): also a duration of minutes.
  - `targetTime` (`SeedF3K.cs:114`, `SeedF5K.cs:253`, `SeedF5kNdc.cs:274`):
    a time the pilot announces before launch, also minutes.
  - `courseTime` (`SeedF3B.cs:121`, `SeedF3F.cs:31`): a speed or course time
    of tens of seconds, kept to hundredths. Seconds, not M:SS.
- So **the unit can't decide it**: `"s"` covers both kinds, and the UI must not
  pick by name (law 4) or by name-plus-unit.
- The UI reads metric definitions from `GET /class-definition` and from
  `competition.adoptedRules.definition` on `GET /competition`; both carry
  `MetricDefinition` as above (the UI's generated `MetricDefinition` has
  `name`, `kind`, `unit`, `declaredBeforeLaunch`, `precision`,
  `whenNotRecorded`).

### Why it matters to the UI

- **Law 4** (SoarscoreUI CLAUDE.md): nothing in the UI may branch on a class,
  metric, task or penalty name. The UI does, in three places
  (`src/common/metricDisplay.ts` and `src/score/typed.ts`),
  each carrying a lint disable that points at the `flightTime` entry in
  `kanban/tech-debt.md`.
- **Scorers on phones.** Typing `425` for a 7:05 flight is slow and
  error-prone outdoors; the minutes/seconds boxes exist for that. A class
  whose duration metric isn't named `flightTime` loses them.
- With a hint, a new class gets the right input with no UI change.

### Proposed shape (SoarScore2 to settle)

- An optional field on `MetricDefinition`, for example
  `display: "duration"` (absent means a plain number), or a closed enum such
  as `MetricDisplay { Plain, MinutesSeconds }`. Additive (NFR-2): existing
  definitions without it keep their meaning.
- Valid only on `Number` metrics with a time unit; adoption refuses it
  elsewhere with a stable code.
- The seed tool declares it on `flightTime`, `glideTime` and `targetTime`, and
  not on `courseTime`.
- Presentation only: it changes nothing in capture, rounding or scoring.

### Design questions

- Is "duration" the right concept, or is the hint really a display format
  (`M:SS` versus seconds) that may grow other values (hours, distances in
  km)?
- Should parameters carry the same hint? Some are times too
  (`contestTime`, `SeedNzHThermal2m.cs:127`; `targetTime`,
  `SeedNzMAles200.cs:121`), and Class values shows them as plain seconds.
- Does it belong in the class's published, hashed definition (so a change is a
  new class version), or beside it as presentation metadata?
- Should a capture precision finer than a second (F3K's 0.1 s) be shown as
  `M:SS.s`? The UI does that today from `precision`; confirm it stays the
  UI's call.

### Acceptance

- `GET /class-definition` and `GET /competition` carry the hint on each
  metric that declares it, and omit it (or say plain) elsewhere.
- The seeded corpus declares it on the flight, glide and target times, and
  not on the course times.
- The OpenAPI document describes the field, so the UI's `npm run
  api:generate` picks it up.
