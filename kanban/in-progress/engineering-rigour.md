# Story — Engineering rigour (whole app)

**Status:** Backlog · **Raised:** 2026-10-22 (owner-requested review of the
repo against usability, security, maintainability, agent guardrails, React,
TypeScript and testing practice, at `0ca02d2`)

## What

A standing list of hardening work found by that review. There is one work
item per area, and each item is a checkbox. It spans several sessions: tick
items as they land, citing the commit, and take the next one from wherever the
priorities say.

- **P0:** a hole in production now.
- **P1:** do it next.
- **P2:** worth doing once the P1s are in.
- **P3:** do it when passing.

Items marked **(owner)** need the owner's decision before any code. Items
marked **(ss_)** need an engine change: raise them as `ss_` stories in
`blocked/` (law 1), not here.

## Why it matters

The app's laws and conventions are sound, but much of the app was built
quickly and checked by eye. Before more scorers rely on it, these need to
hold:
- what ships is reviewed;
- the agent rules are enforced, not just written;
- production has the usual browser hardening;
- the tests can't drift from the engine they stand in for.

## Before starting

- The counts and `file:line` references below were measured at `0ca02d2`.
  Re-verify one before acting on it.
- **Larger items keep their own stories**, and this one only points at them:
  - end-to-end tests: `backlog/e2e-against-the-real-engine.md`;
  - locale: `backlog/internationalisation.md`;
  - bundle size: `tech-debt.md`, "The bundle is large for phones".
- **New scope found while doing an item** becomes its own story, as usual.
- **Anything under `docs/` needs the owner's OK first** (CLAUDE.md
  "House-keeping").

## Plan

### WI-1 — Usability

- [ ] P1 Do the owed 375 px checks on `in-progress/draw-group-size.md`,
  `in-progress/class-parameters-and-instruments.md` and
  `in-progress/competition-event-history.md`, and record each check in its
  story.
- [ ] P2 Replace the flag metric's three-state checkbox. Today it cycles
  not recorded → yes → no (`src/score/CaptureForm.tsx`, the flag control).
  - Use a three-option control: not recorded, yes, no.
  - It should read at a glance and announce its state properly.
- [ ] P2 Touch targets. Review the 63 `size="xs"` uses, and bring the buttons
  a scorer taps outdoors (Discard, Correct it, and the like) to about 44 px.
- [ ] P2 Make the capture form a real `<form>`, so the phone keyboard's Go key
  saves it.
- [ ] P2 Show each validation problem against its own field, not only in the
  single alert.
- [ ] P3 Dark mode: `.person-pick:hover` (`src/index.css`) uses
  `--mantine-color-gray-0` under `defaultColorScheme="auto"`. Check it in dark
  mode.

### WI-2 — Security

- [ ] P0 Add a CSP and security headers in `nginx.conf`:
  - a Content-Security-Policy:
    - `script-src 'self'`;
    - `connect-src` limited to the engine and the Auth0 domain;
    - `frame-ancestors 'none'`;
    - check what Mantine needs for `style-src`, and whether Auth0 needs
      `frame-src`;
  - HSTS;
  - `X-Content-Type-Options: nosniff`;
  - `Referrer-Policy`;
  - `Permissions-Policy`.

  nginx drops server-level `add_header`s in any `location` that has its own,
  so repeat (or `include`) them in `/assets/` and `= /index.html`.

  Verify with `curl -I` on the deployed site, and with a clean console
  through sign-in, capture and Results.
- [ ] P0 Add `permissions: contents: read` to
  `.github/workflows/build-and-test.yml`. No job needs write access.
- [ ] P1 Put the deploy job behind a GitHub Environment (`production`) that
  holds `FLY_API_TOKEN`. Whether to add required reviewers is part of WI-10's
  review gate. (owner)
- [ ] P2 Set up Dependabot or Renovate for npm, GitHub Actions and Docker
  (14 packages were behind on patch or minor versions). Pin the Docker base
  images by digest.
- [ ] P2 Run nginx unprivileged, e.g. on `nginx-unprivileged`. It already
  listens on 8080.
- [ ] P2 Clear capture drafts at sign-out, and expire old ones
  (`src/score/draft.ts`). On a borrowed phone, the next person sees the last
  scorer's values and correction reasons. Test both.
- [ ] P2 Keep the Auth0 configuration as code, with the Terraform provider or
  the deploy CLI:
  - callback, logout and web origins;
  - refresh-token rotation and lifetimes;
  - MFA for organisers.

  Decide whether production keeps the `dev-…` tenant. (owner)

### WI-3 — Maintainability

- [ ] P1 Fix the stale kanban citations. 58 of about 80 citations in `src/`
  name a lane that the story has since left (`git mv` breaks them).
  - Decide whether to cite by filename alone. That changes CLAUDE.md "Working
    the board" step 1 and `.claude/skills/kanban/`. (owner)
  - Then rewrite the citations.
  - Add a CI check, a script in `scripts/`, that every cited story exists.
