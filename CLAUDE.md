# CLAUDE.md — SoarscoreUI

Master context for every Claude session or agent on this repo. Keep it
succinct; add only fundamentals, and fix anything that goes stale.

## What this is

SoarscoreUI is the web UI for the **SoarScore2** scoring engine for
radio-control glider competitions. SoarScore2 is a sibling repo,
`~/Source/SoarScore2` (`github.com/petegee/Soarscore2`). It is a headless,
event-sourced .NET service with an intent-based REST API and no UI of its own.

- Organisers create and manage competitions.
- Scorers enter what they observed on **their own phones** as the day goes on.
- Everyone signed in sees results and **current standings**: whatever is known
  at that moment, since the engine derives results from what has been entered.

The UI sits **beside** the proceedings, not in charge of them:

- Scores may lag a round or two, or until lunchtime.
- They are expected in as soon as practical, and certainly before the day
  ends, for interim results.
- The UI never models what is flying now.

**Stack:** a static React 19 + strict TypeScript single-page app (Vite) that
calls the SoarScore2 API directly from the browser, with Auth0 sign-in
(PKCE). It has no backend of its own, polls for live views, and deploys as
nginx on Fly.io.

- Architecture: `docs/architecture.md`.
- Decision record: `docs/ladr/ladr-0001-ui-architecture.md`.

**Status:** early v1 build-out. `kanban/` shows what's done and what's next.
The engine changes v1 needed landed on 2026-10-02
(`kanban/completed/ss_engine-prerequisites.md`).

## Laws (breaking any of these is a design error, not a style choice)

1. **Never edit the SoarScore2 repo, ever.**
   - This covers code, docs, kanban, config, branches and commits, without
     exception.
   - Read it freely. Don't run anything that writes into its tree:
     - no builds into its `bin/`/`obj/`;
     - no databases created inside it;
     - no `graphify update`;
     - no git commands there.
   - When the UI needs an engine change, write an `ss_` story in
     `kanban/blocked/` with a standalone **"Hand-over to SoarScore2"** section
     (see "Working the board"). The owner orchestrates it from the SoarScore2
     side. You may say what you wanted to change and why; never make the
     change.
2. **Pure client.** The SoarScore2 API is the only server. No backend, BFF or
   proxy of our own.
3. **No score arithmetic in the client.** Scores, totals, placings and
   normalisation come only from engine reads (`/competition-result`,
   `/task-round-result`, and so on), rendered as they arrive.
4. **No class-specific logic.**
   - Everything that varies by competition class (metrics, flights,
     penalties, parameters) comes from `GET /class-definition`.
   - Never branch on F3K, F5J, ALES or any other class code or name.
5. **Task-based UI.**
   - One user action issues one intent command, named as the API names it.
   - Never hide a batch of commands behind one button.
   - The one composite is recording a flight: `open-entry` → `open-flight` →
     `capture-measurement`.
   - **Settings exception** (owner, 2026-10-23; LADR-0001):
     - A settings page's one Save may send each setting the organiser
       changed as its own command, named as the API names it, one after
       another.
     - It shows any refusal against its own setting.
     - An unchanged setting sends nothing, and Save never adds an action the
       organiser didn't make.
6. **Never gate on time or order** (engine NFR-4).
   - Capture is offered whenever it is structurally possible.
   - Disable only on structural refusals (not drawn, withdrawn, entry already
     open, task-round closed).
7. **The server is the source of truth.**
   - Re-query after every command, and poll live views.
   - Keep no client copy of server state beyond the query cache and unsaved
     form drafts.

## Users (v1)

**`docs/jobs-to-be-done.md` is the grounding for every design decision.**
It gives each persona (Competitor, Scorer for others, Organiser, Contest
Director, Results viewer) their device, situation and jobs, with ids (`C1`,
`D2`). It also lists what the app does not know (where the contest is at, among
others). Read it before designing a screen. Name the job ids a story serves in its
"Why it matters", and judge a change by whether it serves that job on that
persona's device: competitors on phones, organisers and CDs mostly on laptops.

- **Organiser** sets up and runs the competition. In v1 this role also holds
  the Contest Director's authority: penalties, reflights, rulings, tie-breaks,
  completing task-rounds, finalising. Engine role: `Organiser`.
- **Scorer** records raw observations for the pilots they timed, whenever they
  can. A scorer is any registered person the competition's **capture policy**
  admits; competitors time each other. Scorers can capture and amend; they
  cannot record penalties or annul entries (those are organiser-only in the
  engine).
- **Results viewer** is anyone signed in (pilots, organisers) reading results
  and standings.

## Grounding in the engine (read-only)

