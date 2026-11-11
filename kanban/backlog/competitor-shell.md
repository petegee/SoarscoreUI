# Story — Competitor shell and own-entry flow (Score)

**Status:** Backlog · **Raised:** 2026-11-11 (UX review against
`docs/jobs-to-be-done.md`)

## What

A phone-first frame for a competitor inside a competition, built around
entering their own score.

- **The shell.** Bottom tabs for the competition (Enter, Standings, My draw),
  with no side menu or burger. Large targets, high contrast. The Standings
  and My draw tabs are `competitor-draw-and-standings.md`. Until that lands,
  Standings opens today's Results and My draw is absent.
- **Landing.** Opening the app goes straight to the Enter tab of today's
  competition the person is a live competitor in. With more than one, they
  choose once, and the choice is remembered on the device (a display
  preference, in try/catch storage). The full competition list stays
  reachable, with its filters folded behind a "Filter" control.
- **Enter: the queue.**
  - The person's own unrecorded entries (and those with missing values), in
    draw order. Each row shows round, task, group, spot and a one-line task
    summary (working time, launches, what's measured) rendered from the class
    definition (law 4).
  - Tap a row, enter, Save, and back to the queue with that row gone:
    "enter, next, enter, next".
  - Entries already recorded are listed below; tapping one opens the amend
    form.
  - Every entry is reachable in any order; nothing is gated on time or order
    (law 6). The app never presumes which entry was just flown.
- **Form header.** Round, task, group, spot and the task summary above the
  form. After saving, one line confirms it with the engine's result for the
  entry.
- **Own-first for every live competitor** whose competition's capture policy
  admits them, not only under `OwnEntryOnly`.
- **Score another pilot.** Where the policy allows scoring others
  (`AnyRegisteredPerson`, `CompetitorsOnly`, an allow-list naming them), a
  secondary link opens today's round → pilot path, with unrecorded pilots
  first, a search by name or number, and **Next unrecorded pilot** after
  Save. Organisers keep that path as their main one.

## Why it matters

Serves **C1, C2, C3** (Competitor) and **S1, S2, S3** (Scorer for others).
C1 is the app's most frequent job, done on a phone, outdoors, between other
things. Today it takes Competitions → card → Score → task-round → round page
→ pilot before the form, and the own-entry shortcuts only appear under
`OwnEntryOnly`.

## Before starting

- **Finding "today's competition I'm entered in".** `GET /competitions`
  carries no competitor list (`src/shell/access.ts`, `canScore`). Either
  read `/competition` for today's competitions only (usually one or two), or
  raise an `ss_` story for a "my competitions" or "my entries" read. Decide
  first; it shapes the landing.
- **What exists to build on.** `src/score/PilotPage.tsx` already has the
  own-entry navigation (`nextOwnTaskRound`, "Your next group", previous and
  next arrows); `ScoreHome.tsx` and `TaskRoundPage.tsx` have the `selfOnly`
  shortcuts. The new queue may replace these for competitors.
- **Not "up next".** `kanban/deferred-decisions.md` "No run-control and no
  'now flying' state", and `docs/jobs-to-be-done.md` "What the app does not
  know". The queue is "not recorded yet", never "flying next".
- **Organisers who are also competitors.** Decide which shell they get in a
  competition they're entered in, and how they switch hats.
- **Task summary.** Parameter-bound timing resolves to the competition's
  bound value, per round where bound per round (`per-round-parameters.md`).
  No prose rules text: the class definition has none.
- **URLs.** New routes go in `src/router.tsx`; existing score URLs keep
  working or redirect.
- **End-to-end:** decide at start; `e2e/competition-day.spec.ts` drives the
  score screens.
