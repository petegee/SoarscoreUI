# SoarscoreUI — Architecture

The working reference for how SoarscoreUI is built. The decision and its
alternatives are in [`ladr/ladr-0001-ui-architecture.md`](ladr/ladr-0001-ui-architecture.md);
this document says how the decision plays out.

## 1. What it is

SoarscoreUI is the web UI for the **SoarScore2** scoring engine
(`~/Source/SoarScore2`, `github.com/petegee/Soarscore2`). Organisers create
and manage radio-control glider competitions. Scorers enter what they observed
on their own phones as the day goes on. Everyone signed in sees results and
current standings.

The UI sits **beside** the proceedings, not in charge of them:

- Scores may lag a round or two, or until lunchtime.
- They are expected in as soon as practical, and certainly before the day
  ends, so interim results and standings can be announced.
- Nothing in the UI models what is flying now.

Who uses it, on what device, and for which jobs is in
[`jobs-to-be-done.md`](jobs-to-be-done.md).

## 2. System context

```mermaid
flowchart LR
    subgraph Devices["People's own devices"]
        ORG["💻 Organiser<br/>laptop or phone"]
        SCO["📱 Scorers<br/>phones"]
        VIEW["📱 Results viewers<br/>phones / screens"]
    end

    SPA["SoarscoreUI<br/>static SPA (React + TS)<br/>nginx on Fly.io"]
    AUTH0["Auth0<br/>Authorization Code + PKCE"]
    API["SoarScore2 API<br/>POST /&lt;verb&gt; · GET /&lt;query&gt;<br/>JWT bearer · CORS"]
    STORE[("Event store<br/>SQLite / PostgreSQL")]

    ORG & SCO & VIEW -- "loads app" --> SPA
    ORG & SCO & VIEW -- "sign in" --> AUTH0
    ORG & SCO & VIEW -- "HTTPS + bearer token<br/>(cross-origin)" --> API
    API --> STORE
```

- **No SoarscoreUI backend.** The browser talks straight to the engine, and
  the engine holds all state.
- **Hosting.** The SPA is static files on Fly.io (`soarscore-ui`, region
  `syd`, the same region as the engine).

## 3. Laws

These are the rules everything else follows (also in `CLAUDE.md`):

1. **SoarScore2 is never edited from here.**
2. **Pure client.** There is no backend of our own.
3. **No score arithmetic in the client.**
4. **No class-specific logic.**
5. **Task-based UI:** one action, one intent command. A settings page's Save
   sends one command per changed setting (LADR-0001, amended 2026-10-23).
6. **Never gate on time or order** (engine NFR-4).
7. **The server is the source of truth.** Re-query after commands, and poll
   live views.

## 4. Areas, screens and the API

One app, three areas. Who sees what comes from `GET /who-am-i` (roles) and
each competition's capture policy, which is on `GET /competitions`.

**URLs** (`src/router.tsx`, TanStack Router, typed):

| URL | What |
|---|---|
| `/` | A competitor in exactly one competition today goes to their own entries there (an organiser who competes, on a narrow screen only). Otherwise the competitions list, newest first: the person's own by default, every one on request. Each offers the areas the person may use. |
| `/competitions/$competitionId` | Opens `…/results`, the area everyone may use |
| `/competitions/$competitionId/score`, `/results`, `/organise` | A competition's areas |
| `/competitions/$competitionId/results/$phase/$round/$taskRound` | One task-round's results, group by group |
| `/organise` | The organiser's work that isn't tied to one competition: a new competition, and the people search |
| `/organise/new-competition` | Creating a competition, then opening its setup |

Each area's screens (`src/organise/`, `src/score/`, `src/results/`) load
lazily on first use, so the start-up bundle carries only the shell and the
competition list.

Screens are designed for their persona's device (`docs/jobs-to-be-done.md`):
Competitor, Scorer and Results screens at 375 px; Organiser and Contest
Director screens at about 1280 px. Every screen still works at 375 px: no
sideways page scroll, every action reachable. The layout
(`src/shell/Shell.tsx`) is a Mantine `AppShell`; on a phone the navigation
folds behind a menu button.

