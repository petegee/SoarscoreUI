# Story — Sign-in and identity

**Status:** Backlog · **Raised:** 2026-10-02 (LADR-0001)

## What

Auth0 sign-in in the browser (Authorization Code + PKCE, refresh-token
rotation) through `@auth0/auth0-react`. Then:

1. `POST /link-sign-in` with body `{}`;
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

- **Depends on** `blocked/ss_engine-prerequisites.md` items 2 and 3 for
  **deployed** sign-in only. Development against `mock` mode is unblocked
  (`README.md`, "Running locally").
- Read the engine's LADR-0004 and the integrators guide §3, including the
  error codes (`auth.signIn.emailNotVerified`,
  `auth.signIn.explicitLinkRequired`, …) the UI must explain to a person.
- Configuration arrives here first: `VITE_API_BASE` and the
  `VITE_AUTH0_DOMAIN`, `VITE_AUTH0_CLIENT_ID` and `VITE_AUTH0_AUDIENCE` build
  arguments in `fly.toml`. These are public values only.
