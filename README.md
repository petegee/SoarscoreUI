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
| [`SOARSCORE2-HANDOVER.md`](SOARSCORE2-HANDOVER.md) | Engine changes v1 depends on, handed to the SoarScore2 side |

**Status:** walking skeleton. v1 is blocked on engine changes (see the
hand-over).

## Running locally

### The UI

```sh
npm install
npm run dev        # http://localhost:5174 — the port is pinned (strictPort)
```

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
  Soarscore__Cors__Origins__1=http://localhost:5174 \
  dotnet Soarscore.Api.dll --urls http://localhost:5000
```

What to expect:
- **Persona tokens.** The bearer tokens for the mock personas (an Organiser, a
  Competitor and a no-role user) are printed to the console at startup.
- **Class definitions.** The engine seeds its class definitions on boot.
- **API tools.** Swagger UI is at `http://localhost:5000/swagger` and the
  OpenAPI document at `/openapi/v1.json`.
- **CORS.** `Soarscore__Cors__Origins__1` adds the UI's dev origin next to the
  one in the engine's development settings. The configured array takes
  precedence over the `SOARSCORE_CORS_ORIGINS` alias.

### Checks (the same as CI)

```sh
npm run lint
npm run build      # tsc -b && vite build
npm test           # vitest run
```

## Deploy

GitHub Actions (`.github/workflows/build-and-test.yml`) runs lint, build and
test on every push and PR to `main`. Pushes then deploy to Fly.io with
`flyctl deploy --remote-only`.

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

3. **Allow the origin on the engine.** The SoarScore2 deployment must allow
   the UI's origin in `SOARSCORE_CORS_ORIGINS`. That is engine-side, so it's
   item 3 of the hand-over, not a change made from here.

## Board

`kanban/` holds the backlog, in-progress, blocked and completed lanes, plus
`tech-debt.md` and `deferred-decisions.md`. One story is one markdown file,
and moving it between lanes (`git mv`) is the status change. The conventions
match SoarScore2's; see `CLAUDE.md`.