| Area | Who | Screens | Reads | Commands |
|---|---|---|---|---|
| **Organise** | `Organiser` role, which in v1 also holds the Contest Director's authority | Setup: competition, people, competitors, parameters, instruments, capture policy, teams and protection groups | `/class-definitions`, `/class-definition`, `/competitions`, `/competition`, `/people` | `/create-competition`, `/register-person`, `/register-competitor`, `/withdraw-competitor`, `/bind-parameter`, `/declare-instruments`, `/configure-capture-policy`, teams and protection commands |
| | | Draw: generate or import, review, accept or reject | `/competition`, `/draw-matrix`, `/draw-diagnostics`, the draw command's `warnings` | `/draw-phase`, `/prescribe-draw`, `/accept-draw`, `/reject-draw` |
| | | The day: outstanding scores, task-round lifecycle, corrections, penalties, reflights, rulings, tie-breaks | `/task-round-recording`, `/task-round-result`, `/competition-pending-tie-breaks`, `/entries`, `/competition-event-log` | `/complete-task-round`, `/reopen-task-round`, `/annul-task-round`, `/annul-entry`, `/record-entry-penalty`, `/record-competition-penalty`, `/append-reflight-group`, `/assign-group-spots`, `/record-reflight-ruling`, `/record-tie-break-outcome` |
| | | Close | `/competition-result`, `/competition-team-result` | `/finalise-competition` |
| | | People admin | `/people`, `/person` | `/grant-role`, `/revoke-role`, `/bind-identity` |
| **Score** | Anyone the capture policy admits | Pick round → pick pilot (unrecorded ones flagged) → class-driven form → save → the engine's score for that entry as confirmation → next | `/competition`, `/competition-roster`, `/class-definition`, `/entries`, `/task-round-recording`, `/task-round-result` | `/open-entry`, `/open-flight`, `/capture-measurement`, `/amend-measurement` |
| **Results** | Anyone signed in | Current standings, per-round results, team standings, completeness markers, declared results beside derived ones after finalisation | `/competition-result`, `/competition-roster`, `/competition` (finalisations), `/task-round-result`, `/task-round-recording`, `/competition-team-result`, `/competition-pending-tie-breaks` | none |

Engine policy facts behind this table (`SoarScore2/src/Soarscore.Application/Auth/CommandPolicyTable.cs`):

- **Capture policy governs four commands:** `open-entry`, `open-flight`,
  `capture-measurement` and `amend-measurement`. So scorers can correct their
  own entries.
- **Every other command is Organiser-only.** That includes `annul-entry` and
  `record-entry-penalty`, because they are rulings, not capture. Penalties
  therefore live in Organise, not Score.
- **Queries need any signed-in caller**, except `/people` (Organiser only) and
  `/person` (self or Organiser).
- **Names come from `/competition-roster`.** It gives every signed-in caller
  each competitor's number, display name and withdrawn flag, ordered by
  number, with no contact details. It is how scorers and viewers turn
  `competitorRef`s into names.
- **No configured capture policy means organisers only.** Scorers on their own
  phones need `CompetitorsOnly`, `OwnEntryOnly` or an `AllowList` set on the
  competition. (`AnyRegisteredPerson` has been removed by the engine.)

### Scorer flow

The core v1 interaction:

1. **Choose the competition**, defaulting to today's.
2. **Choose the task-round.** Each shows how many entries are still
   unrecorded, from `/task-round-recording`.
3. **Choose the pilot**, by name. The list flags who is unrecorded and who has
   metric gaps.
4. **Fill in the form.** It is built from the task's metrics in the class
   definition, with one row per flight for multi-flight tasks.
5. **Save.** For a new entry this sends `open-entry` → `open-flight` (with an
   explicit sequence) → one `capture-measurement` per metric. A changed value
   on an existing measurement sends `amend-measurement` with a reason.
6. **Confirm.** The engine's result for that entry (raw score and per-term
   breakdown from `/task-round-result`) is shown, then the scorer moves to the
   next pilot.

## 5. Wire protocol (the engine's conventions)

