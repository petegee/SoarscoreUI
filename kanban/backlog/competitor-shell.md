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

## Plan

A phone-first competitor frame for one competition, built around entering the
person's own scores. The competitor's primary path becomes a **queue** of
their own entries (the new `/enter` route), with the existing round → pilot
path kept as the secondary "score another pilot" route. The frame and the
landing key off one new access rule, `ownFirst`.

This story does **not** build Standings-as-a-competitor-view or My draw: those
are `competitor-draw-and-standings.md`, which owns the other two tabs. Until
it lands, the Standings tab opens the existing Results page and the My draw
tab is absent.

### Before starting, settled

- **Finding "today's competition I'm entered in" — a concrete read, no engine
  change.** Checked the engine (2026-11-11, SoarScore2 `Queries.cs`):
  - `/competitions` (`FindCompetitions.cs:14`) takes only `OnOrAfter` and
    `ClassContentHash`; its row (`CompetitionSummary.cs:24-50`) carries the
    capture policy and `organiserRef` but **no competitor list**, so it can't
    say whether the caller is entered.
  - `/entries` requires `CompetitionRef` (`FindEntries.cs:17-23`), so there is
    no cross-competition "my entries" read either.
  - The only read that names a person's competitor entry is the folded
    `/competition` (`Competition.competitors[].personRef`, `Competition.cs`),
    which `src/shell/access.ts` `competitorEntry` already reads.
  - **Decision:** the landing reads `/competitions` (cached), keeps the ones
    `whenIs(…, localToday()) === 'today'` (`src/competitions/dates.ts`), then
    reads `/competition` for each of those and keeps the ones where the person
    is a live competitor. Usually one or two reads of a record the
    competition's own pages read anyway (same query key, so cached).
  - **No `ss_` story.** The engine *can* answer it, so none is raised; the
    cost is recorded as tech-debt (WI-12) with a note that a future "my
    competitions" read would remove the folds. It is not invented here.
- **What exists to build on.** `src/score/PilotPage.tsx` already has the
  own-entry wiring: `nextOwnTaskRound`/`prevOwnTaskRound` and the "Your next
  group" / previous-next arrows (`src/common/taskRounds.ts`), and
  `ScoreHome.tsx`/`TaskRoundPage.tsx` have the `selfOnly` shortcuts. The queue
  is the own-first path for **every** admitted live competitor; the existing
  `selfOnly` shortcuts stay only under `OwnEntryOnly` (where the score path is
  self-only and a bookmark must keep working). The capture form is reused, not
  duplicated: the form-and-result wiring in `PilotPage.tsx` is extracted so
  both the score pilot route and the new own-entry route use it (WI-7).
- **Not "up next".** The queue is "not recorded yet" in **draw order**, never
  "flying next" (`deferred-decisions.md` "No run-control"; the jobs-to-be-done
  doc's "What the app does not know"). It never says which entry was just
  flown; every entry is reachable in any order (law 6).
- **Organisers who are also competitors — the organiser frame; the hats are
  URLs.** New rule `ownFirst(person, competition) = isLiveCompetitor &&
  canScoreRecord && !isOrganiser` (`src/shell/access.ts`). The competitor
  frame (bottom tabs) and the landing redirect key off `ownFirst`. An
  organiser who is also a competitor keeps the organiser frame and lands on
  the list, and reaches their own queue through an "Enter my scores" link on
  the competition page; they switch hats by navigating between `/enter` and
  the Organise URLs. Reasoning: Organise is their primary job and the frame
  must not hide it; `docs/jobs-to-be-done.md` "One person, several hats …
  the person switches hats; the screens don't blur"; the phone frame for a
  flying CD is `director-shell-run-the-day.md`'s.
- **Task summary (law 4, per-round parameters).** New
  `src/common/taskSummary.ts`: `taskSummary(task, competition, ref)` renders
  the task's timing (`workingTime`, `maxLaunches` — `NumberOrParam`, a literal
  or `{param}`) and its measured metrics (`metrics[].name` through
  `metricName`). A parameter-bound timing resolves for the round in the same
  order as `organise/parameters.ts` `roundParameterValues`: round-scoped
  binding → unscoped binding → class default. Bound values are named with the
  class's own label (`parameterLabel`), never a hard-coded one. No prose rules
  text: the class definition has none. The shared binding lookups move to
  `src/common/parameters.ts` so the common module never imports the lazy
  `organise/` chunk.
