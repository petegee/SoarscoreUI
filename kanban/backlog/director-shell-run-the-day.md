# Story — Director shell and Run the day (Organise)

**Status:** Backlog · **Raised:** 2026-11-11 (UX review against
`docs/jobs-to-be-done.md`)

## What

A laptop-first frame for an organiser inside a competition, and the Day
board rebuilt as the Contest Director's one page for the day.

- **The shell.** A persistent left sidebar shaped by the competition's
  lifecycle: Prepare, Draw, Run the day, Close, History, plus Score and
  Results. A stage marker in the header (Prepare → Draw → Fly → Close) shows
  where the competition is from engine state; it never disables anything
  (law 6). Prepare and Draw keep today's pages until
  `director-prepare-and-draw.md`.
- **One meaning for "Organise".** New competition becomes a button on the
  organiser's competition list, and Pilot groups a sidebar item; the global
  `/organise` area and the duplicate competition subtree in the side menu go.
- **Run the day, master–detail.**
  - Left: every task-round with how many pilots it still waits on, polled.
  - Right: the selected task-round: recording status by group and who's
    missing (each a link to enter or correct their score), the results,
    Complete / Reopen / Annul, reflights, and entry rulings and penalties.
  - Competition penalties stay on the page.
- **Close.** Tie-break outcomes and Finalise move here from Results, beside
  the final standings. Results keeps a read-only "Finalised" banner.
- **History** linked from the task-round detail.
- **On a phone.** The director shell drops to a compact bottom bar (Score,
  Results, Day board); the task-round detail opens full screen. Prepare,
  Draw and Close are reachable and usable at 375 px, not designed for it.

## Why it matters

Serves **D1–D8** (Contest Director) and **O1, O7** (Organiser). The CD runs
the day from a laptop at the field table, between other duties. Today the
day is split across three areas: completing a task-round is in Results,
entry rulings on the scorer's pilot page, tie-breaks and Finalise in
Results, reflights and penalties on the Day board, which is a phone-shaped
stack of cards. "Organise" means both a global area and a competition's
setup.

## Before starting

- **Depends on** `persona-viewports.md` for the 375 px rule this story is
  checked against.
- **Law 5.** Each ruling and lifecycle action stays one command. Moving a
  control doesn't change what it sends.
- **Results viewers.** With Finalise and tie-breaks gone from Results, it is
  read-only for everyone (R1–R3). Check `src/results/` for other
  organiser-only controls.
- **Entry rulings on the scorer's page** (`src/score/PilotPage.tsx`,
  `EntryRulings`): decide whether they also stay there for an organiser
  entering a score, or live only in the task-round detail.
- **URLs.** `organise/day`, `organise/history` and the global `/organise`
  routes keep working or redirect.
- **End-to-end:** `e2e/organiser-day.spec.ts` drives the Day board; decide at
  start.
