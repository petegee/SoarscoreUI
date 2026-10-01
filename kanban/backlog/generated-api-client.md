# Story — Generated API client

**Status:** Backlog · **Raised:** 2026-10-02 (LADR-0001)

## What

The typed client every screen uses:
- types generated from the engine's `/openapi/v1.json` with `openapi-typescript`;
- calls made through `openapi-fetch`.

A thin wrapper owns:
- the bearer token;
- unwrapping the `{value, warnings}` envelope;
- mapping RFC 9457 ProblemDetails to an `ApiError { status, code, detail, defects }`
  keyed by the stable `title` code.

CI regenerates the types and fails on drift.

## Why it matters

- The engine's command/query layer changed in 18 commits in 30 days.
  Hand-written wire types drift silently, and generated ones fail the build.
- Branching on stable failure codes (`openEntry.alreadyOpen`,
  `captureMeasurement.alreadyCaptured`, …) is how the UI honours the engine's
  wire rules (integrators guide §8.3).

## Before starting

- **Depends on** `blocked/ss_engine-prerequisites.md` item 4 for *response*
  types. Request types generate today.
  - Until item 4 lands, hand-write the response views in one module that
    item 4 deletes.
  - The live document types every number as `number | string`. Normalise
    that in one place, not per call site.
- **Decide where CI gets the engine's document.** Either fetch it from a
  running instance (`/openapi/v1.json` is anonymous) or use a pinned snapshot
  committed here; the drift check compares against that.
- Read `docs/architecture.md` §5 (wire protocol) and §9.