- **URLs.** New: `/competitions` (the list), `/competitions/$competitionId/
  enter` (the queue), `/competitions/$competitionId/enter/$phase/$round/
  $taskRound` (the own-entry form). `/` becomes the landing. Existing score
  URLs (`/score`, `/score/$phase/$round/$taskRound`, `…/$competitorId`) are
  **unchanged** and keep working: they remain the round → pilot scorer path
  (organisers, and the competitor's secondary "score another pilot" link), so
  no redirect is needed and bookmarks hold. `/my-draw` is reserved for the
  sibling story and not added now.
- **A device display preference.** The remembered "which of today's
  competitions" choice is device state, not server state (law 7): new
  `src/shell/preferences.ts` with the try/catch pattern of `src/auth/resume.ts`,
  added to `eslint.config.js` `STORAGE_FILES`. `docs/architecture.md` §7/§8
  say browser storage is only drafts and sign-in bookkeeping, so the one-line
  doc update needs the owner (WI-12).

**End-to-end:** extends `e2e/competition-day.spec.ts`, because the queue and
the frame depend on what the real engine computes (a competitor's entry
status per task-round, spots, and the folded `/competition` the landing reads)
— exactly what `src/test/fakeEngine.ts` can only imitate. The spec already
builds a competition with Tama entered under `CompetitorsOnly`; the new step
drives Tama's landing/queue and asserts the engine's statuses. `npm run e2e`
runs because the score screens change.

### WI-1 — Access rules (`src/shell/access.ts`)

- `ownFirst(person, competition)`: a live competitor the policy admits who is
  not an organiser. The competitor frame and the landing key off this.
- `canEnterOwnScores(person, competition)`: a live competitor the policy
  admits (organisers included). Gates the "Enter my scores" link for an
  organiser-competitor and the queue's own gate.
- `canScoreOthers(person, competition)`: `canScoreRecord` and the mode admits
  others (`AnyRegisteredPerson`, `CompetitorsOnly`, `AllowList`) or the person
  is an organiser. Shows the queue's secondary link.
- Tests in `src/shell/access.test.ts`: each policy mode, a withdrawn
  competitor, a non-entered person, and an organiser-competitor.

### WI-2 — The landing (`src/competitions/LandingPage.tsx`, `src/router.tsx`)

- Reads `/competitions` (`useCompetitions`) and, for today's, `/competition`
  (`useQueries`). Keeps those where `ownFirst`.
- One → `<Navigate to="/competitions/$competitionId/enter">`. More than one →
  a small chooser (today's entered competitions, the remembered one first,
  and a "See all competitions" link); choosing navigates and remembers the
  id (WI-3). None → render `CompetitionsPage` (the list).
- Router: new `/` → `LandingPage`; change the existing `competitionsRoute`
  from `/` to `competitions` (the list); keep `competitions/$competitionId`
  and every other route as it is.
- Tests in `src/competitions/landing.test.tsx`.

### WI-3 — Device display preference (`src/shell/preferences.ts`)

- `rememberedCompetition()` / `rememberCompetition(id)`, try/catch like
  `src/auth/resume.ts`; never throws. Add the file to `eslint.config.js`
  `STORAGE_FILES`.
- The landing uses it only when the remembered id is still one of today's
  `ownFirst` competitions; otherwise it decides afresh.
- Tests alongside the landing's.

### WI-4 — The competitor frame (`src/shell/Shell.tsx`,
`src/shell/CompetitorTabs.tsx`)

- `Shell` already reads `competitionId` and the competition record (for the
  organiser nav). When the person is `ownFirst` for the current competition,
  render the `AppShell` with the navbar/burger suppressed and a bottom tab
  bar; otherwise the current frame. The header (app name, person menu) stays.
- `CompetitorTabs`: **Enter** → `/competitions/$competitionId/enter`,
  **Standings** → `/competitions/$competitionId/results`. **My draw** is
  absent until `competitor-draw-and-standings.md`. Targets are large and
  high-contrast (375 px).
- The list stays reachable: the header logo and the "Competitions" nav link
  point at `/competitions`.
- Tests in `src/shell/navigation.test.tsx`: a live competitor gets the tabs
  and no burger; an organiser does not; an organiser-competitor gets the
  organiser frame.

### WI-5 — The competition page (`src/competitions/CompetitionLayout.tsx`)

- When the person is `ownFirst`, hide the area-tab row (the bottom tabs are
  the competition navigation).
- When the person is a live competitor the policy admits **and** an organiser
  (so not `ownFirst`), show an "Enter my scores" link to `/enter` beside the
  area tabs.
- Tests in `src/shell/navigation.test.tsx`.

### WI-6 — The queue (`src/score/EnterQueuePage.tsx`, `src/score/queue.ts`)

- Route `/competitions/$competitionId/enter`, lazy, gated like the Score area
  (`ScoreGate`).
