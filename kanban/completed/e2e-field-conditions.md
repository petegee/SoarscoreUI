# Story — E2E journey: capture on a patchy phone connection (Score)

**Status:** Completed · **Raised:** 2026-12-18 (Playwright coverage review) · **Started:** 2026-12-21 · **Completed:** 2026-12-21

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
- **Save while offline (owner, 2026-12-21): pin it down — pinned, and the
  premise was wrong.** The plan below expected `CaptureForm` to show
  `explainCaptureFailure`'s `network.unreachable` words ("…this isn't saved
  yet. What you typed is kept…"). The browser shows something else, and it is
  structural, not a race:
  - the save fails at its first step (`open-entry`, no response) in ~2 ms;
  - the mutation's error state is dispatched only **after** its `onSettled`
    settles — and `useSaveFlights`'s `onSettled` awaits `useRefetchRuling`'s
    invalidations (`src/score/queries.ts`), whose re-reads retry for the
    ~3 s window `retryUnlessRefused` allows;
  - when the error state finally lands, the re-reads' failure has already
    flipped the page to `LoadFailed` (`entryReads` fails on the recording
    read), in the same render — so the form's alert never gets its turn and
    the scorer sees the Save button sit busy, then "Couldn't load this".
  What survives and what follows: the draft keeps everything typed
  (`settle()` runs, nothing was journalled), Try again brings the form back
  with the draft restored, and Save again completes the save. That is the
  behaviour the journey pins; it still matches `deferred-decisions.md` "No
  offline capture queue" (the user retries, input survives). The silent busy
  window and the unreachable alert go to `tech-debt.md` for the owner.
- **Cutting the signal before a route's code has loaded hard-navigates
  (found 2026-12-21, first run).** The journeys first load each route online,
  then cut, then navigate again. Cold, a cut signal fails the lazy import
  itself, and TanStack Router's `lazyRouteComponent` reads a failed module
  fetch ("Failed to fetch dynamically imported module…") as "a newer
  deployment replaced the URL" and calls `window.location.reload()` — once
  per error, guarded by `sessionStorage`. With the signal still down the
  reload lands on Chrome's error page and the app is gone. That is the
  library's designed recovery for post-deployment chunk misses (the reload
  re-fetches everything, so a recovering signal lands the app fine), and the
  production build splits routes the same way, so it is the field's real
  shape on a first visit — recorded, not changed.
- **`context.setOffline` is the wrong tool for "no signal" (found 2026-12-21,
  first run).** It fires the browser's offline event, and TanStack Query
  (`networkMode: 'online'`, the default, unset in `main.tsx`) then **pauses**
  reads and mutations instead of failing them: a save pressed offline sends no
  request at all and waits in line until the browser comes back online — no
  explanation, no failure. That is a different scenario from a patchy phone
  connection, where the phone's network stays up and the requests fail: that is
  what `src/common/retry.ts` and `explainCaptureFailure`'s `network.unreachable`
  are written for. The journeys therefore cut the signal by aborting requests
  (`context.route` + `route.abort()`), which rejects fetches the way a real dead
  connection does. The offline pause itself goes to `tech-debt.md`: it is
  incidental RQ behaviour, untested, and the Save button sits pending with no
  word about waiting for signal.

**Work items (as built):**

- **WI-1 A draft survives a reload.** As Tama, open her entry, type a value
  without saving, reload: still signed in (the development token lives in
  `sessionStorage`), the "Unsaved entry restored" alert, and the typed value
  still in its box.
- **WI-2 Signing out says what it discards.** With that draft on the device,
  the person menu's Sign out warns "Signing out discards 1 unsaved entry on this
  device."; "Yes, sign out" lands on the development sign-in and no
  `soarscore.capture.v1:` key remains in local storage.
- **WI-3 A draft is kept for its typist alone.** Tama types; a second tab in the
  same browser context signs in as Pete and opens the same pilot's page: no
  restored alert, the boxes empty, and Tama's draft pruned from storage at his
  sign-in (`pruneDrafts`).
- **WI-4 Loss of signal.** The route is loaded online first (see the
  hard-navigation finding), the signal is cut, and the entry is opened again:
  its reads fail, retry (`READ_RETRIES`, ~3 s) and then explain — the gate's
  competition read first, then the entry's roster and recording, one `LoadFailed`
  at a time. Back online, each failed read gets its own "Try again" (three
  clicks in the journey), and the form comes back with no reload. The exact
  trigger and recovery path were settled by what the browser showed and pinned
  as found; the one-read-at-a-time failover is the existing design
  (`entryReads` checks record → roster → recording in order), so the click
  count needs no new stub.
- **WI-5 A save while offline.** Type, cut, Save: the save fails at its first
  step and the page fails over to `LoadFailed` after the retry window — the
  form's "Not saved yet" words never appear (pinned with a `toHaveCount(0)`;
  the finding above says why). The signal returns: "Try again" brings the form
  back with the draft restored and every typed value in its box, and Save
  completes: "Saved. SoarScore has it." and the engine's result below.
- **WI-6 Gates and board.** `npm run lint`, `format:check`, `build`, `npm test`
  and `npm run e2e` green; `ui-reviewer` over the diff; reconcile
  `tech-debt.md` and `deferred-decisions.md`.

**Risks to watch when the spec first runs — what happened:**

- The guards' console filter: no offline noise tripped it. The only console
  error the cut produced was the filter's own case — "Failed to load resource"
  from the aborted lazy import on the first run's cold navigation; the warm
  journeys produced none at all.
- The axe scans saw the failure pages (`LoadFailed`, the red alerts) at the
  journeys' end states; no new violation.
- The "Try again" count: one per failed read — three in WI-4 (the gate's
  competition read, the roster, the recording). Pinned by the journey's loop.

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
