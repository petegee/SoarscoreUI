# Story — Director shell and Run the day (Organise)

**Status:** In progress · **Raised:** 2026-11-11 (UX review against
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

- **Depends on** `persona-viewports.md` for the viewport-by-persona rule
  this story is checked against.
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

## Plan

A laptop-first director frame inside a competition, and the Day board rebuilt
as **Run the day**: a master list of task-rounds beside the selected
task-round's detail. Results loses every organiser control; Close becomes its
own section. Prepare and Draw keep today's pages until
`director-prepare-and-draw.md`.

The route shape this story settles (`…` = `/competitions/$competitionId`):

| URL | Section |
|---|---|
| `/` | Competitions list (a "New competition" button for organisers) |
| `/organise` | redirect → `/` |
| `/organise/new-competition` | create a competition (unchanged path) |
| `/organise/pilot-groups`, `…/$pilotGroupId` | pilot groups (unchanged) |
| `…/organise` | Prepare (today's Setup, unchanged) |
| `…/organise/draw` | Draw (today's, unchanged) |
| `…/organise/day` | Run the day (master) |
| `…/organise/day/$phase/$round/$taskRound` | Run the day (master + selected detail) |
| `…/organise/close` | Close (new) |
| `…/organise/history` | History (unchanged) |
| `…/score…`, `…/results…` | unchanged |

### Before starting, settled

- **Depends on `persona-viewports.md`** — settled: the rule is fixed by that
  story's Plan (owner-approved wording, 2026-11-11): Competitor, Scorer and
  Results screens are designed at 375 px; Organiser and Contest Director
  screens at about 1280 px; every screen still works at 375 px (no sideways
  page scroll, every action reachable). This story designs the director shell,
  Run the day and Close at about 1280 px and gives the 375 px floor in WI-3
  (the compact bar) and WI-6/WI-7 (the master–detail). `persona-viewports.md`
  is a conventions story that lands before this one; no code here depends on it
  beyond the rule text, so this story can be planned now and started after it.

- **Law 5** — settled: moving a control changes nothing about what it sends.
  Every action keeps its own button, its own confirm and one command, named as
  the API names it: `/complete-task-round`, `/reopen-task-round`,
  `/annul-task-round`, `/annul-entry`, `/record-entry-penalty`,
  `/record-competition-penalty`, `/record-discretionary-penalty`,
  `/append-reflight-group`, `/assign-group-spots`, `/open-entry`,
  `/record-reflight-ruling`, `/record-tie-break-outcome`,
  `/finalise-competition`. The components that move
  (`CompleteTaskRound`, `TaskRoundRulings`, `EntryRulings`, `ReflightSection`,
  `CompetitionPenalties`, `DiscretionaryPenaltyForm`, `TieBreakOutcomes`,
  `FinaliseCompetition`) keep what they send.
  - **One pre-existing exception, raised not created.** The finalise dialog's
    "Complete all rounds" sends one `/complete-task-round` per open round
    behind one button (`src/results/FinaliseCompetition.tsx:81-104`), which
    reads against law 5. This story preserves it as it moves to Close and
    records it in `tech-debt.md` for the owner to settle (amend law 5, or
    complete round by round).

- **Results viewers** — settled: with the controls moved, Results is read-only
  for everyone (R1–R3). The organiser-only controls found in `src/results/`
  are `FinaliseCompetition` and `TieBreakOutcomes`
  (`src/results/ResultsHome.tsx:105-115`), `CompleteTaskRound` and the
  "Finalise…" link (`src/results/TaskRoundResultsPage.tsx:146-148,182-189`),
  and the organiser branch of `RefusalNotice` — a link, not a command
  (`src/results/RefusalNotice.tsx:27`). The first three move to Run the
  day/Close; the `RefusalNotice` link stays and is re-pointed at the new homes.
  The "Provisional" badge, the "Changed since finalisation" alert and the
  declared-beside-derived rows stay (read-only, D4).

- **Entry rulings on the scorer's page** — settled: they live **only** in the
  task-round detail; `src/score/PilotPage.tsx` drops the `EntryRulings`
  section for organisers. Reasoning: the story's point is one page for the
  CD's day, and it names "entry rulings on the scorer's pilot page" as part of
  the split it fixes; the detail lists every entry of the round, which is where
  a ruling is seen in context. D4 is unaffected — the pilot's Score page keeps
  capture and amend (the detail's "who's missing" rows still link there), and
  it shows a read-only note when an entry is annulled, so a refused capture is
  explained, with a link back to the detail to change the ruling. One
  implementation, one set of commands, no second ruling UI to drift.

- **URLs** — settled (table above). `organise/day` and `organise/history` keep
  their paths; the global `/organise` redirects to `/` (its two jobs — a new
  competition, and pilot groups — move to the list and the sidebar);
  `/organise/new-competition` and the pilot-group routes keep their paths. No
  existing score or results URL changes.

- **The sidebar** — settled: for an organiser inside a competition the sidebar
  is the competition navigation — Prepare, Draw, Run the day, Close, History,
  then Score and Results — plus the globals Competitions and Pilot groups. The
  competition page's area-tab row (`CompetitionLayout`) is hidden for
  organisers, so one navigation serves them; it stays for everyone else. The
  old side-menu competition subtree and the global "Organise" link go. Prepare
  links to today's Setup page and Draw to today's Draw page, unchanged until
  `director-prepare-and-draw.md`.

- **The stage marker** — settled: a descriptive label in the header derived
  from `/competition`, never a gate (law 6). `src/shell/stage.ts`
  `competitionStage(competition)`: a competition-scope finalisation → `close`;
  else no phase → `prepare`; else the live phase's draw accepted → `fly`; else
  `draw`. It reads only engine state (`finalisations[]` and
  `phases[].draw.status` via `livePhase`/`isAccepted`,
  `src/organise/draw.ts`), shows for organisers inside a competition, and
  disables nothing. It is not "where the contest is at": `fly` persists from
  draw acceptance to finalisation, whatever is flying
  (`docs/jobs-to-be-done.md` "What the app does not know").

- **Run the day master–detail** — settled: the master is every drawn
  task-round with its outstanding-pilot count (polled 30 s, one
  `/task-round-recording` per task-round as today, `useRecordings`); the
  selection is the URL (`organise/day/$phase/$round/$taskRound`), so a
  task-round is bookmarkable. On a phone the master is the page and the detail
  is a full-screen route; at `md` and up they sit side by side.

- **Close** — settled: Close hosts the final standings (read-only, shared with
  Results), the pending ties and Finalise, for organisers. Re-finalising after
  new tie-break outcomes (D7) is not built here — today's "Finalise while not
  finalised" is moved unchanged — and is raised as
  `close-re-finalise.md`.

- **The Shell is shared with `competitor-shell.md`** — both rework
  `src/shell/Shell.tsx`. Settled: whichever starts first builds the shell and
  the other rebases. `competitor-shell.md` owns the competitor frame (bottom
  tabs) and this story owns the organiser frame (sidebar), so the two frames
  are separate branches of the same decision.

- **End-to-end** — settled (line below): the story's screens are driven by
  `e2e/organiser-day.spec.ts`, which is rewritten to the new navigation.

**End-to-end:** rewrites and extends `e2e/organiser-day.spec.ts`, the spec the
story names. The journey now drives the director sidebar, the Run the day
master–detail, entry rulings in the task-round detail and Finalise on Close. It
keeps its engine-computed assertions — a capture leaving the chase list, a
penalty and an annulled entry changing the standings, annul and reopen —
because those depend on the real engine, which `fakeEngine.ts` can only
imitate. `npm run e2e` runs because the spec's screens change.

### WI-1 — Director navigation data (`src/shell/directorPages.ts`)

New `src/shell/directorPages.ts`: plain data with no import of the lazy chunks
(as `organisePages.ts` is today), so the first-load shell doesn't pull the
Organise area in.

- `DIRECTOR_SECTIONS`: `{ to, path, label }` for Prepare (`…/organise`), Draw
  (`…/organise/draw`), Run the day (`…/organise/day`), Close
  (`…/organise/close`) and History (`…/organise/history`).
- `DIRECTOR_AREAS`: Score (`…/score`) and Results (`…/results`).
- `GLOBAL_PAGES`: Competitions (`/`) and Pilot groups
  (`/organise/pilot-groups`).

Delete `src/shell/organisePages.ts` and `src/organise/OrganiseNav.tsx`. The
pages that render `OrganiseNav` (Setup, Draw, Day board, History) drop it — the
sidebar (WI-3) is the navigation now.

### WI-2 — The stage marker (`src/shell/stage.ts`, `src/shell/StageMarker.tsx`)

- `stage.ts` (pure, unit-tested): `type Stage = 'prepare' | 'draw' | 'fly' |
  'close'`; `competitionStage(competition): Stage` (the derivation above);
  `STAGE_LABEL`; `STAGE_STEPS` (the four-step order the marker draws).
- `StageMarker.tsx`: the header marker — the four steps with the current one
  named — reading `useCompetitionRecord(competitionId)`. No `disabled` prop, no
  navigation gate.
- Rendered in the header (WI-3) for an organiser inside a competition.
- Tests in `src/shell/stage.test.ts`.

### WI-3 — The director shell (`src/shell/Shell.tsx`, `src/shell/DirectorTabs.tsx`)

- For an organiser with a `competitionId` in the path, Shell renders:
  - the header: the app name, the `StageMarker` and the person menu;
  - the navbar: `GLOBAL_PAGES`, then the competition's name as a group with
    `DIRECTOR_SECTIONS`, then `DIRECTOR_AREAS`;
  - a phone bottom bar (`DirectorTabs`, an `AppShell.Footer` with
    `hiddenFrom="sm"`): **Score, Results, Run the day** (the day board);
  - no global "Organise" link and no `CompetitionOrganiseNav` subtree.
- For everyone else, the current frame (Competitions and the person menu);
  `competitor-shell.md` reworks the competitor frame separately.
- Reword the file's opening "Phone first" comment to the persona-viewport rule
  (`tech-debt.md`, `Source comments still state the old "Phone first" / 375 px rule`).
- The navbar still closes on a phone when a link is chosen.
- Extend `src/shell/navigation.test.tsx`: an organiser inside a competition
  sees the sections, the areas, the globals and the phone bar; a non-organiser
  does not; the stage marker shows the competition's stage.

### WI-4 — Retire the global Organise area, and the area tabs for organisers

- `src/competitions/CompetitionLayout.tsx`: hide the area-tab row
  (`nav aria-label="Competition areas"`) when `isOrganiser(person)`.
- Delete `src/organise/OrganiseHome.tsx`; `src/router.tsx` makes `/organise` a
  `redirect` to `/`.
- `src/competitions/CompetitionsPage.tsx`: an organiser gets a "New
  competition" `ButtonLink` to `/organise/new-competition` (in the header and
  in the empty state, replacing the "Creating one from Organise is on its way"
  text).
- `src/organise/NewCompetitionPage.tsx`: Cancel points at `/`.
- Keep `/organise/new-competition`, `/organise/pilot-groups` and
  `/organise/pilot-groups/$pilotGroupId` as they are.
- Tests: `src/shell/navigation.test.tsx` and `src/organise/organise.test.tsx`
  (the `/organise` refusal test becomes the redirect test; the new-competition
  entry point).

### WI-5 — Routes (`src/router.tsx`)

- Add `organiseCloseRoute` (`organise/close`) and `organiseDayTaskRoundRoute`
  (`organise/day/$phase/$round/$taskRound`), both lazy.
- `organiseRoute` becomes a `redirect` to `/`.
- Keep `organiseDayRoute`, `organiseHistoryRoute`, the score and results routes
  and the pilot-group routes.
- The day-detail route renders the same `RunDayPage` as `organise/day`; the page
  reads the optional task-round params (`useParams({ strict: false })` +
  `ordinal`, as `PilotPage` does).

### WI-6 — Run the day: the master list, and competition penalties

- `src/organise/RunDayPage.tsx` (replaces `DayBoardPage.tsx`), titled "Run the
  day":
  - **Left:** every drawn task-round from `/competition` (`drawnTaskRounds`),
    each a link to its detail route with the engine's state (`stateText`) and
    its outstanding count (`notRecordedCount` over `/task-round-recording`),
    polled at 30 s (`useRecordings`); a task-round whose phase's draw isn't
    accepted says so. The link is the selection; the selected row is marked.
  - **Below** (competition-scoped, so on the page and not the detail): the
    `CompetitionPenalties` section and `DiscretionaryPenaltyForm`, moved out of
    `DayBoardPage` into `src/organise/CompetitionPenalties.tsx` unchanged (one
    command each; the recorded list reads `/competition-penalties`).
- `src/organise/day.ts` is unchanged (`outstanding`, `stateText`, `mayAnnul`,
  `mayReopen`).

### WI-7 — The task-round detail: recording status and results

- `src/organise/TaskRoundDetail.tsx`, at the detail route:
  - header: the task-round label, its state badge, and a link to History
    (`…/organise/history`);
  - **Still to record:** from `/task-round-recording`, today's facts
    (`outstanding`: no entry, no flight, or a flight's `awaitingCapture`, named
    with the class's metric labels), each pilot a link to their Score page
    (`/score/$phase/$round/$taskRound/$competitorId`) to enter or correct;
  - **Results:** the task-round's group results (`useTaskRoundResult`) rendered
    by the extracted `src/results/GroupResults.tsx` (WI-10), group by group in
    draw order, exactly as the Results task-round page renders them (law 3:
    engine values only, `formatScore`);
  - a task-round the draw hasn't accepted says so.
- On a phone (`base`) the detail route renders the detail alone with a
  "← Run the day" link; at `md`+ the master list stays beside it.

### WI-8 — The task-round detail: lifecycle, reflights and rulings

- **Complete / Reopen / Annul:** `CompleteTaskRound` (moved to
  `src/organise/CompleteTaskRound.tsx`, WI-9) and the reopen/annul controls
  extracted from `DayBoardPage` into `src/organise/TaskRoundRulings.tsx`,
  unchanged in their commands, reasons and engine-rule gating (`mayAnnul`,
  `mayReopen`).
- **Reflights:** `ReflightSection` (`src/organise/ReflightsPanel.tsx`),
  unchanged.
- **Rulings:** move `src/score/EntryRulings.tsx` to
  `src/organise/EntryRulings.tsx` and give it a task-round mode: it reads
  `/task-round-entries`, groups by competitor (names from the roster), and
  renders each entry's annul/penalty controls (the existing `AnnulEntry` and
  `EntryPenalty`, one command each). Each entry's `groupId` comes from its own
  `groupRef`, not the page's group.
- `src/score/PilotPage.tsx`: drop the `EntryRulings` section; add a read-only
  note when the pilot's entry is annulled (reason, who, when) with a link to
  the task-round detail. Capture and amend are unchanged (D4).

### WI-9 — Close, and the CD's controls leave Results

- `src/organise/ClosePage.tsx` at `organise/close`:
  - the final standings, read-only, from the extracted
    `src/results/Standings.tsx` (WI-10);
  - `TieBreakOutcomes` (moved to `src/organise/TieBreakOutcomes.tsx`);
  - `FinaliseCompetition` (moved to `src/organise/FinaliseCompetition.tsx`),
    shown while the competition isn't finalised, exactly as today.
- Move the mutations out of `src/results/queries.ts` into
  `src/organise/queries.ts`: `useCompleteTaskRound`, `useFinaliseCompetition`
  and `useRecordTieBreakOutcome` (each re-reads the competition and
  `resultKeys` as now).
- Move `CompleteTaskRound.tsx`, `FinaliseCompetition.tsx` and
  `TieBreakOutcomes.tsx` from `src/results/` to `src/organise/`; update their
  imports (`pilotName` and `settledBy` stay in `src/results/standings.ts` and
  are imported).

### WI-10 — Extract the shared rendering

- `src/results/Standings.tsx`: the standings section lifted from
  `ResultsHome.tsx` — heading, the "Detailed view" link, the finalisation
  banner / provisional badge, the changed-since-finalisation alert, the table
  and the tie annotations. Read-only, no organiser controls. `ResultsHome` and
  `ClosePage` both render it. It stays under `src/results/` so the law-3 lint
  rule still covers it.
- `src/results/GroupResults.tsx`: `groupsInDrawOrder`, `GroupResults` and
  `ResultRow` lifted from `TaskRoundResultsPage.tsx`, used by the Results
  task-round page and the Run the day detail.
- `src/results/results.test.tsx` keeps its coverage; the new consumers' is in
  `src/organise/`.

### WI-11 — Results becomes read-only

- `src/results/ResultsHome.tsx`: drop `FinaliseCompetition` and
  `TieBreakOutcomes`; render the extracted `Standings`; keep Teams and Rounds.
- `src/results/TaskRoundResultsPage.tsx`: drop `CompleteTaskRound` and the
  "Finalise…" link; keep the results, the annulled alert and the refusal
  notice.
- `src/results/refusals.ts` / `RefusalNotice.tsx`: re-point each `fixAt` at its
  new home — an unanchored penalty and a reflight ruling → Run the day
  (`…/organise/day`), an unscorable entry → Score, setup → Prepare
  (`…/organise`) — and update the link labels ("Open Run the day", "Open
  Prepare").
- Delete `src/results/CompleteTaskRound.tsx`, `FinaliseCompetition.tsx` and
  `TieBreakOutcomes.tsx` (moved in WI-9).
- Extend `src/results/results.test.tsx`: no organiser controls on Results; the
  links point at the new screens.

### WI-12 — Tests (Vitest)

- `src/organise/runDay.test.tsx`: the master list's counts and links; the
  detail's recording facts, results, and each ruling's one command and body
  with the re-reads (law 7) and each refusal the screen explains; the phone
  behaviour (the detail route alone).
- `src/organise/close.test.tsx`: the standings, the ties and Finalise on Close.
- `src/organise/dayBoard.test.tsx` is retired into the above; the reopen/annul,
  penalty and reflight coverage moves with the components.
- `src/score/entryRulings.test.tsx` → `src/organise/entryRulings.test.tsx`.
- `src/shell/navigation.test.tsx`: the director sidebar, the globals, the phone
  bar and the stage marker; no global Organise link.
- `src/shell/stage.test.ts`: the four stages.
- `src/test/fakeEngine.ts`: the shapes the new screens read (already present for
  the day board); add only what the detail's all-entries rulings need.

### WI-13 — End-to-end

- Rewrite `e2e/organiser-day.spec.ts` to the new navigation: the director
  sidebar → Run the day; the master list's counts; a competitor's capture
  leaving the list; a pilot's Score page for entering and correcting; the entry
  penalty and the annulled entry from the task-round detail's Rulings; annul
  and reopen from the detail; Finalise on Close. Keep the engine-computed
  assertions (the standings after a penalty and an annulment; one person's
  capture showing for another).
- The seeded F5J tie-break stays in Vitest, as the spec says today.

### WI-14 — Inventories, docs and the owner

- **tech-debt.md:** update the entries whose files move (the rulings' focus and
  announcements, the field-tied input messages, the penalty list naming a
  task-round, the entry penalties not shown on the Score page, the ties'
  viewport check → Close); reword `playwright.config.ts`'s "375 px"
  comment (this story's share; `Shell.tsx`'s is `competitor-shell.md`'s); add
  the finalise dialog's "Complete all rounds" batch (law 5, pre-existing).
- **deferred-decisions.md:** none. The stage marker and the master–detail
  invent no "where the contest is at" state (`deferred-decisions.md` "No
  run-control" still holds).
- **New `backlog/` stub:** `close-re-finalise.md` — re-finalising after new
  tie-break outcomes (D7), which today's UI doesn't offer.
- **`ss_` story:** none. Every read and command this story uses already exists;
  the master list's per-task-round recording reads are the existing
  `ss_competition-recording-read.md` debt.
- **Owner:** approve the `docs/architecture.md` §4 update (the director shell's
  routes, Results read-only, Close); confirm the stage-marker derivation and
  that it shows for organisers only; confirm entry rulings leave the scorer's
  page; confirm hiding the area tabs for organisers; settle "Complete all
  rounds" (law 5).

### WI-15 — Verify and ship

- `npm run lint`, `npm run format:check`, `npm run build`, `npm test`.
- `npm run api:check`: no engine change, so it must pass unchanged.
- The viewport checks (`persona-viewports.md`): the director shell, Run the day
  (master and detail), Close and History at about 1280 px, and at 375 px (no
  sideways scroll, every action reachable, the phone bar and the full-screen
  detail), against the local engine as Pete.
- `npm run e2e` (the rewritten `organiser-day.spec.ts`).
- `ui-reviewer` over the diff; fix or record each finding.
- Move to `in-progress/` with the status header when code starts.
