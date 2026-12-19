# SoarscoreUI

The web UI for the [SoarScore2](https://github.com/petegee/Soarscore2) scoring
engine for radio-control glider competitions.

- **Organisers** create and manage competitions.
- **Scorers** enter what they observed on their own phones as the day goes on.
- **Everyone signed in** sees results and current standings.

## Architecture

SoarscoreUI is a static React + TypeScript single-page app that calls the
SoarScore2 API directly from the browser, with Auth0 sign-in. It has no
backend of its own.

| Document | What it covers |
|---|---|
| [`docs/architecture.md`](docs/architecture.md) | How the app is built |
| [`docs/ladr/ladr-0001-ui-architecture.md`](docs/ladr/ladr-0001-ui-architecture.md) | The decision record |
| [`CLAUDE.md`](CLAUDE.md) | Laws, ways of working, and the domain glossary |
| [`SOARSCORE2-HANDOVER.md`](SOARSCORE2-HANDOVER.md) | The engine changes v1 needed, as handed to the SoarScore2 side. All of them landed on 2026-10-02. |

**Status:** early v1 build-out. The board (`kanban/`) shows what's done and
what's next.

## Running locally

### The UI

```sh
npm install
cp .env.example .env   # local settings (git-ignored): the engine on :5000, development sign-in
npm run dev            # http://localhost:5174, a pinned port (strictPort)
```

`.env` holds public build-time values only (`VITE_*`). In production they come
from `fly.toml` `[build.args]`.

**Signing in.** With the defaults, the app asks for a **persona token**. Paste
one of the tokens the engine prints at startup in `mock` mode (below). This
development sign-in exists only in development builds; `npm run build` fails
if it reaches a production bundle. To use the real Auth0 tenant instead, see
"Signing in with Auth0 locally".

### The engine

Run SoarScore2 locally in `mock` auth mode on SQLite, with **nothing written
into its tree**: build output and the database both live outside it. This
needs the .NET 10 SDK and the SoarScore2 checkout at `~/Source/SoarScore2`,
with its `appsettings.Development.json` copied from the `.example` file.

```sh
ENGINE="$HOME/.cache/soarscore-engine"
dotnet build ~/Source/SoarScore2/src/Soarscore.Api/Soarscore.Api.csproj --artifacts-path "$ENGINE"
cd "$ENGINE/bin/Soarscore.Api/debug" && \
  ASPNETCORE_ENVIRONMENT=Development \
  Soarscore__Auth__Mode=mock \
  ConnectionStrings__Soarscore="Data Source=$ENGINE/soarscore.db" \
  dotnet Soarscore.Api.dll --urls http://localhost:5000
```

What to expect:
- **Persona tokens.** The bearer tokens for the mock personas (an Organiser, a
  Competitor and a no-role user) are printed to the console at startup.
- **Class definitions.** The engine seeds its class definitions on boot.
- **API tools.** Swagger UI is at `http://localhost:5000/swagger` and the
  OpenAPI document at `/openapi/v1.json`.
- **CORS.** The engine's development example settings allow
  `http://localhost:5174`. If your local `appsettings.Development.json`
  predates that, add it to `Soarscore:Cors:Origins`, or append
  `Soarscore__Cors__Origins__1=http://localhost:5174` to the command. The array
  beats the `SOARSCORE_CORS_ORIGINS` alias.

### Signing in with Auth0 locally

1. **Switch the UI to Auth0.** Set `VITE_AUTH_MODE=auth0` in `.env`.
2. **Run the engine in `oidc` mode** against the same tenant. The deployed
   engine won't take calls from `localhost`, because CORS allows only the
   deployed UI.

```sh
cd "$ENGINE/bin/Soarscore.Api/debug" && \
  ASPNETCORE_ENVIRONMENT=Development \
  Soarscore__Auth__Mode=oidc \
  Soarscore__Auth__Domain=dev-do84ownglbybm3wq.us.auth0.com \
  Soarscore__Auth__Audience=soarscore2-quiet-shadow-5419 \
  Soarscore__Auth__Mock__SigningKey= \
  ConnectionStrings__Soarscore="Data Source=$ENGINE/soarscore.db" \
  dotnet Soarscore.Api.dll --urls http://localhost:5000
```

- **Why the signing key is blanked.** The development settings carry a mock
  signing key. Under `oidc` the engine would pin tokens to that key and reject
  Auth0's. With the key blank, it fetches the tenant's keys instead.
- **Becoming an organiser.** To land as `Organiser` on first sign-in, add
  `Soarscore__Auth__BootstrapOrganisers__0=<your verified email>`.

### Checks (the same as CI)

```sh
npm run lint
npm run build      # tsc -b && vite build
npm test           # vitest run
npm run api:check  # the committed API types match the deployed engine
```

### API types

The engine's wire types are generated, never hand-written.
`src/api/schema.d.ts` comes from the deployed engine's OpenAPI document:

```sh
npm run api:generate                                    # from the deployed engine
ENGINE_URL=http://localhost:5000 npm run api:generate   # from a local one
```

CI fails when the committed file differs from what the deployed engine
serves. Regenerate, fix whatever the compiler then flags, and commit.

### End-to-end tests

Playwright drives the app against a real engine (`e2e/`). The suite starts
its own engine on port 5100, with a fresh database each run, and a dev
server on port 5175, so your own engine on 5000 and its data are untouched.
The engine's build, database and log go to `~/.cache/soarscore-e2e`, never
into the SoarScore2 tree.

```sh
npm run e2e:engine                  # build the engine from your SoarScore2 checkout (again when it moves on)
npx playwright install chromium     # once
npm run e2e
```

The checkout is found at `~/Source/SoarScore2`, `~/source/SoarScore2` or
`~/source/Soarscore2`. If yours is elsewhere, set `SOARSCORE2_DIR` in `.env`
(or the environment); `E2E_DIR` overrides the build, database and log folder.

Specs import `test` and `expect` from `e2e/fixtures.ts`, not from
`@playwright/test`. That `test` adds:

- **`drawnCompetition`** seeds a competition to an accepted draw by sending
  engine commands from Node as a persona (`e2e/engine-api.ts`), so a journey
  that is about something else starts where it needs to:

  ```ts
  test('...', async ({ page, drawnCompetition }) => {
    const { path, name } = await drawnCompetition({
      classCode: 'F5J', // as the class list names it, looked up, never branched on
      pilots: ['Tama', 'Pete'], // by name; the field
      policy: 'CompetitorsOnly', // optional: the capture policy
    })
    await page.goto(`${path}/enter`)
  })
  ```

  Optional: `rounds` (default 1), `parameters` (values for the class's
  CD-chosen parameters, by name; any others are bound generically from
  `/class-definition`), `name`, `as` (default Pete) and `draw: false` to stop
  before the draw. `competition-day.spec.ts` sets up through the screens
  instead, so Prepare and Draw stay covered.
- **Helpers** (`e2e/helpers.ts`): `openNav(page, testInfo)` opens the main
  navigation (the burger on the phone project) and returns it, and
  `saveAndWait(page)` presses Save and waits for "Saved." before the next
  step reads back.
- **Guards**, on for every test (`e2e/guards.ts`). A test fails on a page
  error, a `console.error`, an engine 5xx, an engine 4xx it did not declare,
  and a serious or critical axe-core violation on a page it reached. They
  follow every page, including `onAnotherPhone`'s, and report all problems
  together when the test ends. To expect a refusal, call
  `expectRefusal('the.error.code')`; a declared refusal that never happens
  fails too.

  Accessibility defects found when the guards first ran are skipped, not
  fixed, by `KNOWN_AXE` in `e2e/guards.ts`. An entry matches a route pattern,
  a rule and the violating node's target, so a new node or the same rule on
  another route still fails. Each is recorded in `kanban/tech-debt.md`, and
  fixing one means deleting its entry.

After a run, the **coverage report** prints the engine commands and queries
`src/` uses that no test called, and the routes in `src/router.tsx` no test
visited. It is report only and never fails the run. It reflects only the
tests that ran, so a filtered run (`npm run e2e -- sign-in`) lists far more
as never called. Fixture seeding runs from Node, not the browser, so it isn't
counted: `/bind-parameter`, for one, shows as never called.

Tests run in parallel, on four workers locally and two on CI, against the one
engine and database. Each test makes its own competition, so write specs that
read only their own.

To look for flaky tests, repeat every test (retries stay off, so a flake
fails instead of hiding):

```sh
npx playwright test --repeat-each=5
```

CI does this in the `e2e-flake-watch` job, on the daily run and on a manual
dispatch (`repeat_each` input, default 5), never on a push or PR, and a deploy
doesn't wait on it. A failed repeat's trace is in the `e2e-flake-watch-report`
artifact, in the `test-results/` folder whose name ends `-repeatN`, kept for
30 days. A found flake becomes a `kanban/tech-debt.md` entry that cites the
trace, or is fixed. Every test must be safe to run twice against the one
engine: a fixed name for something the test creates fails the second repeat.

The mock signing key in `e2e/appsettings.E2E.json` is public on purpose: it
signs persona tokens only for the throwaway e2e engine, and the engine
refuses mock auth in Production. Never configure it on a real engine.

In CI the `e2e` job builds the engine from SoarScore2's `master` HEAD, and a
deploy waits on it. SoarScore2 is private, so the job needs a repository
secret, `SOARSCORE2_READ_TOKEN`. It's a fine-grained personal access token
with read-only **Contents** access to `petegee/Soarscore2` only. Until it is
set, the job skips with a notice.

## Deploy

GitHub Actions (`.github/workflows/build-and-test.yml`) runs lint, the format
check, build, test and the API drift check on every push and PR to `main`, and once a day. The
daily run also repeats the e2e suite to look for flakes.

Pushes then deploy to Fly.io with `flyctl deploy --remote-only`. The image is
built with `fly.toml`'s `[build.args]`: the engine's URL and the Auth0 SPA
settings, all public values. CI also passes `--build-arg BUILD_SHA=<commit>`
for the build id in the person menu (`.git` isn't in the build context, so a
deploy without it says "Version dev"). Fly checks `/` on a running Machine
(`fly.toml`), and after the deploy `scripts/smoke-check.mjs` fails the job
unless the live app serves that commit with its security headers.

The image (`Dockerfile`) builds the bundle on Node, then serves it from
unprivileged nginx (uid 101, port 8080); both base images are pinned by
digest. `nginx.conf` is a template: `scripts/render-nginx-conf.mjs` fills its
Content-Security-Policy `connect-src` from the same `VITE_API_BASE` and
`VITE_AUTH0_DOMAIN` build args, so changing the engine or Auth0 tenant in
`fly.toml` changes the bundle and the policy together. Every response carries
the CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`,
`Permissions-Policy` and `Cross-Origin-Opener-Policy`.

Until the one-time setup below is done, the deploy job skips with a notice
instead of failing.

**One-time setup:**

1. **Create the Fly app.**

   ```sh
   fly apps create soarscore-ui
   ```

   If the name is taken, choose another and update `app` in `fly.toml`. The
   production origin becomes `https://<app>.fly.dev`.
2. **Give GitHub a deploy token.**

   ```sh
   fly tokens create deploy --app soarscore-ui | gh secret set FLY_IO_DEPLOY_TOKEN --repo petegee/SoarscoreUI
   ```

3. **The engine must allow the origin.** SoarScore2's deployment allows
   `https://soarscore-ui.fly.dev` in `SOARSCORE_CORS_ORIGINS`. If you choose
   another app name, that has to change on the engine side as well, along
   with the SPA's Auth0 callback, logout and web-origin URLs.

## Board

`kanban/` holds the backlog, in-progress, blocked and completed lanes, plus
`tech-debt.md` and `deferred-decisions.md`. One story is one markdown file,
and moving it between lanes (`git mv`) is the status change. The conventions
match SoarScore2's; see `CLAUDE.md`.
