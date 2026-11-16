# Story — Round scores in the Results standings (Results)

**Status:** Complete, built 2026-11-17 (code found uncommitted on the branch;
recorded here, reviewed and landed the same day) · **Raised:** 2026-11-17

## What

- The Results standings table gains one column per accepted drawn task-round,
  each showing the pilot's score in that round from `/task-round-result` — the
  engine's normalised result, read as it arrives (law 3). A dash means not yet
  recorded or not drawn; an annulled round says so. A line under the heading
  says what the columns mean and when a round read failed.
- On a phone the columns stay hidden until the viewer taps **Show round
  scores** (an `aria-expanded` toggle); on a laptop or big screen they show by
  default. The table then scrolls inside its own container, never the page.
- Task-round labels are simplified and shared: "Round 2 - Duration" instead of
  "Round 2 · Task F5J - Duration", with the task-round ordinal added only where
  two task-rounds of a round fly the same task ("(task 2)"). One `roundLabel` /
  `taskRoundLabel` / `taskRoundLabelAt` in `src/common/taskRounds.ts` now feeds
  the standings' headers, the Score capture header, Run the day, draw review,
  My draw, the detailed view and page titles. `taskDisplayName` is removed.

## Why it matters

Serves **R1** (a Results viewer reading the standings). A viewer who wants to
see how a pilot's placing built up can read each round's score in the standings
instead of opening the detailed view or each round's results. The short shared
label keeps the new columns narrow enough to read on a laptop and makes the
same round recognisable across Results, Score and Organise.

## Before starting

- **Law 3.** Each column is the engine's `rawScore` for the pilot's counted
  result in that group — the figure the detailed view labels "Norm" — through
  `formatScore`. No sums, drops or comparisons in the client.
- **Law 4.** The label's task name comes from the class definition; no class
  code is named in the UI.
- **Law 7.** The columns poll at the standings' own interval.
  `useTaskRoundResults` moved from `src/results/queries.ts` to
  `src/common/queries.ts` so Results and the detailed view share one query.
- The N `/task-round-result` reads per poll are the accepted club-scale debt in
  `tech-debt.md`; no `ss_` story is needed to land this.

## Plan (as built)

- **WI-1 — one short label.** `roundLabel`, `taskRoundLabel` and
  `taskRoundLabelAt` in `src/common/taskRounds.ts`; `taskDisplayName` goes.
  Capture, draw review, Run the day, My draw, the detailed view, page titles
  and their tests follow the new label.
- **WI-2 — the columns.** `roundScoreOf` in `src/common/standings.ts`, the
  `showRounds` prop and phone toggle in `src/common/Standings.tsx`, a scrolling
  table on narrow screens, and `useTaskRoundResults` shared from
  `src/common/queries.ts`.
- **WI-3 — tests.** Vitest covers the phone toggle, the wide default, the
  engine's scores and the failed-read notice. The e2e selectors follow the new
  label.

**End-to-end:** updates `e2e/competition-day.spec.ts`,
`e2e/organiser-day.spec.ts` and `e2e/entry-card-normalised-points.spec.ts`,
which find task-rounds by their old "·" label. Two standings assertions also
had to name the last cell (the overall Score) rather than "a 1000 cell": with
the round columns shown on desktop, Tama's row has two. `npm run e2e` passes on
both the phone (375 px) and desktop projects.

## What shipped

- `src/common/taskRounds.ts`, `src/common/standings.ts`,
  `src/common/queries.ts`, `src/common/Standings.tsx`: the shared label,
  `roundScoreOf`, the shared multi-round read and the standings' columns.
- `src/results/ResultsHome.tsx`, `src/results/queries.ts`,
  `src/results/DetailedResults.tsx`, `src/results/MyDrawPage.tsx`,
  `src/results/PilotResultsPage.tsx`: pass `showRounds`, drop the local query,
  follow the new label.
- `src/score/EntryCapture.tsx`, `src/score/PilotPage.tsx`,
  `src/score/OwnEntryPage.tsx`, `src/organise/DrawReview.tsx`: the new label.
- Vitest and e2e tests across Results, Score, Organise and page titles.

## Verification

- **Gates (2026-11-17):** `npm run lint`, `npm run format:check`,
  `npm run build` (first-load JavaScript 260.9 kB gzipped, budget 285 kB) and
  `npm test` (932/932) green. `npm run api:check` not run: the engine contract
  is unchanged and `src/api/schema.d.ts` was not touched.
- **End-to-end (2026-11-17):** `npm run e2e` green on both projects after the
  stale "·" selectors and two ambiguous Score assertions were updated.
- **Review:** `ui-review` run over the diff. Its two P2 findings were fixed —
  the stale e2e selectors and a test for a failed `/task-round-result` read.
  The three P3s (one read per round, the phone's off-screen Score column and a
  failed round read with no retry of its own) are recorded in `tech-debt.md`.
- **Viewport check (2026-11-17):** the Results standings driven in a browser
  against the local engine at 1280 px and 375 px (F5J and ALES 200 competitions
  with recorded scores). At 1280 px the round columns show by default; at
  375 px they stay hidden until **Show round scores** is tapped. The round
  scores match the engine's (e.g. 88 / 118 and 67 / 97 per round), the page has
  no horizontal overflow, and the console is clean. The Score capture, Run the
  day and My draw labels were checked at 375 px by the e2e phone project.
