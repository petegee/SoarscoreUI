# Hand-over to SoarScore2 — engine prerequisites for SoarscoreUI v1

**From:** SoarscoreUI (`~/Source/SoarscoreUI`, `github.com/petegee/SoarscoreUI`)
· **Date:** 2026-10-02 · **Engine observed at:** `master` @ `843ef25`
· **Tracked on the UI board as:** `SoarscoreUI/kanban/completed/ss_engine-prerequisites.md`

> **Status: delivered.** Items 1–5 landed in SoarScore2 on 2026-10-02
> (`bdeaba0`…`be4899e`) and are deployed. Items 6 and 7 stay "later". The
> verified record is in `SoarscoreUI/kanban/completed/ss_engine-prerequisites.md`.
> Read the rest of this document as the request as raised.

## For the SoarScore2 agent picking this up

SoarscoreUI is the web UI for SoarScore2. It is a static React + TypeScript
single-page app that calls the SoarScore2 API directly from the browser,
signing users in with Auth0 (Authorization Code + PKCE) on their own devices.
There is no UI backend and no BFF. The decision record is
`SoarscoreUI/docs/ladr/ladr-0001-ui-architecture.md`.

**SoarscoreUI never edits SoarScore2.** This document is how it asks for
engine changes; the owner orchestrates the work from the SoarScore2 side.

What to do with it:

- Turn the items below into SoarScore2 stories. Use one per item, or group
  them as you judge best.
- Work them under SoarScore2's own house rules:
  - cross-reference existing requirements (house rule 2);
  - surface any new domain concept to the owner before it reaches the glossary;
  - amend an LADR where a recorded decision changes (item 2 touches LADR-0004 D2);
  - get owner approval for anything added under `docs/`.
- **Verified facts** were observed on 2026-10-02:
  - by reading the code at `843ef25`;
  - by running the API locally (SQLite, `Soarscore:Auth:Mode=mock`, a scratch
    copy of the dev database);
  - in a scratch copy of the source.

  Nothing in the SoarScore2 repo was modified. Re-verify before acting; the
  engine moves quickly.
- **Proposed shape** notes describe what the UI needs. They are not designs;
  SoarScore2 settles the how.

Paths are relative to the SoarScore2 repo root unless prefixed `SoarscoreUI/`.

## Summary

| # | Item | Priority for the UI |
|---|---|---|
| 1 | Pilot names readable by non-organisers | **Blocker** for v1 |
| 2 | Production auth that works with a real Auth0 tenant | **Blocker** for go-live |
| 3 | CORS origins for SoarscoreUI | **Blocker** for deployed use |
| 4 | Typed responses and strict numbers in the OpenAPI document | **Do first**: the UI's client is generated from it |
| 5 | `POST /link-sign-in` accepting an empty body | Minor |
| 6 | Public read surface | Later, and only if anonymous viewers are wanted |
| 7 | Superseded class-definition versions | Later, nice to have |

---

## 1. Pilot names readable by non-organisers — blocker

### What

Any signed-in caller needs to resolve a competition's competitors to display
names (alongside competitor numbers).

### Verified facts

- These views carry no name:
  - `GET /competition`: `competitors[]` is `{id, personRef, competitorNumber, registeredAt, withdrawnAt}`.
  - `GET /competition-result`: `CompetitorFinalScoreView(CompetitorRef, Score, Disqualified, Placing)`
    (`src/Soarscore.Application/Queries/Scoring/ScoreCompetition.cs:18`).
  - `GET /draw-matrix`: `pilots[]` is `{competitorRef, competitorNumber, withdrawn}`.