- **Integrators guide:**
  `SoarScore2/src/Soarscore.Api/wwwroot/integrators-guide.html`
  - §1 "How the API thinks"
  - §8 "Building a UI", especially §8.3, the wire behaviour a UI must honour.
- **Endpoints:** `SoarScore2/src/Soarscore.Api/Commands/Commands.cs` and
  `Queries/Queries.cs`. Live at `/openapi/v1.json` and `/swagger` on any
  running instance.
- **Who may call what:**
  `SoarScore2/src/Soarscore.Application/Auth/CommandPolicyTable.cs`.
- **Domain:**
  - `SoarScore2/docs/soaring-domain-glossary.md` (authoritative; excerpt below)
  - `docs/users.md`
  - `docs/non-functional-requirements.md` (NFR-4)
  - `docs/ladr/ladr-0004-authentication.md`
- **The rules behind the numbers:** SoarScore2's `fai-rules` skill. Use it
  read-only, from a session in that repo.
- **Running the engine locally without writing into its tree:** `README.md`.

## Working the board

`kanban/` is the single source of truth for what is planned, in flight and
done. The conventions are the same as SoarScore2's. There are four lanes —
`backlog/`, `in-progress/`, `completed/` and `blocked/` — plus two standing
inventories at `kanban/` root:
- `tech-debt.md`: deferred debt;
- `deferred-decisions.md`: things decided *not* to do yet, with the reasoning.
  Read it before "fixing" something that looks missing.

1. **One story is one markdown file**, named for the work
   (`score-capture.md`). It starts as a short stub in `backlog/`, with What,
   Why it matters and Before starting, and grows its plan (`WI-n` work items)
   in place. Code and the board cite a work item by filename and number,
   never by lane (`draw-group-size.md WI-1`), so moving lanes breaks nothing.
   Filenames are unique across lanes and permanent; `npm test` fails on a
   citation to a story that doesn't exist (`scripts/check-kanban-citations.mjs`).
2. **Move the file between lane folders as the work progresses**, with
   `git mv` so history follows. That move *is* the status change; the lane,
   not prose, is the truth. Update the `**Status:**` header line in the same
   commit.
3. **Take a story into `in-progress/` before writing code**, and keep the lane
   thin: finish or park before pulling another.
4. **Park to `blocked/`** when something outside the story stops it, recording
   the blocker and what would unblock it in the file.
5. **On completion, move to `completed/`.**
   - Set the status header.
   - Reconcile `tech-debt.md` and `deferred-decisions.md`: tick what the story
     discharged, and add what it deferred.
   - Completed stories are the historical record. Never edit them to match
     later reality, and never delete one.
6. **Plans in `completed/` describe the tree as built.** Read them as
   history, not instructions; where two disagree, the newer one wins and says
   so. They cite `file:line` and test counts that drift, so re-verify before
   acting on one.
7. **State lives in the tree, not in a status document.** Don't write a
   point-in-time audit of "what the code does not do"; it's stale on the next
   commit. Open work is a `backlog/` story; a settled non-decision is a
   `deferred-decisions.md` entry.
8. **Engine dependencies are `ss_` stories in `blocked/`** (law 1).
   - Name the file `ss_<what>.md`.
   - Give it a **"Hand-over to SoarScore2"** section that stands on its own
     for an agent working in SoarScore2:
     - What
     - Verified facts, with SoarScore2 `path:line` and the commit observed
     - Why it matters to the UI
     - Proposed shape (SoarScore2 to settle)
     - Design questions
     - Acceptance
   - The owner takes it to the SoarScore2 side.
   - When the change lands, record what shipped in the story, then unblock
     the UI stories that waited on it.
   - `SOARSCORE2-HANDOVER.md` at the repo root is the first such hand-over
     (2026-10-02). It was tracked by `kanban/completed/ss_engine-prerequisites.md`
     and all of it landed the same day.

### House-keeping

- **Debt goes in `tech-debt.md`.** Debt identified or deliberately deferred
  while implementing a story becomes a checklist item there:
  `[ ] heading. Description`.
- **New scope becomes a new story.** A feature found during a story that is
  out of its scope becomes a new stub in `backlog/`, never a silent scope
  increase on the story in hand.
- **Cross-check every new requirement before it lands.** Check it against
  `docs/architecture.md`, the LADRs and the engine's `users.md` and NFRs. If
  you find an inconsistency, flag it and propose a fix, then ask before
  applying it.
- **Ask the owner before adding anything under `docs/`**, and never put
  transient information there.
- **The domain vocabulary is SoarScore2's.** Don't invent domain concepts. If
  the UI seems to need one, stop and raise it with the owner; it belongs in
  the engine's glossary, via a hand-over.

## Definition of done

A story is done, and moves to `completed/`, when:

