# Story — Generated API client

**Status:** Complete, built and verified 2026-10-02 · **Raised:** 2026-10-02 (LADR-0001)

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

## Plan, as built

**Decision: the document comes from the deployed engine.**
- It is what the deployed UI talks to, and it is anonymous.
- A local build of the same commit serves an identical document apart from
  `servers`.
- The generated types are committed, so a diff shows exactly what changed in
  the engine's contract.

- **WI-1, generation.**
  - `npm run api:generate` runs `openapi-typescript` (pinned through the
    lockfile) against `https://soarscore2-quiet-shadow-5419.fly.dev/openapi/v1.json`
    and writes `src/api/schema.d.ts`.
  - `ENGINE_URL` points it at another engine, such as a local one.
- **WI-2, the wrapper**, `src/api/client.ts`.
  - `createEngineClient({ baseUrl, getToken, fetch? })` returns
    `{ query, command }`, built on `openapi-fetch`.
  - The bearer token comes from `getToken` on every request. With no token,
    the call is anonymous.
  - `query(path, params)` resolves to the typed `200` body.
  - `command(path, body?)` resolves to `{ value, warnings }`, whichever shape
    the engine sent (§5: only commands with advisories send the envelope).
  - Every failure rejects with an `ApiError { status, code, detail, defects }`:
    - `code` is the ProblemDetails `title`;
    - an error body that isn't a problem gives `http.<status>`;
    - a network failure gives `network.unreachable` with status `0`.
  - `Schema<'Name'>` names a generated schema.
- **WI-3, tests.** `src/api/client.test.ts` uses a fake `fetch` to cover:
  - URLs, headers and bodies;
  - both success shapes;
  - problem mapping, non-problem errors and network failure.

  Type-level assertions run under `tsc -b`.
- **WI-4, drift guard.**
  - `npm run api:check` regenerates and fails if `src/api/schema.d.ts`
    changed.
  - CI runs it in build-and-test, so drift blocks a deploy, and also daily
    on a schedule, so engine drift shows up even when the UI is idle.
- **WI-5, docs.** `docs/architecture.md` §9 and the README.

## Verification

- **Tests:** `npm test` passes 12 tests, 11 of them for the client:
  - the method, URL, query string, token and JSON body on the wire;
  - both success shapes, and the bodiless `/link-sign-in`;
  - a ProblemDetails with defects;
  - a non-problem `502`;
  - a network failure;
  - a token failure propagating unchanged without calling the engine.
- **Type checks:** `npm run build` (`tsc -b`) checks the type-level
  assertions.
  - Result types come from the document.
  - Optional and absent parameters and bodies are accepted.
  - A missing required parameter, a command used as a query, and a missing
    command body are all rejected.
  - Proven by a deliberately wrong assertion in a scratch file, which failed
    `tsc` and was removed.
- **Lint** is clean, including on the generated file.
- **Drift guard:**
  - `npm run api:check` exits `0` against the deployed engine;
  - it exits `1` with the diff shown against a locally served copy of the
    document with one schema property added.
- **Same contract locally:** `src/api/schema.d.ts` from the deployed engine
  is byte-identical to what a local build of SoarScore2 `be4899e` generates.
