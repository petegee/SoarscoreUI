# SS Story — SoarScore2 prerequisites for SoarscoreUI v1

**Status:** Complete 2026-10-02: items 1–5 landed in SoarScore2 and are
deployed (see "What shipped") · **Raised:** 2026-10-02
(`docs/ladr/ladr-0001-ui-architecture.md`, by owner instruction, `ss_` prefix)
· **Hand-over packet:** `SOARSCORE2-HANDOVER.md` (repo root)

## What

v1 of SoarscoreUI depends on engine changes that this repo must never make
(CLAUDE.md law 1). They were found on 2026-10-02 by:
- reading SoarScore2 at `843ef25`;
- running its API locally (SQLite, `mock` auth);
- testing fixes in a scratch copy.

The owner orchestrates them from the SoarScore2 side. This story tracks them
here and unblocks the UI work that waits on each one.

## Blocking note

- **Item 1 (names)** blocks:
  - `score-capture.md` for scorers who aren't organisers;
  - `results-and-standings.md`.

  Organiser-only screens are not blocked, because organisers can read `/people`.
- **Items 2 and 3 (production auth, CORS)** block deployed use only. Local
  development against the engine in `mock` auth mode is **not** blocked.
- **Item 4 (typed OpenAPI)** blocks only the generated *response* types in
  `generated-api-client.md`. Request types generate today.
- **Items 5–7** block nothing. Send `{}` to `/link-sign-in` and dedupe class
  versions client-side.

Don't hold any other work for this story.

## Hand-over to SoarScore2

This section is a standalone summary for an agent working in SoarScore2. The
full verified facts, with `path:line` citations, proposed shapes and design
questions, are in `SOARSCORE2-HANDOVER.md`.

1. **Pilot names readable by non-organisers (blocker).**
   - **Problem:** `/competition`, `/competition-result` and `/draw-matrix`
     carry no names. `/people` is Organiser-only and `/person` is
     self-or-Organiser. Yet `/competition-event-log` labels expose names to
     any signed-in caller.
   - **Ask:** an authenticated, competition-scoped read of competitor ref,
     number, display name and withdrawn flag, with no contact details.
   - [x] A Competitor-role caller gets every competitor's display name for a
     competition in one read, with no contact details.
2. **Production auth that works with a real Auth0 tenant (blocker for go-live).**
   - **Problems:**
     - The Production checks in `AuthSettings.cs` are commented out.
     - First sign-in needs `email`, `email_verified` and `name` on the
       **access token** (`auth.signIn.emailRequired` otherwise). Auth0 adds
       those only through a post-login Action, which LADR-0004 D2 rules out.
     - The tenant needs a SPA client for this app.
   - **Ask:** restore the checks, decide how the claims arrive (an Action, or
     `/userinfo` at sign-in), and configure the tenant and the production
     environment.
   - [x] Anonymous calls to the deployed engine get `401`.
   - [ ] A brand-new Auth0 user's first `/link-sign-in` from SoarscoreUI
     returns a `PersonId`. *Moved to `sign-in-and-identity.md`: only the
     UI can exercise it.*
   - [ ] The bootstrap organiser lands as `Organiser`. *Moved likewise.*
3. **CORS origins (blocker for deployed use).**
   - **Ask:** add `https://soarscore-ui.fly.dev` (the origin follows the `app`
     name in `fly.toml`) in production, and `http://localhost:5174` in the
     development example settings.
   - [x] Preflight and actual requests from both origins carry
     `Access-Control-Allow-Origin`.
4. **Typed responses and strict numbers in `/openapi/v1.json` (do first).**
   - **Ask:**
     - `.Produces<TResult>().ProducesProblem(400)` on
       `MapCommand`/`MapQuery`. This was verified to take the document from
       0 to 59/59 typed responses.
     - `JsonNumberHandling.Strict`. This was verified to remove all 140
       `number | string` unions.
     - Document the `{value, warnings}` envelope.
   - [x] `openapi-typescript` gives typed `200` bodies for every endpoint and
     no `number | string` unions.
5. **`/link-sign-in` accepting an empty body (minor).**
   - **Problem:** with no body it returns `400`, although the guide says it
     takes none.
   - [x] Behaviour and docs agree.
6. **Public read surface (later, only if anonymous viewers are wanted).**
   This is the existing SoarScore2 backlog story. Not needed for v1.
7. **Superseded class-definition versions (later).**
   `/class-definitions?activeOnly=true` returns several active versions per
   class.

## SoarscoreUI's part as each lands

- **1:** `score-capture.md` and `results-and-standings.md` resolve names
  through the new read and drop their numbers-only fallback.
- **2 and 3:** `sign-in-and-identity.md` adds the production Auth0
  configuration (`VITE_AUTH0_*` and `VITE_API_BASE` as `fly.toml` build
  arguments), and the first deployed sign-in is verified end to end.
- **4:** `generated-api-client.md` replaces the hand-written response types
  with generated ones and turns on the CI drift guard against the engine's
  document.