The authority is the engine's integrators guide
(`SoarScore2/src/Soarscore.Api/wwwroot/integrators-guide.html`, also served at
`/integrators-guide.html`) and `/openapi/v1.json`. The essentials:

- **Commands** are `POST /<verb>` with a JSON body. **Queries** are
  `GET /<query>` with query-string parameters only. Paths are kebab-case.
- **IDs** are `{"value":"<guid>"}` in bodies and responses, and bare GUIDs in
  query strings.
- **JSON** uses camelCase, with enums as strings and nulls omitted. Measured
  values carry their kind: `{"kind":"Number","number":412.3}` or
  `{"kind":"Flag","flag":false}`.
- **Ordinals:** `phaseOrdinal` is 0-based; `roundOrdinal` and
  `taskRoundOrdinal` are 1-based.
- **Success** is the bare value, or `{"value": …, "warnings": [{code, message}]}`.
  Always unwrap generically and surface warnings.
  - Only commands with advisories (today, the draw commands) return the
    envelope. Queries never do.
  - OpenAPI documents only the bare shape.
- **Failure** is an RFC 9457 ProblemDetails. `title` is a **stable code**;
  branch on it, never on `detail`.
  - Validation defects are in a top-level `defects` array of
    `{code, path, message}`.
  - Status mapping: `*.notFound` → 404; `auth.notAuthenticated` → 401;
    `auth.forbidden` and `auth.capturePolicy.denied` → 403; event-store
    conflicts → 409; anything else → 400.
- **Concurrency.** `409 eventStore.concurrencyConflict` means refresh and
  retry. Commands carry intent rather than state, so retrying is safe.
- **Capture is first-value-only.** A second capture of the same metric fails
  `captureMeasurement.alreadyCaptured`. Corrections are `/amend-measurement`
  with `reason` and `by`; the original is preserved.
- **Replay conflicts are adopted as already done:** `openEntry.alreadyOpen`,
  `openFlight.duplicateSequence`, and `captureMeasurement.alreadyCaptured`
  when `GET /entry` shows the stored value is the one sent, or this phone's
  save journal shows it sent that capture before. The second case is there
  because the engine rounds what it stores (480.4 s was kept as 480), and the
  UI doesn't compute that rounding. Otherwise the stored value is shown,
  with the way to correct it.
- **Audit fields.** Ask the person for `reason` wherever the API requires one.
  Fill `by` from `/who-am-i`, since the engine doesn't yet attribute actors.
- **Score reads can refuse by design**, for example
  `score.reflightRequiresRuling`. Show these as "waiting on a ruling", with a
  link to the fix for organisers.
- **`GET /people` requires a criterion.** It never runs without `?name=` or
  `?email=`.

## 6. Identity and authorisation

**At runtime:**

```text
Auth0 login (PKCE, audience = engine API identifier, scopes openid profile email offline_access)
  → POST /link-sign-in  no body (get-or-create the Person for this identity)
  → GET  /who-am-i      → { isAuthenticated, personId, roles[], name }
```

- **Roles** come from `/who-am-i` on every app start, never from the token.
  Changes take effect on the next request. The UI refetches `/who-am-i` when
  the window regains focus.
- **Sign-in refusals** (`auth.signIn.*`, an expired session, no connection)
  are explained in plain words, with the remedy that helps: try again, or
  sign in afresh (`src/session/explain.ts`).
- **Navigation** (`src/shell/access.ts`):
  - Organise is shown to `Organiser`.
  - Score is shown for competitions whose capture policy admits the person
    (organisers always pass).
  - Results is shown to everyone signed in.

  The capture rule mirrors the engine's own (D10, `CapturePolicyPolicy.cs`)
  step for step. It only decides what to show: the engine still authorises
  every call. An area reached by its URL that the person may not use
  explains why instead of opening.
- **Tokens** live in memory with refresh-token rotation (`@auth0/auth0-react`).
  No token is ever persisted by our code.
  - A reload therefore ends the app's session, though Auth0's own session
    lives on.
  - A tab that was signed in goes back through Auth0 once, automatically,
    usually without a password (`src/auth/resume.ts`). A two-minute cooldown
    stops it looping.