- [ ] P1 Fix the documentation drift (`docs/`, so owner OK first):
  - `docs/architecture.md` §10 and LADR-0001 say the tests use MSW. They
    inject `fetch` into the real client and use `FakeEngine`.
  - Architecture §8 says the law-3 lint covers only `src/results/`. It now
    also covers `src/score/EntryResult.tsx`, and §8 doesn't mention the law-4,
    fetch and storage rules.
- [ ] P2 Consolidate the query options: one `queryOptions` per engine read,
  with a single key factory.
  - Remove the inline keys, such as `['competition', id]` and
    `['competition-event-log', id, true]` in `src/results/queries.ts`.
  - Results imports `organise/queries` and `score/capture`, and Score imports
    `organise/queries`. Move what they share somewhere common, then add a lint
    rule for import boundaries between the areas.
- [ ] P2 Split `src/score/capture.ts` (about 810 lines) into four parts:
  - the save composite and journal;
  - parsing what is typed;
  - display formatting;
  - the helpers Results uses.
- [ ] P2 `src/score/PilotPage.tsx`:
  - Pull the six-branch refusal ternary into a pure, tested function.
  - Reduce `PilotLoaded`'s 11 props.
- [ ] P2 Build the inline confirm step for commands once, as a shared
  component. It is rebuilt in six components today.
- [ ] P2 Raise `ss_required-id-values.md` (ss_). There are now 46
  `value ?? ''` fallbacks outside tests, which is the trigger in `tech-debt.md`
  ("The generated ID types have an optional `value`").
- [ ] P2 Add a formatter: Prettier or Biome, plus `.editorconfig`.
  - Check it in CI.
  - Reformat in one commit of its own.

  (owner)

### WI-4 — React

- [ ] P1 Add error boundaries:
  - a router `defaultErrorComponent` (`src/router.tsx`);
  - one above the router (`src/main.tsx`), so a render error shows a way back
    instead of a blank page.

  Test both.
- [ ] P1 Set one retry default on the `QueryClient` (`src/main.tsx`), with no
  retry on a 4xx refusal (`retryUnlessRefused`, `src/results/queries.ts`).
  - Organise and Score now use TanStack Query's default of three retries with
    backoff, so a refusal takes about 7 s to show.
  - Drop the per-query overrides the default makes redundant.
- [ ] P2 Batch the per-entry polling. `src/score/TaskRoundPage.tsx`
  (`useEntryViews`) reads `/entry` for every entry every 15 s, about
  80 reads a minute per phone for 20 pilots. Raise an `ss_` story for a batched
  read before a large event, and record it beside the existing
  "One recording read per task-round" entry in `tech-debt.md`. (ss_)

### WI-5 — TypeScript

- [ ] P2 Turn on `noUncheckedIndexedAccess`. It raised 142 errors, 25 of them
  outside tests.
- [ ] P2 Turn on type-aware linting:
  - use `recommendedTypeChecked`;
  - add `no-unnecessary-condition`, `switch-exhaustiveness-check`,
    `no-deprecated` and `no-non-null-assertion` outside tests;
  - leave the style rules off (`no-confusing-void-expression`,
    `restrict-template-expressions`).

  The full `strictTypeChecked` set flagged 253 issues outside tests, 90 of
  them unsafe `any` flows.
- [ ] P3 Remove the casts:
  - Check `src/score/draft.ts`'s parsed shape properly instead of
    `JSON.parse(text) as Draft`.
  - Remove the internal `as never` casts in `src/api/client.ts` if a typed
    signature allows it.
- [ ] P3 Decide on `exactOptionalPropertyTypes`, which raised 49 errors and is
  noisy against the generated schema. If not now, record it in
  `deferred-decisions.md`.
- [ ] P3 Try TypeScript 7 once `typescript-eslint` supports it.

### WI-6 — Testing

- [ ] P1 Type `src/test/fakeEngine.ts` (1,758 lines) against
  `src/api/schema.d.ts`, so a change in the engine breaks `tsc`. Today it uses
  the generated types nowhere.
- [ ] P1 Pull `backlog/e2e-against-the-real-engine.md`, which has waited since
  2026-10-02. It has its own plan.
- [ ] P1 Add unit and property tests (fast-check) for `src/score/capture.ts`:
  - the save journal and the adoption of a replayed save;
  - duration parsing, including the round trip `parse(format(x)) === x`.
- [ ] P2 Add a coverage report (vitest v8) to CI, for information only and
  with no threshold at first.
- [ ] P2 Add accessibility assertions (vitest-axe) on the key screens: sign-in
  landing, Score pilot page, Results standings, draw review.
- [ ] P3 Stub `window.scrollTo` in `src/test/setup.ts`. The router's scroll
  restoration logs "Not implemented" across the run.

### WI-7 — Agent guardrails