- The two people reads are closed to non-organisers. `GET /people` is
  `OrganiserPolicy` and `GET /person` is `SelfOrOrganiserPolicy`
  (`src/Soarscore.Application/Auth/CommandPolicyTable.cs:101`, `:105`). Both
  were deliberately narrowed by the 2026-09-16 security review
  (`kanban/deferred-decisions.md`, "D4's 'every query is Authenticated' is
  narrowed").
- Yet `GET /competition-event-log` is `AuthenticatedPolicy`
  (`CommandPolicyTable.cs:94`), and its stream labels name every competitor.
  Signed in as the Competitor persona (Tama), the labels read
  "Probe Pilot 1 (#1) — task-round 0.1.1". So names already reach any
  authenticated caller, just not through a read meant for that.

### Why it matters

- **Scorers:** v1 scorers are competitors on their own phones, admitted by the
  competition's capture policy (`AnyRegisteredPerson` or `AllowList`), not
  organisers. They choose the pilot they timed by name.
- **Results and standings:** every signed-in person reads these.
- **Today:** both would see only competitor numbers.

### Proposed shape (SoarScore2 to settle)

- Add a competition-scoped read, open to any authenticated caller, returning
  per competitor:
  - `competitorRef`
  - `competitorNumber`
  - display name
  - withdrawn flag
  - club name, if you judge it appropriate
- Never include contact details or identity links.
- Extending the existing views with a name would also work. One roster read
  is easier for the UI to cache.

### Design questions to settle in SoarScore2

- A new read, or a name on the existing views?
- Is club affiliation in or out? It is PII, though milder than contact details.
- Are the event-log labels an intended exposure or a leak? The answer should
  match whatever this read exposes.
- What are the read-model implications? Names live on Person streams, so this
  is a cross-stream read (LADR-0001's read-model inventory).

### Acceptance

- [ ] A Competitor-role caller who is not an organiser gets every competitor's
  display name for a competition in one read, with no contact details exposed.

---

## 2. Production auth that works with a real Auth0 tenant — blocker

### What

The deployed engine must enforce auth (`Soarscore:Auth:Mode=oidc`), and a
real Auth0 user's **first** sign-in must succeed.

### Verified facts

**a) The Production guard is commented out.**
- Both checks in `src/Soarscore.Api/Auth/AuthSettings.cs:72-90` are commented
  out (commit `ca59f84`, "tactical removal of OIDC check for prod for now").
- `fly.toml` `[env]` sets no auth mode.
- So unless a Fly secret sets one, the deployed instance runs `none`:
  anonymous, with no enforcement.

**b) First sign-in needs claims that Auth0 access tokens don't carry by default.**
- The engine reads `email`, `email_verified` and `name` from the **access
  token** by their wire names (`src/Soarscore.Api/Auth/HttpCurrentUser.cs:100-109`,
  with `MapInboundClaims = false`).
- A first sign-in matches or creates a person from those claims. Without
  them, `/link-sign-in` refuses (`src/Soarscore.Application/Commands/People/LinkSignIn.cs:105-123`):
  - no email gives `auth.signIn.emailRequired`;
  - an unverified email gives `auth.signIn.emailNotVerified`.
- Auth0 access tokens for a custom API don't carry these claims by default.
  Auth0's documented way to add OIDC profile claims to an access token is a
  post-login Action (`api.accessToken.setCustomClaim('email', …)`), and it
  only applies when the login requested the matching scope (`email`,
  `profile`).
- LADR-0004 D2 says Auth0 is configured with "no Auth0 Actions, rules or
  roles" (`docs/ladr/ladr-0004-authentication.md:36`).
- Mock tokens carry all three claims, so the acceptance suite and local dev
  never hit this.
- **Net effect:** on a real tenant as documented, nobody's first sign-in can
  succeed, including the bootstrap organiser's.

**c) The tenant needs configuration for the SPA.**
- A Single Page Application client for SoarscoreUI:
  - Authorization Code + PKCE, with refresh-token rotation;
  - allowed callback, logout and web origins: `https://soarscore-ui.fly.dev`
    and `http://localhost:5174`;
  - scopes requested: `openid profile email offline_access`.
- The API registration (audience = `Soarscore:Auth:Audience`) must accept
  tokens issued to that client.

### Why it matters

