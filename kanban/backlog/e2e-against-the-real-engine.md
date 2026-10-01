# Story — End-to-end tests against the real engine

**Status:** Backlog · **Raised:** 2026-10-02 (LADR-0001)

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
- Start with the sign-in → who-am-i slice (`sign-in-and-identity.md`).
