# Story — Competitor home and entry refinements

**Status:** In progress · **Raised:** 2026-11-12 (owner review of the
competitor flow)

## What

Three refinements to the competitor's flow, from an owner review:

- **Home / selection page.** After sign-in a competitor is still taken straight
  to today's competition they're entered in when there is exactly one. When
  there is more than one, they land on the **competitions list** rather than
  the bespoke "Which competition today?" chooser. The list defaults to **My
  competitions** — the competitions they organise plus today's they're entered
  in, which is all the engine can tell cheaply — ordered **newest first**, with
  a **Show all competitions** switch.
- **Next entry after a save.** The own-entry form keeps the engine's result
  after a save (C1's confirmation) and adds a prominent **Next entry** action to
  the next unrecorded task-round in draw order, so the pilot need not return to
  the list and pick.
- **My draw.** Drop the one-line task summary from each My-draw row: the pilot
  knows the task, and it is clutter on a phone.

## Why it matters

Serves **C1, C2, C4, C5** (Competitor). Opening the app should reach the right
competition in one step, and entering a batch should be "enter, next, enter,
next" without a trip back to the list (C2). The draw row is the group, spot and
group-mates — the class's task summary repeats what the pilot already knows.
The engine has no cross-competition "my entries" read, so "My competitions" is
a best effort (organising + today's entered); a real read is handed over in
`ss_my-competitions-read.md` (CLAUDE.md law 1).

## Before starting

- Builds on `competitor-shell.md` (the landing, `/enter`, the competitor
  frame), `competitor-draw-and-standings.md` (My draw) and the merged director
  shell (the shared competitions list, `competitor-shell.md` WI-10's folded
  filters).
- **Law 6.** "Next unrecorded" is draw order, never "flying next"; the result
  that confirms a save is the engine's (law 3), never a client figure.
- The remembered-competition device preference (`src/shell/preferences.ts`)
  becomes unused once the chooser goes.
- `e2e/competition-day.spec.ts` drives the competitor landing, the entry flow
  and My draw; `src/competitions/landing.test.tsx` covers the chooser.

## Plan

- **WI-1 — "My competitions" on the list.** A `mine` filter on
  `src/competitions/CompetitionsPage.tsx`: the competitions the person organises
  (`organiserRef`, as `filters.ts`'s `organisedByMe` already checks) plus
  today's they're entered in (the landing's `ownFirst` fold, extracted to a
  shared hook so both use one fold and one query cache entry). A **Show all
  competitions** `Switch`, default off for a competitor (non-organiser) so the
  list opens on their competitions, on for an organiser (nothing is hidden for
  them). The list stays newest-first (`orderCompetitions`).
- **WI-2 — The landing's many-today case.** `src/competitions/LandingPage.tsx`:
  exactly one today's own-first still redirects to `/enter`; more than one
  renders the list (defaulting to My competitions) instead of the
  `ChooseToday` chooser, which is deleted. Remove the now-unused
  `src/shell/preferences.ts` and its test, and its `eslint.config.js`
  entries.
- **WI-3 — Next entry after a save.** `src/score/OwnEntryPage.tsx`: keep the
  saved confirmation and the engine's result, and add a primary **Next entry**
  link to the next unrecorded task-round after the current one in draw order
  (computed from the same `enterRows`/`ownDrawnTaskRounds` reads the entries
  list uses, shared through the query cache). When nothing is left, the saved
  confirmation stands as now. Pure helper unit-tested.
- **WI-4 — My draw without the summary.** Drop `summary` from
  `src/results/myDraw.ts`'s `MyDrawRow` and from the row in
  `src/results/MyDrawPage.tsx`; the row keeps round, task label, state, group,
  spot, group-mates and result.
- **WI-5 — The engine hand-over.** `kanban/blocked/ss_my-competitions-read.md`
  for a "my competitions" / "my entries" read, so "My competitions" stops
  being a fold.
- **WI-6 — Tests and end-to-end.** Update `src/competitions/landing.test.tsx`
  (the list default, not the chooser), the list and entry tests, and
  `e2e/competition-day.spec.ts` (the landing now shows the list; add the Next
  entry step). 375 px stays the competitor's design width.

**End-to-end:** extends `e2e/competition-day.spec.ts` — the landing, the Next
entry action and the draw row are engine-driven (today's folded record,
engine's statuses, engine's result), which `src/test/fakeEngine.ts` only
imitates. "None" would leave the owner's flow unverified.
