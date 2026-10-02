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
   - [ ] A Competitor-role caller gets every competitor's display name for a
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
   - [ ] Anonymous calls to the deployed engine get `401`.
   - [ ] A brand-new Auth0 user's first `/link-sign-in` from SoarscoreUI
     returns a `PersonId`.
   - [ ] The bootstrap organiser lands as `Organiser`.
3. **CORS origins (blocker for deployed use).**
   - **Ask:** add `https://soarscore-ui.fly.dev` (the origin follows the `app`
     name in `fly.toml`) in production, and `http://localhost:5174` in the
     development example settings.
   - [ ] Preflight and actual requests from both origins carry
     `Access-Control-Allow-Origin`.
4. **Typed responses and strict numbers in `/openapi/v1.json` (do first).**
   - **Ask:**
     - `.Produces<TResult>().ProducesProblem(400)` on
       `MapCommand`/`MapQuery`. This was verified to take the document from
       0 to 59/59 typed responses.
     - `JsonNumberHandling.Strict`. This was verified to remove all 140
       `number | string` unions.
     - Document the `{value, warnings}` envelope.
   - [ ] `openapi-typescript` gives typed `200` bodies for every endpoint and
     no `number | string` unions.
5. **`/link-sign-in` accepting an empty body (minor).**
   - **Problem:** with no body it returns `400`, although the guide says it
     takes none.
   - [ ] Behaviour and docs agree.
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

## Acceptance

- [ ] Items 1–4 have landed in SoarScore2 and are deployed.
- [ ] Item 5 is resolved either way.
- [ ] Each landed item is recorded here with its SoarScore2 story or commit.