v1 users sign in on their own devices. The SPA cannot go live until sign-in
works end to end against the deployed engine.

### Proposed shape (SoarScore2 to settle)

1. **Restore both Production checks in `AuthSettings.cs`.**
2. **Decide how `email`, `email_verified` and `name` reach the engine.** Options:
   - **(i) A post-login Action** copying them onto the access token. This
     amends LADR-0004 D2.
   - **(ii) Fetch them at `/link-sign-in`** from the IdP's `/userinfo`
     endpoint, using the caller's token. Auth0 access tokens requested with
     `openid` are normally usable at `/userinfo`; verify on the tenant. This
     needs no Action, at the cost of one outbound call per sign-in.
   - **(iii) Anything else** that satisfies the acceptance below.
3. **Configure production `Soarscore:Auth:Domain`, `Audience` and
   `BootstrapOrganisers`** as Fly secrets or environment.

### Design questions to settle in SoarScore2

- Option (i) or (ii)? Option (i) amends a recorded decision.
- Access-token lifetime vs a 1–2 day event. The SPA uses refresh-token
  rotation, so short access tokens are fine.

### Acceptance

- [ ] Anonymous calls to the deployed engine get `401`.
- [ ] A brand-new Auth0 user's first `POST /link-sign-in` from SoarscoreUI
  returns a `PersonId`.
- [ ] The bootstrap organiser lands as `Organiser` (`GET /who-am-i`).

---

## 3. CORS origins for SoarscoreUI — blocker for deployed use

### What

Allow SoarscoreUI's origins to call the API from the browser.

### Verified facts

- **How origins are configured:** `CorsOrigins()` in
  `src/Soarscore.Api/Composition.cs:421` reads `Soarscore:Cors:Origins`
  (array) first and falls back to `SOARSCORE_CORS_ORIGINS` (comma-separated)
  only when the array is empty.
- **Current values:**
  - `fly.toml:15` sets `SOARSCORE_CORS_ORIGINS = 'https://ndcscore.fly.dev'`.
  - `src/Soarscore.Api/appsettings.Development.json.example` lists
    `http://localhost:5173`.
- **Observed preflight behaviour:**
  - A configured origin gets `204` with `Access-Control-Allow-Origin` echoed.
  - An unlisted origin gets `204` with no CORS headers, so the browser blocks
    it.
- **This is now the front-end's call.** `kanban/deferred-decisions.md:510`
  says CORS for a direct-SPA caller is "a decision of that front-end story".
  SoarscoreUI's LADR-0001 has now decided: direct SPA, no BFF.

### The ask

- **Production:** add `https://soarscore-ui.fly.dev`. That origin follows the
  Fly app name, so if the owner picks another name, use the `app` value in
  `SoarscoreUI/fly.toml`.
- **Development:** add `http://localhost:5174`. SoarscoreUI pins its Vite dev
  server there so it can't collide with another local app on 5173.
  - Add it to the `.example` file.
  - Note that the array key beats the environment alias, so a developer whose
    local `appsettings.Development.json` lists origins must add it there, or
    set `Soarscore__Cors__Origins__1`.

### Acceptance

- [ ] Preflight and actual requests from both origins carry
  `Access-Control-Allow-Origin`.

---

## 4. Typed responses and strict numbers in the OpenAPI document — do first

### What

`/openapi/v1.json` should:
- declare every endpoint's `200` response body;
- declare its ProblemDetails error responses;
- type numbers as numbers.

### Verified facts

**Today's document has no response types.**
- At `843ef25`: 59 operations, **0** with a `200` response schema, and **0**
  documenting any error.
- Its 127 schemas are request bodies plus the class-definition model.
- Cause: the `MapCommand` and `MapQuery` lambdas return `IResult` with no
  `Produces` metadata
  (`src/Soarscore.Api/Routing/EndpointRouteBuilderExtensions.cs:19`, `:32`).