**In development**, the engine runs in `mock` auth mode and prints persona
tokens (Organiser, Competitor, a no-role user) at startup.
- A development-only token source (`src/auth/DevSession.tsx`) takes one
  pasted in.
- It is loaded only when `import.meta.env.DEV`, and `npm run build` fails if
  it reaches `dist/` (`scripts/check-bundle.mjs`).

## 7. Data fetching and state

- **TanStack Query owns all server state.**
  - Each GET is a query keyed by endpoint and parameters.
  - Each command is a mutation that invalidates the keys it affects.
- **Polling:**

  | View | Interval |
  |---|---|
  | Standings and results on phones and laptops | 20 s |
  | Standings and results on a big screen (a viewport at least 75em, 1200 px, wide) | 5 s |
  | Organiser's outstanding-scores board | about 30 s |
  | `GET /competition` | Never polled: it is the whole folded competition (about 50 KB at maximum scale) and is read per screen |

  A hidden tab doesn't poll (TanStack Query's default), and catches up when
  it is shown again.

- **Measured payloads** (20 pilots × 8 rounds of F5J, engine on SQLite,
  timings measured locally):

  | Read | Bytes | Server time |
  |---|---|---|
  | `/competition-result` | 2.8 KB | 18 ms |
  | `/task-round-result` (one round) | 9.9 KB | 11 ms |
  | `/task-round-recording` (one round) | 7.5 KB | 5 ms |
  | `/class-definition` | 8.7 KB | 2 ms |
  | `/competition` | 51 KB | 3 ms |
  | `/entries` (whole competition) | 51 KB | 2 ms |

- **Client state:**
  - The URL holds where you are (typed TanStack Router parameters:
    competition, task-round, pilot).
  - Unsaved form input is drafted to local storage so a failed save or a
    reload loses nothing.
  - There is no other client store.

## 8. Class-driven rendering

Everything that varies by competition class comes from
`GET /class-definition?contentHash=…`. The UI never branches on a class.

| Class-definition field | Rendered as |
|---|---|
| `phases[].tasks[].metrics[]` (`name`, `kind`) | The capture form: `Number` is a numeric input, `Flag` is a checkbox. A metric may declare an assumed value (`whenNotRecorded`), so an absent observation is legitimate, not an error. |
| Multi-flight tasks (hand-launch classes) | Flight rows, each opened with an explicit `sequence` so out-of-order typing keeps its label |
| `parameters[]` | What the organiser binds (`/bind-parameter`) |
| `penalties[]` (with `permittedScopes`) | The penalty pickers |
| Reflight rules and tie-break ladder | Rendered as the engine reports them |

**Class picker.** `GET /class-definitions?activeOnly=true` returns several
versions of the same class. Group by name and designation, and offer the
latest `publishedAt`.

**Showing scores** (owner decision, 2026-10-04). The engine declares no
display precision and sends up to 28 significant digits. Every score, total
and score term is shown through `src/shell/formatScore.ts`: at most 2
decimals, never padded, no thousands separator (`1979.1873…` reads
`1979.19`; `1000` stays `1000`; an engine-rounded `987.3` stays `987.3`).
- It is display only. Placings, and every comparison, stay the engine's
  (law 3).
- It is the same rule for every class (law 4).
- Measured values are shown as recorded.

Lint rules in `eslint.config.js` back several laws (test code is exempt):

- **Law 3:** code under `src/results/`, and `src/score/EntryResult.tsx`, may
  not use arithmetic operators, `Math`, `reduce` or `toFixed`.
- **Law 4:** `laws/no-class-specific-logic` flags comparisons with class
  codes, and with metric, parameter, task, flight or penalty names.
- **Laws 2 and 7:** `fetch` and `openapi-fetch` are used only in `src/api/`.
  Browser storage is used only for drafts (`src/drafts/store.ts`) and for
  sign-in bookkeeping (`src/auth/`).

## 9. API client

- **Generation.**
  - `npm run api:generate` runs `openapi-typescript` against the **deployed**
    engine's `/openapi/v1.json`. Set `ENGINE_URL` for another engine.
  - It writes `src/api/schema.d.ts`, which is committed, so a diff of it is a
    diff of the engine's contract.
