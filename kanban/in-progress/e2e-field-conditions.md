# Story — E2E journey: capture on a patchy phone connection (Score)

**Status:** In progress · **Raised:** 2026-12-18 (Playwright coverage review) · **Started:** 2026-12-21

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

## Plan

Started 2026-12-21. One spec, `e2e/field-conditions.spec.ts`, four journeys;
each seeds its own competition through the `drawnCompetition` fixture (F5J,
Tama and Pete, one round, `CompetitorsOnly` — the shape `competition-day.spec.ts`
proves), so the journeys stay parallel-safe.

**Findings that settled the Before-starting questions:**

- **A reload keeps the sign-in.** This story's note that mock tokens live in
  memory is stale: `DevSession` has kept the token in `sessionStorage` since
  the first commit (`72a8fb7`, 2026-10-02), so a reload stays signed in and the
  draft journey needs no second sign-in. Auth0's silent resume (`src/auth/resume.ts`)
  still can't be exercised in mock mode and stays out of scope.
- **Save while offline (owner, 2026-12-21): pin it down.** The app already
  behaves deliberately: the composite fails at its first step (`open-entry`, no
  response), `CaptureForm` shows `explainCaptureFailure`'s `network.unreachable`
  words ("…this isn't saved yet. What you typed is kept…"), the draft keeps the
  typed values, and Save again once signal returns completes the save. The
  journey pins this; it matches `deferred-decisions.md` "No offline capture queue".

**Work items:**

- **WI-1 A draft survives a reload.** As Tama, open her entry, type a value
  without saving, reload: still signed in, the "Unsaved entry restored" alert,
  and the typed value still in its box.
- **WI-2 Signing out says what it discards.** With that draft on the device,
  the person menu's Sign out warns "Signing out discards 1 unsaved entry on this
  device."; "Yes, sign out" lands on the development sign-in and no
  `soarscore.capture.v1:` key remains in local storage.
- **WI-3 A draft is kept for its typist alone.** Tama types; a second tab in the
  same browser context signs in as Pete and opens the same pilot's page: no
  restored alert, the boxes empty, and Tama's draft pruned from storage at his
  sign-in (`pruneDrafts`).
- **WI-4 Loss of signal.** With the context offline, a read retries
  (`READ_RETRIES`) and then explains; back online it recovers with no reload.
  The exact trigger — a client-side navigation whose reads must fetch, a
  background refetch of a cached read — and the recovery path (Try again, focus
  refetch, or a poll) are settled by what the real browser shows, and pinned as
  found.
- **WI-5 A save while offline.** Type, go offline, Save: the
  `network.unreachable` words and the typed values still in the boxes; back
  online, Save: "Saved." and the engine's result below.
- **WI-6 Gates and board.** `npm run lint`, `format:check`, `build`, `npm test`
  and `npm run e2e` green; `ui-reviewer` over the diff; reconcile
  `tech-debt.md` and `deferred-decisions.md`.

**Risks to watch when the spec first runs:**

- The guards' console filter drops "Failed to load resource" but not other
  offline noise (e.g. the Vite HMR websocket failing to reconnect); if that
  trips a test, it is a finding to record, not to hide.
- The axe scan sees the failure pages (`LoadFailed`, the red alerts); a contrast
  finding there is fixed or recorded under "e2e guards: known axe violations".
- `TaskRoundPage` and `OwnEntryPage` fail one read at a time, so recovery by
  "Try again" may need one click per failed read; whatever the real count, the
  journey pins it, and a clunky count is a finding for a new stub, not a fix
  inside this story.

**End-to-end:** new spec `e2e/field-conditions.spec.ts`: drafts, retries and
sign-out are what local storage, a reload and a real network failure do
together, which only a real browser shows (Why it matters).

## Before starting

- **After** `e2e-foundations.md`.
- **Check** what a reload does in mock sign-in mode: tokens are kept in
  memory, so the test has to sign in again. Auth0's silent resume
  (`src/auth/resume.ts`) can't be exercised in mock mode, so it is out of
  scope here.
- **Decide** whether a save while offline is a behaviour to pin down or
  first a question for the owner.
- **End-to-end:** new spec `e2e/field-conditions.spec.ts`.