- **5:** stop sending `{}`, if the engine accepts an empty body.

Record what shipped (SoarScore2 story and commit) under each item here as it
lands. Move this story to `completed/` once items 1–4 have landed and item 5
is resolved either way.

## What shipped

All five items landed on 2026-10-02. The owner worked them as SoarScore2
stories `kanban/completed/ui_*.md`, pushed them to `master` and deployed them
to `soarscore2-quiet-shadow-5419`. The engine's CI was green at `be4899e`.

"Verified" means observed from here on 2026-10-02. "Deployed" means against
`https://soarscore2-quiet-shadow-5419.fly.dev`. "Local" means a local build of
`be4899e` in `mock` mode: it was built outside the SoarScore2 tree, and no file
in the tree changed. The local API document matches the deployed one except
for its `servers` URL.

- **Item 4, typed OpenAPI.** Story `ui_typed-openapi-responses.md`, commit
  `bdeaba0`.
  - **Shipped:**
    - every endpoint declares a typed `200`, plus ProblemDetails for 400,
      401, 403, 404, 409 and 500 (`EndpointRouteBuilderExtensions.cs`
      `WithResults`);
    - `JsonNumberHandling.Strict` (`Composition.cs:81`).
  - **The `{value, warnings}` envelope is documented in code only, not in
    OpenAPI.** Draw commands return it when they carry advisories; queries
    never do. OpenAPI documents the bare shape, so clients accept both.
  - **Verified, deployed document:**
    - 60 operations, each with a typed `200` and problem responses;
    - 204 schemas;
    - `openapi-typescript` 7.13 generates no `number | string` unions.
- **Item 1, names.** Story `ui_competition-roster-read.md`, commit `88d4d18`.
  - **Shipped:** `GET /competition-roster?CompetitionRef=<guid>` returns
    `CompetitionRosterView { competitionRef, entries[] }`.
    - Each entry is `{ competitorRef, competitorNumber, name, withdrawn }`,
      ordered by number.
    - Any signed-in caller may read it. It carries no club, contact details
      or identity links.
    - A person missing from the read model reads "competitor #n".
  - **Verified, local:**
    - signed in as the Competitor persona, all three competitors' names come
      back in one read, with no email, phone or home city anywhere in it;
    - `/people` still answers `403`.
- **Item 5, empty body.** Story `ui_link-sign-in-empty-body.md`, commit
  `e005a0c`.
  - **Shipped:** `MapBodilessCommand`. No body and `{}` both reach the
    handler.
  - **Verified, local:** `POST /link-sign-in` with no body returns `200` with
    a `personId`.
- **Item 3, CORS.** Story `ui_cors-for-soarscoreui-spa.md`, commit `139f056`.
  - **Shipped:**
    - the engine's `fly.toml` `SOARSCORE_CORS_ORIGINS` adds
      `https://soarscore-ui.fly.dev`;
    - the development example adds `http://localhost:5174`.
  - **Verified:**
    - deployed: a preflight and an actual request from
      `https://soarscore-ui.fly.dev` both carry `Access-Control-Allow-Origin`;
    - local: the same for `http://localhost:5174`.
- **Item 2, production auth.** Story `ui_production-oidc-sign-in.md`, commit
  `be4899e`.
  - **Shipped:**
    - both Production guards restored in `AuthSettings.cs`;
    - `Soarscore__Auth__Mode = 'oidc'` in the engine's `fly.toml`;
    - Domain, Audience and BootstrapOrganisers set as Fly secrets.
  - **The claims gap closed with owner decision (ii), with no Auth0 Action.**
    - When the token carries no email, `/link-sign-in` fetches
      `https://{Domain}/userinfo` with the caller's token
      (`OidcUserInfoProvider`).
    - The email counts as verified only if `/userinfo` says so.
    - An unreachable identity provider fails the sign-in as
      `auth.signIn.identityLookupFailed` (`502`).
  - **Verified, deployed:** anonymous `GET /who-am-i` answers
    `401 auth.notAuthenticated`.
  - **Tenant**, set up by the owner:
    - domain `dev-do84ownglbybm3wq.us.auth0.com` (the discovery issuer
      matches);
    - API identifier `soarscore2-quiet-shadow-5419`;
    - SPA client `nSkTZM8lFAFIeIEQtxdTCi3YmmylMz55`.

    Auth0's `/authorize` accepts the client with both callback URLs and that
    audience.

Not done here:

- Item 2's two sign-in checks need a real Auth0 user signing in through the
  UI, so they became acceptance criteria of `sign-in-and-identity.md`.
- Items 6 and 7 were not taken up. They stay "later" (hand-over §6 and §7).

## Acceptance

- [x] Items 1–4 have landed in SoarScore2 and are deployed.
- [x] Item 5 is resolved: the engine accepts an empty body.
- [x] Each landed item is recorded here with its SoarScore2 story and commit.
