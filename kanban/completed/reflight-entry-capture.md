# Story — A fresh reflight entry offers the capture form (Score)

**Status:** Complete, built 2026-12-19 · **Raised:** 2026-12-19 (found by the e2e-reflights journey)

## What

On a competitor's pilot page, a fresh reflight entry (opened by the organiser's
grant, holding no flights yet) shows a closed "Additional flights or metrics"
disclosure reading "Nothing is missing", over "Correct a recorded value…" and
"No result". The competitor must open it and press "Add a flight". For a
single-flight class there is no way to add a flight at all. The reflight's save
also shows no "Saved" notice.

Expected: a fresh reflight entry offers the capture form directly, like a first
entry, with the same saved notice, for single- and multi-flight classes alike.

## Why it matters

Serves C1 (enter my own score) and S1 (enter the score of a pilot I timed): a
reflight is flown and recorded like any flight, and must not need hidden steps.

## Before starting

- Law 4: the rows come from what the class definition declares
  (`initialFlightCount`, `isSingleFlight`), never a class code.
- Law 5: saving stays the capture composite (`open-flight` →
  `capture-measurement` onto the existing entry).
- Law 6: capture is offered whenever structurally possible.

## Plan

- **WI-1** Failing Vitest tests: fresh reflight entry, single- and multi-flight,
  shows the open form and a Saved notice.
- **WI-2** Treat an entry holding no flights as fresh: start with the task's
  usual flight rows, show the form open under "Record flight(s)", and show the
  Saved notice after a reflight save.
- **WI-3** Gate: lint, format, build, test, 375 px check, e2e, ui-reviewer.

**End-to-end:** extends the reflights journey (`e2e-reflights.md`, PR #29) once
on main; otherwise none, because Vitest covers the form logic.

## As built

- `EntryCaptureForm`/`CaptureForm` take `fresh`: an entry holding no flights is
  filled in like a first entry (usual flight rows, open form headed "Record
  flight(s)", no correct-a-value box, add-a-flight limit as for a new entry).
  `ReflightEntry` passes `entry.flights.length === 0` and shows the Saved notice.
- Verified: lint, format, build, `npm test` (1004), `npm run e2e` (38 passed,
  before PR #29's reflights journey is on main, so that journey is not yet
  covered), ui-reviewer run (findings fixed; stale Saved notice in tech-debt).
- 375 px: the form is the already-checked first-entry form in the same
  section; no new layout, and no separate browser pass was made.