- `npm run lint`, `npm run format:check`, `npm run build` and `npm test` are
  green;
- `npm run api:check` passes, if the engine contract changed;
- every screen it touched has had its persona's viewport check (CLAUDE.md
  "Code conventions"): 375 px on every screen, and about 1280 px on Organiser
  and Contest Director screens;
- `npm run e2e` passes, if it touched a screen an e2e journey drives, and the
  story's **End-to-end** line (decided at the start, per the `kanban` skill)
  is met;
- the `ui-reviewer` agent has been run over the diff, and each finding is
  fixed or recorded in `tech-debt.md`;
- the board is reconciled ("Working the board", step 5).

The tooling behind this:

- **Skills:** `ui-review` (`.claude/skills/ui-review/`) is the review
  procedure and checklist, and `kanban` (`.claude/skills/kanban/`) walks
  through the board's start, park, complete and `ss_` hand-over steps.
- **Reviewer:** `.claude/agents/ui-reviewer.md` runs `ui-review` read-only
  over the current diff.
- **Hooks and permissions** (`.claude/settings.json`, scripts in
  `.claude/hooks/`):
  - Bash that would write into SoarScore2 is blocked (law 1);
  - `git push` waits for lint, format check, build and test;
  - `src/api/schema.d.ts` can't be edited;
  - edits under `kanban/completed/` and `docs/` ask the owner first.

## Domain glossary (excerpt)

Condensed from `SoarScore2/docs/soaring-domain-glossary.md`, which is
authoritative. Where they differ, the engine's glossary wins.

**The rulebook**

- **Competition Class:** the rulebook for a type of contest. It covers the
  phases, the tasks flown in each, what is measured on every flight and to
  what precision, how competitors are grouped, which penalties apply, and how
  raw measurements become scores and placings. Everything that differs between
  contest types lives here and nowhere else (law 4).
- **Phase Definition:** the class's description of one phase. It covers the
  tasks, working time, aggregation, minimum rounds for validity and, after the
  first phase, who is promoted into it.
- **Parameter:** a value the class declares but leaves to be chosen per
  competition, at setup, the day before, per round, or by the CD in the
  moment. The competition records what was chosen and when.
- **Score Term:** one piece of the arithmetic that turns a flight's
  measurements into points: a rate up to a cap, a table lookup, a banded rate,
  a fixed value, or any of these conditionally. Engine-side only (law 3).

**The event**

- **Competition:** one actual event, meaning a specific class at a location
  over one or more days, with pre-registered competitors placed first to last
  by total score.
- **Person:** anyone registered in the system, with a name, contact details
  and club affiliation. Role-agnostic, and contact details live only here.
- **Competitor:** one person's participation in one competition: a competitor
  number, plus when they registered and, if it comes to that, withdrew. The
  field freezes when the draw is accepted. When not flying, competitors time
  and score for each other.
- **Phase:** a stage of a competition with its own field. Everyone flies the
  preliminary phase; some classes add a flyoff for the top placings.
- **Task:** a defined flying challenge: what the pilot must do, and what gets
  measured.
- **Round:** one complete cycle in which every competitor flies every task the
  class requires. Rounds decide validity (a minimum must be flown) and are
  usually the unit dropped.
- **Task-Round:** one task flown once by the entire field, divided into groups
  ("Round 2, Distance"). It's the everyday working unit, and task-rounds need
  not be flown in round order. States: `Drawn`, `Complete`, `Annulled`.
- **Group:** the competitors who fly a task at the same moment, in the same
  air. Results are normalised within the group.
- **Spot:** a competitor's designated field position within a group (lane,
  launch spot, landing spot, winch line).
- **Draw:** the allocation of competitors into groups for the whole
  competition, aiming for every pair to meet equally often. It is accepted, or
  rejected and redrawn. Accepting it is what lets flying (and capture) begin.
- **Scoring Team / Protection Group / Contribution Eligibility:**
  - A scoring team is a competition-scoped named team for team classification.
  - A protection group is a named set of competitors a generated draw keeps
    apart.
  - Contribution eligibility says whether a team member's result counts
    toward the team.

**What is captured**

- **Entry:** one competitor's turn within a group, meaning one working-time
  window for a task-round. A reflight is a second entry.
- **Flight:** a single launch through to a landing. Hand-launch classes record
  many per entry.
- **Measurement:** a raw fact captured from a flight. It may be a time,
  height or distance, a flag observation (landed in the area, model touched),
  or a declaration made before launch. Measurements are never altered; a
  correction (amendment) is recorded alongside the original.
- **Reading Scale:** the graduated instrument a landing was read on, such as
  one side of the club's landing tape. It maps a mark to a distance band and
  awards nothing itself.
