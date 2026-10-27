# Story — End-to-end tests against the real engine

**Status:** Complete 2026-10-27 · **Raised:** 2026-10-02 (LADR-0001) · **Started:** 2026-10-27

## What

Playwright tests that drive the built SPA against a **real** SoarScore2
instance running on SQLite with `mock` auth (persona tokens), locally and in
GitHub Actions. In CI, check out `petegee/Soarscore2` read-only, build it
outside its tree, start it, then run the suite.

## Why it matters

- Mocked component tests can't catch wire drift, CORS behaviour, or the
  engine's real refusal codes.
- The engine boots in seconds, seeds its own class corpus, and needs no
  Docker in `sqlite` mode, so high-fidelity tests are cheap.

## Before starting

- Law 1: nothing may be written into a SoarScore2 checkout's tree.
  - Build with `--artifacts-path` outside it.
  - Point the SQLite database outside it.
  - See `README.md`, "Running locally".
- **Decide which engine commit CI tests against:** `master` HEAD, or a pinned
  commit bumped deliberately.
  - **Decided 2026-10-27 (owner): `master` HEAD.** An engine change that
    breaks the UI shows at once, including on the daily scheduled run; the
    cost is that a red e2e job may be the engine's doing, not ours.
- Start with the sign-in → who-am-i slice (`sign-in-and-identity.md`).

## Plan

One harness serves local runs and CI the same way:

- The engine is built into `~/.cache/soarscore-e2e` (CI: the runner's temp
  directory) with `--artifacts-path`, never into the SoarScore2 tree.
- It runs under its own `E2E` environment, on port 5100, with a fresh SQLite
  database each run and settings we commit (`e2e/appsettings.E2E.json`,
  copied into the build output). A developer's own engine on 5000 and its
  data are untouched.
- A Vite dev server on port 5175 points at it in `mock` auth mode. The
  development sign-in exists only in dev builds, so e2e drives the dev
  server, not `dist/`.
- Tests sign in with the persona tokens the engine prints at startup, read
  from its log; no token is committed.

### Work items

- **WI-1** The harness: Playwright, `e2e/engine.mjs` (build and start the
  engine outside its tree), the E2E settings, `playwright.config.ts`
  starting the engine and the dev server, `npm run e2e`.
  - **Done 2026-10-27.** Builds into `~/.cache/soarscore-e2e`; the suite runs in about 10 s.
- **WI-2** The sign-in → who-am-i slice (`sign-in-and-identity.md`): each
  persona signs in through the development sign-in, and the app shows what
  the engine says that person may do.
  - **Done 2026-10-27** (`e2e/sign-in.spec.ts`): Pete, Tama and FieldRig
    each see their role and only their areas; a token the engine didn't
    sign is refused with "Sign in again". Each runs at 375 px and on a
    desktop.
- **WI-3** A CI job: check out `petegee/Soarscore2` at `master` HEAD
  read-only, set up .NET, build outside its tree, run the suite, upload the
  report on failure. SoarScore2 is private, so the job needs a read-only
  token secret (`SOARSCORE2_READ_TOKEN`); until it is set the job skips with
  a notice, as the deploy does without its Fly token.
  - **Done 2026-10-27**, but not yet run in CI: it skips until the owner
    adds `SOARSCORE2_READ_TOKEN` (README "End-to-end tests"). The token
    goes only to the engine checkout, never into the job's environment. A
    deploy waits on the job (`deferred-decisions.md`, "No bypass of the e2e
    gate on deploys").
- **WI-4** Further journeys, each its own item when picked up: organiser
  sets up and draws a competition; a scorer captures a flight and sees the
  engine's result; standings show it.
  - **Done 2026-10-27** (`e2e/competition-day.spec.ts`), as one test in steps,
    at 375 px and on a desktop:
    - Pete creates an F5J competition, enters Tama and himself, and sets
      "Only competitors in this competition". The setting is read back after
      a reload.
    - He draws one round. The engine draws two pilots despite its advisory
      group size and records a warning. He accepts it.
    - On a second phone, Tama records a flight and sees the engine's result:
      1000, and 482 before normalising.
    - On a third, FieldRig (not entered) is told he can't enter scores.
    - Pete's pilot list shows Tama's values, read with `/task-round-entries`.
    - The standings show Tama first on 1000, and "No result yet" for Pete.
  - The numbers come from the engine's seeded F5J class. A change there turns
    the job red, which is the cost of testing against `master` HEAD.
  - FieldRig's refusal is the UI's access check (`src/shell/access.ts`)
    reading the engine's real policy and roster. The UI hides capture from
    people it would refuse, so an engine `auth.*` refusal of a capture can't
    be reached through the screens. The sign-in slice covers a real engine
    refusal (an unsigned token).
