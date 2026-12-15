# LADR-0001 — UI architecture: a static React + TypeScript SPA over the SoarScore2 API

**Status:** Accepted · **Date:** 2026-10-02

Decided with the owner on 2026-10-02, after an investigation of the SoarScore2
docs and API surface that included running the engine locally. This record
states the architecture. `docs/architecture.md` describes it in working
detail, and the board (`kanban/`) holds the plans.

## Context

SoarScore2 is a headless scoring engine. It ships no UI and is consumed
strictly through an intent-based REST API: commands are `POST /<verb>` with a
JSON body, queries are `GET /<query>` with a query string, and there is never
a PUT, PATCH or DELETE. Its own architecture says consumers integrate at that
HTTP contract, "to decouple consumers from the domain structures". Its
integrators guide (§8) describes building a UI on top of it.

Facts about the engine that shaped this decision (observed 2026-10-02 at
SoarScore2 `843ef25`):

- **Identity and authorisation.**
  - Auth0 issues the bearer JWTs.
  - The engine resolves `PersonId` and roles server-side on every request via
    `GET /who-am-i`; roles never live in tokens.
  - Who may enter scores is per-competition **capture policy**: organisers
    only (the default), competitors of the competition, own entry only, or an
    allow-list. (Amended 2026-12-10: "any registered person" was removed by
    the engine's baseline security review — see
    `remove-any-registered-person-capture-mode.md`.)
- **Capture order is never imposed (NFR-4).** Scores may arrive in any order,
  at any time. Results always derive from what is present.
- **There is no push channel.** The guide says "poll, don't push", and the
  payloads are small. At 20 pilots × 8 rounds, the leaderboard is 2.8 KB and
  a task-round's recording state is 7.5 KB. Both are served in milliseconds.
- **Capture replays are safe.** A retried capture collides with a stable
  failure code (`openEntry.alreadyOpen`, `openFlight.duplicateSequence`,
  `captureMeasurement.alreadyCaptured`), so it can be adopted as already done.
- **The engine has no notion of what is flying now.** There is no run-control
  and no "current group", and `TaskRoundState.InProgress` is never set.
  Displays, announcements and timing are left to the wider system by design.
- **The OpenAPI document has gaps.** It types requests but no responses, and
  every number is typed `number | string`. Both were fixed in a scratch copy
  with three lines; see the hand-over.
- **Some needs aren't served yet.** Non-organisers can't resolve pilot names,
  and production auth doesn't yet work against a real Auth0 tenant. These are
  tracked in `ss_engine-prerequisites.md`.

### The owner's decisions (2026-10-02)

1. **The UI sits beside the proceedings, not in charge of them.** It is where
   competitions are created and managed and where scores are entered as the
   day goes on. Scores may lag a round or two, or until lunchtime. They are
   expected in as soon as practical, and certainly before the day ends, so
   interim results and standings can be announced.
2. **Mobile connectivity at the field is usually present and acceptable.**
3. **People use their own devices.**
4. **v1 serves three groups:** organisers, scorers, and anyone reading results
   and current standings (as known at that moment).
5. **The UI is not written in C#.**

## Decision

### A static SPA in React 19 + strict TypeScript, built with Vite

- SoarscoreUI is a pure client of the SoarScore2 API. It has no backend of its
  own and no BFF.
- The browser calls the engine directly, cross-origin. The engine already
  supports this through configurable CORS.
- The build is static files served by nginx on Fly.io.

### Auth0 in the browser, on each person's own device

- Sign-in uses Authorization Code + PKCE through `@auth0/auth0-react`, with
  the engine's API identifier as audience and refresh-token rotation.
- After sign-in, the app calls `POST /link-sign-in`, then `GET /who-am-i`,
  which supplies the `PersonId` and roles that decide what is shown.
- Roles are never read from the token.
- Keeping tokens in the browser is accepted at club scale. A BFF would exist
  only to hold tokens.

### One app with three areas

| Area | Who | Purpose |
|---|---|---|
| **Organise** | `Organiser` role, which in v1 also holds the Contest Director's authority | Setup, draw, the day's management (outstanding scores, task-round lifecycle, corrections, penalties, reflights, rulings, tie-breaks), finalisation |
| **Score** | Anyone the competition's capture policy admits | Record observations for the pilots they timed, round by round, in any order, whenever they can |
| **Results** | Anyone signed in | Current standings and per-round results, as known now, marked provisional by completeness |

### A task-based UI over intent commands

- **One action, one command.** Each user action issues one intent command,
  named as the API names it. No batch of commands hides behind one button.
  - The single deliberate composite is recording a flight:
    `open-entry` → `open-flight` → `capture-measurement`, adopting
    replay-conflict codes as already done.
  - **Amended 2026-10-23 (owner): settings forms.** A settings page's one
    Save may send each setting the organiser changed as its own command,
    named as the API names it, one after another. It shows any refusal
    against its own setting.
    - An unchanged setting sends nothing, and Save never adds an action the
      organiser didn't make.
    - This records the setup page's design since `e15ae67` (2026-10-07):
      binding parameters, declaring tapes, and the capture and back-to-back
      policies. Each setting is still one intent the organiser chose.
