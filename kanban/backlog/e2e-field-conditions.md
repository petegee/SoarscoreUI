# Story — E2E journey: capture on a patchy phone connection (Score)

**Status:** Backlog · **Raised:** 2026-12-18 (Playwright coverage review)

## What

A journey on the phone project that does what a phone in a field does:

- **A draft survives a reload.** Type part of a capture, reload, sign in
  again as the same persona, and find the draft. Sign in as someone else on
  the same browser context and don't (`src/drafts/store.ts`).
- **Loss of signal.** With the context offline (`context.setOffline`), a
  read retries and then explains; back online, it recovers with no reload
  (`src/common/retry.ts`).
- **A save while offline.** Check what the person sees, and that the typed
  values are not lost.
- **Signing out** with drafts kept says how many there are, then clears them.

## Why it matters

Serves C1, C2 and S2: competitors and scorers on their own phones,
outdoors, often with weak signal. Drafts and retries are covered in Vitest,
but only a real browser shows local storage, a reload, and a real network
failure together.

## Before starting

- **After** `e2e-foundations.md`.
- **Check** what a reload does in mock sign-in mode: tokens are kept in
  memory, so the test has to sign in again. Auth0's silent resume
  (`src/auth/resume.ts`) can't be exercised in mock mode, so it is out of
  scope here.
- **Decide** whether a save while offline is a behaviour to pin down or
  first a question for the owner.
- **End-to-end:** new spec `e2e/field-conditions.spec.ts`.
