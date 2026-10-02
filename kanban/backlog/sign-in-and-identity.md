# Story — Sign-in and identity

**Status:** Backlog · **Raised:** 2026-10-02 (LADR-0001)

## What

Auth0 sign-in in the browser (Authorization Code + PKCE, refresh-token
rotation) through `@auth0/auth0-react`. Then:

1. `POST /link-sign-in` (no body);
2. `GET /who-am-i`;
3. role-aware navigation: Organise for `Organiser`, Score where the
   competition's capture policy admits the person, Results for everyone.

Add sign-out. For development, add a token source that uses the engine's
`mock` persona tokens and can never reach a production build.

## Why it matters

Every engine call carries a bearer token, and what a person may see and do
depends on roles and capture policy that only `/who-am-i` and
`/competitions` reveal. Roles are never read from the token.

## Before starting

- **The engine side landed on 2026-10-02** (`completed/ss_engine-prerequisites.md`
  items 2 and 3).
  - The deployed engine enforces `oidc`.
  - It allows `https://soarscore-ui.fly.dev`.
  - On a first sign-in, it fetches the email from Auth0's `/userinfo`. So the
    login must request `openid profile email`, plus `offline_access` for
    refresh tokens.
- **The Auth0 tenant is configured** by the owner:
  - domain `dev-do84ownglbybm3wq.us.auth0.com`;
  - audience `soarscore2-quiet-shadow-5419`;
  - SPA client `nSkTZM8lFAFIeIEQtxdTCi3YmmylMz55`, with callback, logout and
    web origins `http://localhost:5174` and `https://soarscore-ui.fly.dev`.
- Read the engine's LADR-0004 and the integrators guide §3, including the
  error codes the UI must explain to a person:
  - `auth.signIn.emailNotVerified`;
  - `auth.signIn.explicitLinkRequired`;
  - `auth.signIn.identityLookupFailed` (`502`);
  - …
- **Configuration arrives here first:** `VITE_API_BASE` and the
  `VITE_AUTH0_DOMAIN`, `VITE_AUTH0_CLIENT_ID` and `VITE_AUTH0_AUDIENCE` build
  arguments in `fly.toml`. These are public values only.

## Acceptance

Carried over from engine prerequisite 2, because only the UI can exercise
them. Both are checked on the deployed site:

- [ ] A brand-new Auth0 user's first `POST /link-sign-in` from SoarscoreUI
  returns a `PersonId`.
- [ ] A bootstrap organiser lands as `Organiser` (`GET /who-am-i`).