- **Wrapper.** `src/api/client.ts` is the only way screens call the engine,
  through `openapi-fetch`. `createEngineClient({ baseUrl, getToken })` gives:
  - `query(path, params)`, which resolves to the typed `200` body;
  - `command(path, body?)`, which resolves to `{ value, warnings }` from
    either success shape.
  - Its signatures come from the document, so a wrong path, parameter or body
    fails `tsc`.
  - `Schema<'Name'>` names a generated schema.
- **Failures** reject with an `ApiError { status, code, detail, defects }`
  (`src/api/errors.ts`). `code` is one of:
  - the engine's stable code;
  - `http.<status>` for an error body that isn't a ProblemDetails;
  - `network.unreachable` (status `0`) when nothing came back.

  A failure to get a token propagates unchanged.
- **Drift guard.** `npm run api:check` regenerates and fails on a diff. CI
  runs it on every push and PR, so drift blocks a deploy, and daily, so
  engine drift shows up while the UI is idle.

## 10. Testing

- **Unit and component tests:** Vitest and Testing Library, in
  `src/**/*.test.{ts,tsx}`. No MSW: tests inject a `fetch` into the real
  client (`src/test/app.tsx`), backed by a stateful fake engine
  (`src/test/fakeEngine.ts`).
- **Tooling tests:** the Claude Code hooks (`.claude/hooks/`) and the build
  scripts (`scripts/`) are tested in the same `npm test` run.
- **End to end:** Playwright against the **real** engine (SQLite, `mock`
  auth), started from outside the SoarScore2 tree (see `README.md`). Planned:
  `e2e-against-the-real-engine.md`.

## 11. Build, deploy, configuration

| Concern | How |
|---|---|
| Build | `npm run build` runs `tsc -b`, then `vite build`, giving static `dist/` |
| Image | Multi-stage `Dockerfile`: Node build, then `nginx:alpine` serving `dist/` on port 8080. Hashed assets are cached for good; `index.html` is never cached. |
| CI/CD | `.github/workflows/build-and-test.yml`, on every push and PR to `main` and daily: lint, format check, build, test with coverage (totals in the job summary, no threshold), and `api:check` against the deployed engine, which blocks a deploy on drift. On push: `flyctl deploy --remote-only --build-arg BUILD_SHA=<commit>`, then a smoke check (`scripts/smoke-check.mjs`) that the live site serves that commit with its security headers. Dependabot proposes npm, Actions and Docker updates. |
| Configuration | Vite `VITE_*` variables, baked in at build time: `VITE_API_BASE`, `VITE_AUTH0_DOMAIN`, `VITE_AUTH0_CLIENT_ID`, `VITE_AUTH0_AUDIENCE`, and in development `VITE_AUTH_MODE` (`auth0`, or `mock` in development builds only). Production takes them from `fly.toml` `[build.args]`, passed through as Dockerfile `ARG`s. Development takes them from a git-ignored `.env`, copied from `.env.example`. `src/config.ts` validates them at startup and shows a configuration error rather than failing later. They are public values; no secret ever goes into the SPA. |
| Local development | Vite dev server pinned to `http://localhost:5174` (`strictPort`). The engine runs locally in `mock` auth mode (see `README.md`). |

## 12. Engine dependencies

- **The engine changes v1 needed landed on 2026-10-02.** They covered names
  for non-organisers, production auth, CORS, typed OpenAPI and a bodiless
  `/link-sign-in`. The record is
  [`../kanban/completed/ss_engine-prerequisites.md`](../kanban/completed/ss_engine-prerequisites.md),
  and the request as raised is
  [`../SOARSCORE2-HANDOVER.md`](../SOARSCORE2-HANDOVER.md).
- **New engine needs** become `ss_` stories in `kanban/blocked/` (CLAUDE.md
  law 1).
- **Settled non-decisions** (no offline queue, no BFF, no run-control, no
  anonymous standings) are in
  [`../kanban/deferred-decisions.md`](../kanban/deferred-decisions.md).
