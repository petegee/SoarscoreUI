# Story — Competitor home and entry refinements

**Status:** Complete, built 2026-11-12 · **Raised:** 2026-11-12 (owner review
of the competitor flow)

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
  and My draw; `src/competitions/landing.test.tsx` covers the landing.

## Plan

- **WI-1 — "My competitions" on the list.** A `mine` filter on
  `src/competitions/CompetitionsPage.tsx`: the competitions the person organises
  (`organiserRef`, as `filters.ts`'s `organisedByMe` already checks) plus
  today's they're entered in (the landing's `ownFirst` fold, extracted to
  `src/competitions/myCompetitions.ts` so both use one fold and one query cache
  entry). A **Show all competitions** `Switch`; the landing passes the selection
  default so the many-today case opens on their competitions, while a direct
  visit to `/competitions` shows all and the switch narrows. Today's own-first
  competitions show a direct **Enter** link on their card — on the selection
  page, where the fold runs; a direct "show all" visit reaches them through
  Score. The list stays newest-first (`orderCompetitions`).
- **WI-2 — The landing's many-today case.** `src/competitions/LandingPage.tsx`:
  exactly one today's own-first still redirects to `/enter`; more than one
  renders the list defaulted to My competitions instead of the `ChooseToday`
  chooser, which is deleted; none renders the list showing all. The now-unused
  `src/shell/preferences.ts` and its test, and its `eslint.config.js` entries,
  are removed.
- **WI-3 — Next entry after a save.** `src/score/OwnEntryPage.tsx`: the saved
  confirmation and the engine's result stay, with a primary **Next entry** link
  to the next unrecorded task-round after the current one in draw order — the
  pure `nextPendingAfter` over the same `enterRows`/`ownDrawnTaskRounds` reads
  the entries list uses (shared through the query cache). When nothing is left,
  the saved confirmation stands as now.
- **WI-4 — My draw without the summary.** `summary` dropped from
  `src/results/myDraw.ts`'s `MyDrawRow` and from the row in
  `src/results/MyDrawPage.tsx`; the row keeps round, task label, state, group,
  spot, group-mates and result.
- **WI-5 — The engine hand-over.** the `ss_my-competitions-read.md` story, so
  "My competitions" stops being a fold.
- **WI-6 — Tests and end-to-end.** `src/competitions/landing.test.tsx` rewritten
  around the list default; `src/score/enterRows.test.ts` and
  `src/score/enter.test.tsx` cover `nextPendingAfter` and the Next entry link;
  `e2e/competition-day.spec.ts` updated for the landing (list, not chooser).

**End-to-end:** extends `e2e/competition-day.spec.ts` — the landing now resolves
to the list defaulted to My competitions, which is engine-driven (today's folded
record). The journey draws one round, so the Next entry action has no second
unrecorded entry to advance to; it is covered by `src/score/enter.test.tsx`
instead.

## Verification

- **Built** 2026-11-12. `npm run lint`, `npm run format:check`, `npm run build`
  and `npm test` (925 tests) all pass; `npm run e2e` passes 14/14 against the
  local engine (phone + desktop).
- **Tests:** `landing.test.tsx` (auto to one; the list defaulted to My
  competitions with a "Show all" switch and an Enter link; none → all),
  `enterRows.test.ts` (`nextPendingAfter`), `enter.test.tsx` (the Next entry
  link beside the result), `myDrawRows.test.ts` (no summary).
- **375 px:** the competitor's design width; the e2e phone project drives the
  landing/list and the entry flow at 375 px. `npm run api:check` is unchanged
  (no engine contract change).
- **Owner items:** take `ss_my-competitions-read.md` to SoarScore2; the "My
  competitions" filter is the cheap best effort until it lands.
