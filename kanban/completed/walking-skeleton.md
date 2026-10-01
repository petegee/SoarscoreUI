# Story — Walking skeleton (toolchain, container, CI/CD, repo)

**Status:** Complete, built and verified 2026-10-02 · **Raised:** 2026-10-02
(owner instruction, alongside `docs/ladr/ladr-0001-ui-architecture.md`)

## What

The thinnest end-to-end slice of SoarscoreUI with no features:
- an app that builds, lints and tests;
- a production container image;
- a GitHub Actions pipeline that tests every change and deploys to Fly.io;
- the repo on GitHub under `petegee`;
- the project scaffolding: `CLAUDE.md`, the board, `docs/`, and the
  SoarScore2 hand-over.

## Why it matters

Every later story lands on a pipeline that already works. The first feature
then pays only for its feature, not for the toolchain.

## Plan, as built

- **WI-1, toolchain.**
  - Vite 8 + React 19 + strict TypeScript 5.9.
  - ESLint 10 with typescript-eslint, react-hooks and react-refresh.
  - Vitest 5 + Testing Library (jsdom), with one smoke test (`src/App.test.tsx`).
  - Config mirrors the owner's existing React toolchain.
  - The dev server is pinned to `http://localhost:5174` (`strictPort`) so the
    origin the engine's CORS list names can't silently move.
- **WI-2, container and Fly.**
  - Multi-stage `Dockerfile`: `node:24-alpine` build, then `nginx:1.29-alpine`
    on 8080.
  - `nginx.conf`: SPA fallback; hashed `/assets/` cached as immutable for a
    year; `index.html` served `no-cache` so a deploy is picked up on the next
    load.
  - `fly.toml`: app `soarscore-ui`, region `syd` (the same as the engine),
    auto-stop. No `[build.args]` yet; public `VITE_*` values arrive with
    `backlog/sign-in-and-identity.md`.
- **WI-3, CI/CD** (`.github/workflows/build-and-test.yml`).
  - Lint, build and test on every push and PR to `main` (Node 24).
  - On push, deploy with `flyctl deploy --remote-only`.
  - The deploy job **skips with a notice** while the `FLY_IO_DEPLOY_TOKEN`
    secret is absent, so the pipeline stays green until the owner's one-time
    Fly setup (README "Deploy"). Creating the Fly app and its token is the
    owner's step; no credential was handled here.
  - Unpinned third-party actions are recorded in `kanban/tech-debt.md`.
- **WI-4, enforcing law 1.**
  - `.claude/settings.json` denies `Edit(~/Source/SoarScore2/**)`. That covers
    Claude Code's Write, Edit and NotebookEdit tools, and the sandbox's
    write-deny list.
  - Reads of the engine stay allowed.
- **WI-5, repo.** `git init` on `main`, then a private GitHub repo
  `petegee/SoarscoreUI`, pushed. It is private because the hand-over describes
  a weakness in the deployed engine (its auth checks are commented out); make
  it public once that's fixed, if wanted.

## Verification

- `npm run lint` clean; `npm run build` passes (`dist/` JS 219.9 kB, 68.7 kB
  gzipped); `npm test` 1/1.
- `docker build` succeeds. The running image serves:
  - `/` and deep SPA routes (`/c/abc/score`): `200`, `Cache-Control: no-cache`;
  - hashed assets: `200`, `public, max-age=31536000, immutable`;
  - a missing asset: `404`.
- README "Running locally" verified against SoarScore2 `843ef25`:
  - the engine boots in `mock` mode and prints persona tokens;
  - with `Soarscore__Cors__Origins__1=http://localhost:5174`, preflights from
    both `:5174` and the existing `:5173` are allowed, and an unlisted origin
    is not;
  - no file in the SoarScore2 tree was created or changed.
- First GitHub Actions run: see the commit's checks on `main`.