- Reads: `/competition` (the draw, once, never polled), `/competition-roster`
  (the person's name/number), and `/task-round-recording` for each drawn
  task-round the person is in (polled at 30 s, the Score list's interval).
- `queue.ts` (pure, unit-tested): from the draw + recordings, one row per
  task-round the person is drawn in, in draw order, each with the person's
  status (`pilotStatus`, `src/score/status.ts`) and spot (the recording's
  `spots`). Unrecorded rows (`notRecorded`, `noFlights`, `missing`) first,
  recorded below. Each row: round, task, group, spot, and `taskSummary`.
- Rows link to the own-entry form (WI-7): unrecorded → `/enter/$phase/$round/
  $taskRound`; recorded → the same route (the form shows recorded values and
  the amend form).
- Secondary link "Score another pilot" when `canScoreOthers`: →
  `/competitions/$competitionId/score` (the round → pilot path, WI-9).
- Tests in `src/score/queue.test.ts` and `src/score/enterQueue.test.tsx`.

### WI-7 — The own-entry form (`src/score/OwnEntryPage.tsx`,
`src/score/EntryCapture.tsx`)

- Route `/competitions/$competitionId/enter/$phase/$round/$taskRound`, lazy.
- Extract the form-and-result wiring from `PilotPage.tsx` (`PilotWork`,
  `initialRows`, and the reads in `PilotLoaded`) into `EntryCapture.tsx`,
  parameterised by the pilot, the task-round and the after-save behaviour.
  `PilotPage` keeps the score-route behaviour (next unrecorded pilot / own
  next group); `OwnEntryPage` returns to the queue.
- Header: round, task, group, spot and the `taskSummary` line above the form.
  After Save, one line confirms it with the engine's result for the entry
  (`EntryResult`), then back to the queue, where the row is now recorded
  ("enter, next, enter, next").
- No reflights, rulings or own-nav here (those stay on the score route).
- Tests in `src/score/enterQueue.test.tsx` and `src/score/score.test.tsx`.

### WI-8 — The task summary (`src/common/taskSummary.ts`,
`src/common/parameters.ts`)

- Move `bindingFor`/`roundBindingFor`/`defaultFor` from
  `src/organise/parameters.ts` to `src/common/parameters.ts` (re-exported so
  no call site changes) and add `resolveNumberOrParam(competition, ref, value)`.
- `taskSummary(task, competition, ref)`: working time (from `timing.kind`,
  `Fixed` or `UntilAllFlightsComplete`), launches (`maxLaunches`), and what is
  measured (`metrics[].name` via `metricName`). Bound values carry the class's
  own label. Law 4: everything comes from the adopted class definition; no
  class name or metric name is branched on.
- Tests in `src/common/taskSummary.test.ts`: a literal working time, a
  `{param}` bound unscoped, and the same parameter bound per round (the round
  value wins).

### WI-9 — Score another pilot (`src/score/TaskRoundPage.tsx`)

- The round's pilot list gains a name-or-number search and lists unrecorded
  pilots first (grouped as now); "Next pilot not recorded" after Save is
  already there (`nextNotRecorded`). This is the path the queue's secondary
  link opens, and the organiser's main one.
- Tests in `src/score/score.test.tsx`.

### WI-10 — The list's filters fold away
(`src/competitions/CompetitionsPage.tsx`)

- The filter bar (`FilterBar`) folds behind a "Filter" control (Mantine
  `Collapse`), shown when the list is reached from the competitor frame; the
  fields are unchanged. Keep it open when any filter is active.
- Tests in `src/competitions/list.test.tsx` (or `navigation.test.tsx`).

### WI-11 — Test support (`src/test/fakeEngine.ts`)

- Give the fake the shapes this story reads: several today's competitions with
  different capture policies and competitor entries, and per-task-round
  recordings/spots for the own queue. Reuse what `score.test.tsx` and
  `navigation.test.tsx` already set up; add only what is missing.

### WI-12 — Inventories and follow-ups

- **tech-debt.md:** raised now (planned 2026-11-11):
  - the landing folds `/competition` for each of today's competitions to
    learn whether the person is entered;
  - the existing "One recording read per task-round on the Score list" entry
    now also names the queue (WI-6), which polls the same way;
  - the existing "Source comments still state the old 'Phone first' / 375 px
    rule" entry: reword `src/shell/Shell.tsx`'s comment here (this story
    reworks the file); leave `playwright.config.ts`'s to
    `director-shell-run-the-day.md`.
- **deferred-decisions.md:** raised now — the UI answers "my competitions" by
  folding today's `/competition` reads rather than asking the engine for a
  "my competitions" read; reopen if the fold count grows or a client-side
  read of a person's entries is wanted elsewhere.
- **New `backlog/` stubs:** none. Standings and My draw are
  `competitor-draw-and-standings.md`; home-screen install is
  `installable-app.md`.
- **`ss_` story:** none. The engine answers every read this story needs.
- **Owner:** approve the one-line `docs/architecture.md` §7/§8 storage
  sentence to name the device display preference (WI-3), and the reworded
  "Phone first" comment now that `persona-viewports.md` has settled the
  viewport-by-persona rule (owner-approved 2026-11-11).

### WI-13 — Verify and ship

- `npm run lint`, `npm run format:check`, `npm run build`, `npm test`.
- `npm run api:check`: no engine change, so it must pass unchanged.
- The 375 px check in a browser against the local engine, as Tama (a live
  competitor under each admitting policy) and as Pete (organiser and
  competitor): the landing, the queue, entering and returning, the Standings
  tab, and the organiser-competitor's "Enter my scores".
- `npm run e2e` (the extended `competition-day.spec.ts`).
- `ui-reviewer` over the diff; fix or record each finding.
- Move to `in-progress/` with the status header when code starts, per the
  kanban skill ("Start a story", step 2); reconcile the inventories on
  completion.
