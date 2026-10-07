# SS Story — A read of the seeded landing tapes

**Status:** Complete 2026-10-06: landed in SoarScore2 as
`kanban/completed/ss_tape-catalogue-on-the-wire.md` (`fc3dfcf`) and verified
from the UI side (see "What shipped") · **Raised:** 2026-10-06
(owner MVP stance on `class-parameters-and-instruments.md`: organisers pick
from pre-defined seeded tapes; new tapes are added out of band by the owner)

## Hand-over to SoarScore2

### What

SoarscoreUI needs to read the seeded landing-tape catalogue so an organiser
can pick a tape for a competition instead of typing scale definitions.

### Verified facts (SoarScore2 `92d8f68`, read-only, 2026-10-06)

- The seed tool holds a **tape catalogue**: `tools/Soarscore.SeedData/TapeCorpus.cs`
  (4 tapes: nz-f3j-side, nz-f3b-side, nz-ales-m-10m, tape-measure), shaped by
  `TapeDefinition.cs` (marks + unit + off-tape reading).
- The catalogue is **emitted as JSON files** by the seed tool
  (`tools/Soarscore.SeedData/Program.cs:50,113`) and consumed by engine tests —
  but **never enters the running engine**: boot seeding publishes class
  definitions from top-level `*.json` and explicitly skips the tapes
  subdirectory (`src/Soarscore.Application/Seeding/ClassCorpusSeeder.cs:58-63`).
- There is **no tape read**: `src/Soarscore.Api/Queries/Queries.cs:18-42`
  lists no tape query, and nothing under `src/` references `TapeCorpus`.
- Declaring stays as it is: per-competition whole-set
  `/declare-instruments`, corrected whole with a reason
  (`src/Soarscore.Api/Commands/Commands.cs:42-43`). The UI will send a
  picked seed tape's full definition by value; no write-path change is asked
  for.

### Why it matters to the UI

MVP stance: no tape authoring in the UI at all. Setup offers the seeded
tapes (or distances only); anything else is an out-of-band request to the
owner, who adds it to the seed catalogue.

### Proposed shape (SoarScore2 to settle)

- Serve the seeded catalogue through a read (e.g. `/tapes`): name, metric,
  unit, marks, off-tape reading per tape — whatever shape
  `/declare-instruments` will accept back verbatim.
- Tapes are still validated per declaration against the adopted class, so a
  seed that cannot score a class keeps its current stable refusal.

### Design questions

- Serve the seeds statically from the emitted JSON, or load them into the
  engine at boot like the class corpus?
- When the owner adds a tape out of band, is a redeploy + reseed enough for
  running deployments to see it?

### Acceptance

- [ ] The UI can list the seeded tapes with their full scale definitions.
- [ ] Declaring a picked seed tape (by value) scores as the equivalent
  hand-typed declaration does today.

## What shipped (UI side, 2026-10-06)

- `GET /tapes` + `GET /tape`, serving
  `TapeView{key, displayName, unit, marks, offTapeReading}` keyed by file
  stem; four pinned tapes; snapshot semantics unchanged (declare copies the
  scale field-for-field, display name used as the declared instrument name).
- The UI consumes it in `class-parameters-and-instruments.md` WI-3
  (`TapesPanel.tsx`): list → pick → declare; repick → correct with reason.
  `src/api/schema.d.ts` regenerated against the local engine at `fc3dfcf`.

## What SoarscoreUI does once this lands

- Setup gains a tape picker: the seeded tapes, or distances only; one
  `/declare-instruments`, later changes via `/correct-instrument-declaration`
  with a reason.
- The scorer form's `instrument` field (still deferred) will offer the
  competition's in-force tapes.