- **Assumed Value:** what a metric resolves to when a flight records no
  measurement for it, as declared by the class. Officials record exceptions,
  not compliance.
- **Pending Flight Result:** a flight missing a value the class requires that
  has no assumed value. It contributes nothing yet and fills in when the value
  is captured. It is not an error.
- **Penalty:** a recorded infraction against a flight, entry, task-round or
  the competition. What it costs is defined by the class.

**What is computed**

- **Score:** computed, never captured. Flights are interpreted, normalised
  within groups (the best typically earns 1000), penalised, worst-dropped and
  totalled into placings. Scores can be re-derived at any time from the raw
  record. *No result is not zero.*
- **Finalisation:** the moment results become a declared fact. The raw record
  stays the source of truth; reopening and re-finalising keeps both result
  sets.

**Access**

- **Identity link:** the binding of one identity-provider account (provider +
  subject) to exactly one Person.
- **Role:** a system-level authority, either `Competitor` or `Organiser`.
  Organisers grant and revoke roles.
- **Capture policy:** per-competition configuration naming who may enter
  scores. Options are organisers only (the default when unset), any
  registered person, competitors only, own entry only, or an allow-list.
  Organisers always pass.

## Code conventions

- **The engine is reached only through `useEngine()`**, which gives
  `query(path, params)` and `command(path, body?)` (`src/api/client.ts`).
  - Wire types come from `src/api/schema.d.ts`, generated from the engine's
    OpenAPI document. Never hand-write one, and never edit the file.
  - When the engine changes, run `npm run api:generate` and fix what `tsc`
    flags. CI fails on drift.
- **Branch on `ApiError.code`**, the engine's stable code, never on `detail`.
- **Server state lives in TanStack Query.** `useSession()` gives the signed-in
  person and their roles. Under the routes, `usePerson()` gives the person
  directly.
- **Screens use Mantine; URLs live in `src/router.tsx`** (TanStack Router,
  typed).
  - Link with the router-aware Mantine links in `src/shell/links.tsx`.
  - Viewport by persona (`docs/jobs-to-be-done.md`): design Competitor,
    Scorer and Results screens at 375 px; design Organiser and Contest
    Director screens at about 1280 px. Every screen still works at 375 px:
    no sideways page scroll, every action reachable.
- **What a person may see is decided in `src/shell/access.ts`.** It mirrors
  the engine's policies, and is used only to show or hide. The engine
  authorises every call, so its refusal (`auth.*`) must still be handled.
- **Development-only code** loads behind `import.meta.env.DEV`.
  `npm run build` fails if the development token source reaches `dist/`.

## Commands

```sh
npm install
cp .env.example .env   # local settings, git-ignored (README "Running locally")
npm run dev            # http://localhost:5174 (pinned, strictPort)
npm run lint
npm run format         # Prettier; CI and the pre-push gate run format:check
npm run build          # tsc -b, vite build, then the bundle check
npm test               # vitest run
npm run api:generate   # regenerate src/api/schema.d.ts from the deployed engine (ENGINE_URL to override)
npm run api:check      # CI's drift check: regenerate and fail on a diff
npm run e2e:engine     # build the e2e engine into ~/.cache/soarscore-e2e (README "End-to-end tests")
npm run e2e            # Playwright against that engine on :5100 and a dev server on :5175
```

### Browser checks against the local engine

Run the engine yourself, in the background, with its log at a fixed path (the
README's command; build output and database stay in `~/.cache`, law 1):

```sh
ENGINE="$HOME/.cache/soarscore-engine"; cd "$ENGINE/bin/Soarscore.Api/debug" && ASPNETCORE_ENVIRONMENT=Development Soarscore__Auth__Mode=mock Soarscore__Cors__Origins__1=http://localhost:5174 ConnectionStrings__Soarscore="Data Source=$ENGINE/soarscore.db" dotnet Soarscore.Api.dll --urls http://localhost:5000 > "$ENGINE/engine.log" 2>&1
```

- **Rebuild first** if SoarScore2 has moved on (the README's `dotnet build
  … --artifacts-path`).
- **Persona tokens** (Pete = Organiser, Tama = Competitor, FieldRig = no
  role) are in that log. Read one only with
  `grep 'Mock persona "Tama"' /home/pete/.cache/soarscore-engine/engine.log`
  (the owner's local allow rule matches exactly `grep * <that absolute
  path>`; `~` won't match it), and paste it
  into the dev sign-in. Never repeat a token in chat or commit one.
- **The UI** is the `dev` configuration in `.claude/launch.json`
  (preview_start). Check at the persona's design width (CLAUDE.md "Code
  conventions"), and reset the viewport afterwards.