**Adding `Produces` fixes it (tested in a scratch copy).**
- The change: `.Produces<TResult>().ProducesProblem(StatusCodes.Status400BadRequest)`
  on both helpers.
- Result:
  - **59/59** endpoints get a typed `200`;
  - `400` errors are documented as `application/problem+json`;
  - schemas go from 127 to **202**, including `CompetitionScoreView`,
    `GroupScoreView`, `TaskRoundRecordingView`, `CompetitionView`,
    `CurrentUserView`, `EntrySummary` and `DrawMatrixView`.
- `openapi-typescript` 7.13 generated clean types from it.

**Strict number handling fixes the `number | string` unions.**
- The generated types had 140 `number | string` unions, from the web JSON
  defaults' `AllowReadingFromString`.
- Adding `options.SerializerOptions.NumberHandling = JsonNumberHandling.Strict`
  beside the existing `ConfigureHttpJsonOptions` settings
  (`src/Soarscore.Api/Composition.cs:73`) took that to **0**.

**The API is changing quickly.** 18 of the last 30 days' commits touched the
Application command and query layer.

### Why it matters

- SoarscoreUI generates its API client from this document and fails CI on drift.
- Without response schemas, every response type has to be hand-written, and it
  drifts silently.

### Caveats and options (SoarScore2 to settle)

- **Strict number handling also rejects numbers sent as strings.** Run the
  full suites.
- **`Produces<TResult>` doesn't describe the `{value, warnings}` envelope**
  that draw commands can return. Document it somehow: a stated convention, or
  a `oneOf` on the commands that can warn.
- **Optional:** document `401`, `403`, `404` and `409` too.
- **Optional:** emit the document at build time and publish it as a CI
  artifact or committed file, so consumers can pin and diff it without a
  running instance.

### Acceptance

- [ ] Running `openapi-typescript` against `/openapi/v1.json` gives a typed
  `200` body for every endpoint.
- [ ] The generated types contain no `number | string` unions.

---

## 5. `POST /link-sign-in` accepting an empty body — minor

### Verified facts

- With no body: `400`, "Implicit body inferred for parameter "command" but no
  body was provided" (seen through the Development exception page).
- With `{}`: `200 {"personId":{…}}`.
- The integrators guide §3 and the comment in
  `src/Soarscore.Api/Commands/Commands.cs` both say it takes no body.

### The ask

Either accept an empty body, or correct the guide and the comment. Until then
the UI sends `{}`.

### Acceptance

- [ ] Behaviour and docs agree.

---

## 6. Public read surface — later, only if wanted

- This already exists as `kanban/backlog/public-read-surface.md`.
- It isn't needed for v1: the owner's v1 scope is results and standings for
  **signed-in** people.
- Raise it if anonymous viewers (spectators, a clubhouse screen) are wanted.

## 7. Superseded class-definition versions — later, nice to have

- **What we saw:** `GET /class-definitions?activeOnly=true` returned **50** rows
  on a development database, with several versions of one class all active
  (for example, three FAI F5J definitions).
- **Why it happens:** the seeder publishes by content hash at boot, and nothing
  retires a superseded seed version, so a long-lived deployment accumulates
  them.
- **What the UI does meanwhile:** groups by name and designation and picks the
  latest `publishedAt`.
- **Possible fixes:** retire superseded seeds at boot, or offer a "latest per
  class" filter.

---

## FYI — no action requested

- `TaskRoundState.InProgress` (`src/Soarscore.Domain/Competitions/Competition.cs:105`)
  is declared but never assigned by any fold. Task-rounds only move from
  `Drawn` to `Complete` or `Annulled`.
- The UI treats `InProgress` as not occurring. Tell the UI if that changes.

## What SoarscoreUI does once these land

- As each item lands, the UI board ticks it in
  `kanban/blocked/ss_engine-prerequisites.md` and records what shipped.
- The UI stories that depend on it then proceed:
  - item 1 unblocks score capture and results;
  - items 2 and 3 unblock deployment;
  - item 4 unblocks the generated client.