- **The server is the source of truth.**
  - After a command, the affected queries are re-read.
  - Live views poll.
  - The client keeps no copy of server state beyond its query cache and
    unsaved form drafts.
- **No score arithmetic in the client.** Scores, totals, placings and
  normalisation come only from engine reads.
- **No class-specific code.**
  - Forms, metrics, penalties and parameters derive from
    `GET /class-definition`.
  - The client never branches on a class (F3K, F5J, ALES and so on).
- **Nothing is gated on time or order (NFR-4).** Capture is offered whenever
  it is structurally possible, and controls are disabled only on structural
  refusals.

### Online-first; no run-control

- **No offline queue in v1.** A failed save is retried, and unsaved form input
  survives a reload.
- **The UI never models "what is flying now".** Scorers choose the round and
  pilot they are recording.

### Types are generated from the engine's OpenAPI document

- `openapi-typescript` generates the types and `openapi-fetch` makes the
  calls. A thin wrapper owns the bearer token, unwraps the `{value, warnings}`
  envelope, and maps RFC 9457 ProblemDetails to errors keyed by their stable
  `title` code.
- CI regenerates the types against the engine's document and fails on drift.

### The rest of the stack

| Concern | Choice |
|---|---|
| Routing | TanStack Router. Competition, round and pilot live in typed URLs. |
| Server state | TanStack Query: GETs are queries (live views poll); commands are mutations that invalidate what they affect. |
| Components | Mantine |
| Installability | A PWA manifest (home-screen install); no offline service-worker queue. |
| Tests | Vitest and Testing Library, with a fake engine behind an injected `fetch` (amended 2026-10-23: MSW was planned but never used), plus Playwright end-to-end tests against the real engine in `mock` auth mode. |
| CI/CD | GitHub Actions (lint, build, test), then deploy to Fly.io. |

### SoarScore2 is never edited from here

- Any engine change the UI needs becomes an `ss_` story in `kanban/blocked/`
  with a standalone "Hand-over to SoarScore2" section.
- The owner takes it to the SoarScore2 side.

## Alternatives considered

- **Blazor WebAssembly.** Rejected.
  - It could compile against `Soarscore.Application`/`Domain` (which have no
    outside dependencies) for exact types. That would cross the HTTP contract
    the engine prescribes, and generated types close most of the gap anyway.
  - It is weaker on phones: a multi-megabyte first load, and less mature
    offline tooling.
  - The owner decided against C# for the UI.
- **Server-rendered UI (Blazor Server, Razor + htmx).** Rejected.
  - Every interaction is a server round trip.
  - Blazor Server's persistent circuit is fragile on mobile links.
  - It adds a server to run.
- **SPA plus an ASP.NET Core BFF**, holding tokens server-side and keeping the
  shared "now flying" state. Not needed.
  - Its only justifications were run-control state and server-held tokens.
  - Owner decision 1 removes run-control.
  - Browser-held PKCE tokens are proportionate at club scale.
  - Revisit if the UI ever grows into the wider system (timers, field
    displays, announcements).
- **Meta-frameworks (Next.js, SvelteKit).** Rejected: they add a Node server
  for server-side rendering the app doesn't need.
- **Native apps (MAUI, React Native).** Rejected: club volunteers would have
  to install from app stores. A PWA manifest is enough.
- **Admin generators (React-Admin, Refine).** Rejected: they assume
  create/read/update/delete on nouns, and the API is intent verbs.
- **Vue or Svelte instead of React.** Viable. React was chosen for the depth of
  its ecosystem for data-heavy UIs, and because the owner already uses the
  React/Vite/Vitest toolchain.
- **Offline-first with an outbox.** Deferred (owner decision 2). It stays
  feasible later, because capture replays collide with stable codes.

## Consequences

- **v1 depends on engine changes** (`ss_engine-prerequisites.md`,
  and `SOARSCORE2-HANDOVER.md` for the detail):
  - names readable by non-organisers;
  - production auth that works with a real Auth0 tenant;
  - CORS origins;
  - typed OpenAPI responses and strict numbers;
  - `/link-sign-in` accepting an empty body.
- **Tokens live in browser memory.** Accepted at club scale.
- **Polling is the live mechanism.** Measured payloads make it cheap. The
  large `GET /competition` (about 50 KB at maximum scale) is read per screen,
  never polled.
- **A lost connection means retry, not queue.** Unsaved form input is kept on
  the device.
- **Adding shared live state later means adding a backend.** If run-control,
  field displays or a CD broadcast are ever wanted, revisit this LADR; at that
  point auth moves to a BFF too.

## Compliance

- **No score arithmetic in the client** (law 3 in `CLAUDE.md`). Code that
  renders scores renders engine values as they arrive. Enforce it with a lint
  rule over that code when it exists (see the results story).
- **No class-specific logic** (law 4). Never branch on a class code or name;
  derive from the class definition.
- **Generated client.** CI fails when the generated types drift from the
  engine's OpenAPI document.
- **SoarScore2 untouched** (law 1). Engine needs go through `ss_` stories in
  `kanban/blocked/`.