Done 2026-10-22, before this story was raised (see that day's commit):

- [x] **Law 1 for the file tools.**
  - The `Edit(~/Source/SoarScore2/**)` deny already covers Write and
    NotebookEdit: Claude Code applies `Edit` rules to every file-editing
    tool.
  - Also added: a deny on editing `src/api/schema.d.ts`, and ask rules for
    `kanban/completed/**` and `docs/**` (`.claude/settings.json`).
- [x] **Law 1 for the shell.** A PreToolUse hook covers Bash, Monitor and the
  terminal (`.claude/hooks/guard-soarscore2.mjs`). Any command that reaches
  SoarScore2 must be read-only, apart from the README's engine build. It has
  tests and runs in `npm test`.
- [x] **A pre-push gate:** `git push` waits for lint, build and test
  (`.claude/hooks/pre-push-gate.mjs`).
- [x] **Laws as lint** (`eslint.config.js`):
  - law 4 (`laws/no-class-specific-logic`);
  - law 3 extended to `src/score/EntryResult.tsx`;
  - `fetch` and `openapi-fetch` only in `src/api/`;
  - browser storage only in drafts and sign-in.
- [x] **The `ui-review` skill and `ui-reviewer` agent:** a read-only reviewer
  with a checklist built from the laws plus the React, TypeScript, testing,
  accessibility and security rules.
- [x] **The `kanban` skill**, and a "Definition of done" in CLAUDE.md.

Still open:

- [ ] P1 Run `ui-reviewer` over the three in-progress stories marked "built
  and verified, awaiting review":
  - `draw-group-size.md`;
  - `competition-event-history.md`;
  - `scoring-teams.md`.

  Fix or record what it finds, then complete each with the owner's sign-off.
- [ ] P1 Tidy the in-progress lane, which holds five stories against the
  keep-it-thin rule:
  - `competitions-paging-and-filtering.md` says "Completed" but is still in
    `in-progress/`.
  - `class-parameters-and-instruments.md` says it is parked on
    `ss_seed-tapes-read.md`, which is completed. Resume it, or re-park it on
    its real blocker.
- [ ] P2 Raise `ss_metric-duration-hint.md` (ss_): the engine declares that a
  metric is a duration. This discharges the law-4 `flightTime` entry in
  `tech-debt.md` and the three lint disables in `capture.ts`.
- [ ] P2 Decide whether review becomes a gate, for example a branch and PR per
  story with `ui-reviewer` in CI. This ties to WI-10. (owner)
- [ ] P3 Hook limits:
  - Use `onFailure: "block"` once Claude Code is 2.1.295 or later. Today a
    hook fails open if `node` can't start.
  - The shell guard is a best-effort parser. It misses recursive commands on a
    parent folder (`rm -rf ~/Source`).
  - The reviewer's own Bash hook doesn't run in `-p` mode or without
    workspace trust.

### WI-8 — Accessibility

- [ ] P1 Change the "Saved" alert in `src/score/PilotPage.tsx` from
  `role="group"` to `role="status"`, so a save is announced.
- [ ] P2 Give each route its own document title. Every page is "SoarScore"
  today.
- [ ] P2 Move focus to the main heading on navigation, or add a route
  announcer.
- [ ] P2 Run axe on every screen in the browser, and fix what it finds. WI-6's
  assertions then keep it fixed.

### WI-9 — Observability

- [ ] P1 Decide on client error reporting. Today, field errors reach the owner
  only by word of mouth.
  - A third-party service would be a second server. Check that against law 2
    and LADR-0001; it may need a LADR of its own.

  (owner)
- [ ] P2 Show the build id (git sha) in the UI, injected by Vite `define`, so a
  report can name the version.
- [ ] P2 Add a health check to `fly.toml`.
- [ ] P2 Add a post-deploy smoke step in CI that fetches `index.html` and
  checks for the new build id.

### WI-10 — Release and deploy

- [ ] P0 Find out whether the last deploy failed.
  - The live `index.html` was last modified on 2026-10-20 at 03:35 UTC.
  - That's older than `ec76e18` (2026-10-21 04:01 UTC), which changed `src/`.
  - Check the Actions run. The `gh` account on this machine
    (`peterglassey-mwnz`) can't see the repo.
- [ ] P1 Decide on a review gate before production. Today every push to
  `main` deploys, with 0 merge commits in the last 61. Options:
  - branch protection with required CI;
  - PRs per story;
  - required reviewers on the WI-2 environment.

  (owner)
- [ ] P2 Deploy the artifact CI tested. `flyctl deploy --remote-only` rebuilds
  the image, so what runs isn't what CI built.
- [ ] P2 Decide how the API drift check gates deploys. Today `api:check`
  failing on engine drift also blocks UI deploys that have nothing to do with
  it. (owner)

### WI-11 — Performance

- [ ] P2 Add a bundle budget to `scripts/check-bundle.mjs`, so the start-up
  chunk can't quietly grow. It is 749 kB (226 kB gzipped) today; `tech-debt.md`
  tracks the size itself.
- [ ] P3 Close the polling fan-outs (WI-4's per-entry reads, and the
  per-task-round reads in `tech-debt.md`) as the engine adds batched reads.
