# Story — Sign-in and identity

**Status:** Complete, built and verified 2026-10-02 · **Raised:** 2026-10-02 (LADR-0001)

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

## Plan

**Scope change.** Role-aware navigation (item 3 of What) moved to
`backlog/app-shell-and-navigation.md`. There are no areas to navigate to yet,
and it brings the router and the UI kit. This story ends with a signed-in
person who can see who they are and what roles they hold.

- **WI-1, configuration** (`src/config.ts`).
  - `readConfig(env)` validates:
    - `VITE_API_BASE`;
    - `VITE_AUTH_MODE`: `auth0` (the default) or `mock`;
    - the three `VITE_AUTH0_*` values.
  - It fails fast with a visible error page, following NdcScore. `mock` is
    refused outside a development build.
  - **Production:** `fly.toml` `[build.args]` feed Dockerfile `ARG`s.
  - **Development:** a git-ignored `.env`, documented by `.env.example`.
- **WI-2, sign-in** (`src/auth/`). One `Auth` interface (status, `getToken`,
  `signIn`, `signOut`, `error`) behind a context, with two sources.
  - **Auth0**, through `@auth0/auth0-react`:
    - Authorization Code + PKCE;
    - `redirect_uri` is the origin;
    - audience as configured;
    - scope `openid profile email offline_access`;
    - refresh tokens kept in memory (LADR-0001: tokens live in memory).
  - **Reloads lose a memory session.** A tab that was signed in therefore
    goes back through Auth0 once, automatically: Auth0's own session
    usually means no password.
    - A `sessionStorage` marker records "signed in here". It is cleared on
      sign-out or an Auth0 error.
    - The redirect happens at most once per page load.
  - **Development only:** a token source that takes a `mock` persona token
    pasted from the engine's console.
    - It is loaded through `import.meta.env.DEV`, so production builds drop
      it.
    - `npm run build` fails if its marker string reaches `dist/`.
- **WI-3, the session** (`src/session/`).
  - After sign-in: `POST /link-sign-in` once, then `GET /who-am-i`, both
    through the generated client and TanStack Query.
  - `/who-am-i` refetches on focus, so role changes show up.
  - Every engine sign-in refusal gets a plain explanation:
    - `auth.signIn.emailNotVerified`;
    - `auth.signIn.emailRequired`;
    - `auth.signIn.explicitLinkRequired`;
    - `auth.signIn.identityLookupFailed`;
    - `auth.notAuthenticated`;
    - `network.unreachable`;
    - anything else.
  - Sign-out clears the query cache.
- **WI-4, screens** (`src/App.tsx`), plain markup until the app shell brings
  the UI kit:
  - signing in;
  - signed out, with a sign-in button;
  - the sign-in failure explained, with sign-out;
  - signed in: name and roles, plus sign-out.
- **WI-5, tests:**
  - config validation;
  - each screen state with a fake auth source and the real client over a
    fake `fetch`;
  - the refusal explanations;
  - the once-only automatic redirect.
- **WI-6, verify and ship:**
  - **local:** `mock` sign-in against the engine, and the Auth0 redirect
    reaching Universal Login;
  - **image:** the Docker image built with the production build arguments;
  - **deployed:** after the push, the owner's first real sign-in ticks the
    acceptance below.

## Progress

**WI-1 to WI-5 are built. WI-6 is verified locally, in the image, and
on the deployed site** (2026-10-02). Owner signed in on
`https://soarscore-ui.fly.dev` and landed as `Organiser`, which exercises
`POST /link-sign-in` (returning a `PersonId`) then `GET /who-am-i`.

- **Tests:** `npm test` passes 42.
  - Config validation.
  - Every screen state, using a fake auth source and the real engine client
    over a fake `fetch`:
    - link, then who-am-i, both carrying the bearer;
    - an `auth.signIn.emailNotVerified` refusal, with sign-in again and
      sign-out;
    - automatic retries, then Try again, after a network failure;
    - an Auth0 error;
    - sign-out clearing the cache.
  - The refusal explanations.
  - The resume rule: once per load, a two-minute cooldown, no resume after
    an identity-provider error.
  - The development token source: its label, the token formats it accepts,
    and staying signed in across a reload until sign-out.
- **Build:** `npm run build` passes, and its bundle check finds no
  development code. A development-mode build makes the check fail, naming
  the `DevSession` chunk.
- **Local, against SoarScore2 `be4899e` in `mock` mode, in a browser:**
  - Tama signs in as `Competitor` and Pete as `Organiser`;
  - the calls are `POST /link-sign-in`, then `GET /who-am-i`, with CORS
    preflights passing;
  - a reload stays signed in, and sign-out returns to the token form;
  - there are no console errors.
- **Auth0 mode, local:** Sign in takes the tab to
  `dev-do84ownglbybm3wq.us.auth0.com`. The browser pane blocks that domain, so
  the login page itself wasn't seen. A direct `/authorize` probe with this
  client, both callback URLs, the audience and the scopes reaches Universal
  Login; an unknown audience is refused.
- **Engine in `oidc` mode, local:** with the development settings' mock
  signing key blanked (README, "Signing in with Auth0 locally"), the engine
  validates against the tenant's published keys rather than a pinned one.
- **Production image:** built with `fly.toml`'s `[build.args]`.
  - The bundle carries the engine URL, domain, client ID, audience and
    scopes, and no development code.
  - It renders the signed-out page with no console errors.
  - Deep routes answer `200`.
  - The bundle is 498 kB (148 kB gzipped). About 230 kB of that is
    `@auth0/auth0-spa-js` (`kanban/tech-debt.md`).

## Acceptance

Carried over from engine prerequisite 2, because only the UI can exercise
them. Both are checked on the deployed site:

- [x] A brand-new Auth0 user's first `POST /link-sign-in` from SoarscoreUI
  returns a `PersonId`.
- [x] A bootstrap organiser lands as `Organiser` (`GET /who-am-i`).

Both checked on the deployed site 2026-10-02: owner sign-in showed name
with the `Organiser` role.
