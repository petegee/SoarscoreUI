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

- **Engine prerequisite 4 landed on 2026-10-02.** The deployed document types
  every response and has no `number | string` unions, so nothing is
  hand-written.
- **Decide where CI gets the engine's document.** Either fetch it from a
  running instance (`/openapi/v1.json` is anonymous) or use a pinned snapshot
  committed here; the drift check compares against that.
- Read `docs/architecture.md` §5 (wire protocol) and §9.
