# Story — Engineering rigour (whole app)

**Status:** Complete, built 2026-11-17 (standing review, 2026-10-22 to
2026-11-17; WI-1 to WI-11 done except the two P3 items handed to
`tech-debt.md`) · **Raised:** 2026-10-22 (owner-requested review of the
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
  - end-to-end tests: `e2e-against-the-real-engine.md`;
  - locale: `internationalisation.md`;
  - bundle size: `tech-debt.md`, "The bundle is large for phones".
- **New scope found while doing an item** becomes its own story, as usual.
- **Anything under `docs/` needs the owner's OK first** (CLAUDE.md
  "House-keeping").

**End-to-end:** none new — this is a standing hardening story, and the one WI
that needed a journey (`e2e-against-the-real-engine.md`, WI-6) is its own
completed story. `npm run e2e` was run at closure because the story touched
screens the journeys drive.

## Plan

### WI-1 — Usability

- [x] P1 Do the owed 375 px checks on `draw-group-size.md`,
  `class-parameters-and-instruments.md` and
  `competition-event-history.md`, and record each check in its
  story.
  - **Done 2026-10-23** against the local engine, each recorded under its
    story's Verification. The parameters check found a stale tape draft after
    Save, fixed with a test.
- [x] P2 Replace the flag metric's three-state checkbox. Today it cycles
  not recorded → yes → no (`src/score/CaptureForm.tsx`, the flag control).
  - Use a three-option control: not recorded, yes, no.
  - It should read at a glance and announce its state properly.
  - **Done 2026-10-23** (`ca6f8aa`, `f40ce3f`): a SegmentedControl radiogroup
    named by the metric's label, the choice filled in the primary colour;
    each choice's wire body is pinned by test, and a correction offers only
    yes and no.
- [x] P2 Touch targets. Review the 63 `size="xs"` uses, and bring the buttons
  a scorer taps outdoors (Discard, Correct it, and the like) to about 44 px.
  - **Done 2026-10-23** (`da61c3f`, `c7fe9a9`, `17b4c04`): one
    `@media (pointer: coarse)` rule in `src/index.css` makes buttons, inputs,
    flag choices and menu items at least 44 px (buttons 44 px wide too);
    desktop keeps Mantine's sizes. Checkboxes, radios and switches are in
    `tech-debt.md`.
- [x] P2 Make the capture form a real `<form>`, so the phone keyboard's Go key
  saves it.
  - **Done 2026-10-23** (`5201ed0`, `17b4c04`): capture and correction both;
    a ref guard stops a double submit, and a flight number, a time's minutes
    and a correction's value say Next and move on.
- [x] P2 Show each validation problem against its own field, not only in the
  single alert.
  - **Done 2026-10-23** (`bc22abc`, `17b4c04`): Mantine's `error` per field
    (flags by hand), focus to the first marked field that says why, and a
    "Not sent" summary that keeps the problems tied to no field.
- [x] P3 Dark mode: `.person-pick:hover` (`src/index.css`) uses
  `--mantine-color-gray-0` under `defaultColorScheme="auto"`. Check it in dark
  mode.
  - **Done 2026-10-23** (`1705f01`): `--mantine-color-default-hover`, checked
    in dark in the browser; the field-error red now passes 4.5:1 in both
    schemes (`f40ce3f`).
- 375 px check of WI-1, 2026-10-23, local engine, light and dark: the capture
  form with flags and errors, the correction form with errors, and a row
  confirm (Organise, Competitors, Withdraw). No sideways scroll; under touch
  emulation every control measured 44 px. Recorded one capture: "Start height
  recorded" yes on Pete, flight 1, round 1, in "Test NDC ALES 200".

### WI-2 — Security

Built 2026-10-22, each step checked by `ui-reviewer` and its findings fixed.

- [x] P0 Add a CSP and security headers in `nginx.conf`.
  - Every response now carries all six headers: CSP, HSTS,
    `X-Content-Type-Options`, `Referrer-Policy: same-origin`,
    `Permissions-Policy` and `Cross-Origin-Opener-Policy`. They are declared
    once, at server level, with `add_header_inherit merge` (nginx 1.29.3+).
  - The CSP adds only what the app needs:
    - `style-src 'unsafe-inline'`, because Mantine injects style elements;
    - `worker-src`/`child-src blob:`, for auth0-spa-js's refresh-token
      worker;
    - `connect-src`, for the engine and Auth0.
  - No `frame-src`: there is no iframe fallback.
  - `nginx.conf` is a template. `scripts/render-nginx-conf.mjs` fills in the
    origins from the same `fly.toml` build args as the bundle, and has tests.
  - Checked locally in Docker: `curl -I` on every path type, and a clean
    console on the signed-out landing.
- [x] P0 Check the CSP in production. After the deploy, run `curl -I` on
  https://soarscore-ui.fly.dev, then sign in, record a capture, open Results
  and reload a signed-in tab with the console open. This covers the parts a
  local run can't reach:
  - the Auth0 `/oauth/token` exchange and its refresh calls from the blob
    worker;
  - the engine's reads and commands, with CORS preflights;
  - the round trip to Auth0 and logout under COOP.

  If the Auth0 trip breaks, relax `Referrer-Policy` to
  `strict-origin-when-cross-origin`. (owner, needs a real sign-in)
  - **Checked 2026-10-23 by the owner** in Firefox and Chrome: sign-in,
    capture, Results and reload. The headers arrived as built, and the app
    raised no CSP violation. The only reports came from browser extensions:
    - an injected inline script in Firefox;
    - an `eval` probe in Chrome, from a wallet extension's `contentscript.js`.

    No `eval` or `Function(` appears in any built chunk, so
    `'unsafe-eval'` and extension hashes stay out of the policy.
- [x] P0 Add `permissions: contents: read` to
  `.github/workflows/build-and-test.yml`.
- [x] P1 GitHub Environment for the deploy: **deferred 2026-10-23** (owner).
  There is one environment for now. See `deferred-decisions.md`, "One
  environment, no deploy formality".
- [x] P2 Dependabot (`.github/dependabot.yml`) covers npm (minor and patch
  grouped), GitHub Actions and Docker.
  - Every update waits 7 days after release.
  - `setup-flyctl` stays pinned to its master commit, and Node majors move by
    hand.
  - Both base images are pinned by digest.
- [x] P2 nginx runs unprivileged, as uid 101, on
  `nginxinc/nginx-unprivileged:1.29-alpine`.
- [x] P2 Capture drafts are cleared at sign-out and expire after 7 days.
  - **Ownership:** each draft belongs to the person who typed it
    (`src/drafts/store.ts`) and is never shown to anyone else. A pre-change,
    unowned draft goes to the first person who signs in.
  - **Sign-out:** the person menu warns with a count before clearing. Signing
    out from a failed sign-in keeps drafts. A save still in flight can't
    write a draft back after sign-out.
  - **Expiry:** a draft is discarded 7 days after it was last saved. The save
    journal lives inside the draft, so it goes with it. The one case lost: a
    retry after sign-out, of a value the engine stored rounded, now shows
    "already recorded" with a correction offered, instead of being adopted.
  - **Tests:** in `draft.test.ts`, `score.test.tsx` and `App.test.tsx`.
- [x] P2 Auth0 configuration as code: **deferred 2026-10-23** (owner), for
  the same reason (`deferred-decisions.md`).

### WI-3 — Maintainability

- [x] P1 Fix the stale kanban citations. 58 of about 80 citations in `src/`
  name a lane that the story has since left (`git mv` breaks them).
  - Decide whether to cite by filename alone. That changes CLAUDE.md "Working
    the board" step 1 and `.claude/skills/kanban/`. (owner)
  - Then rewrite the citations.
  - Add a CI check, a script in `scripts/`, that every cited story exists.
  - **Done 2026-10-23** (`77d1d07`): cite by filename (owner), rule and
    citations rewritten; `scripts/check-kanban-citations.mjs` runs in `npm test`.
- [x] P1 Fix the documentation drift (`docs/`, so owner OK first). **Done
  2026-10-23** (`1419897`): §10 and LADR-0001 now describe the fake engine,
  §8 lists the law lint rules, and the docs cite stories by filename.
  - `docs/architecture.md` §10 and LADR-0001 say the tests use MSW. They
    inject `fetch` into the real client and use `FakeEngine`.
  - Architecture §8 says the law-3 lint covers only `src/results/`. It now
    also covers `src/score/EntryOutcome.tsx`, and §8 doesn't mention the law-4,
    fetch and storage rules.
- [x] P2 Consolidate the query options: one `queryOptions` per engine read,
  with a single key factory.
  - Remove the inline keys, such as `['competition', id]` and
    `['competition-event-log', id, true]` in `src/results/queries.ts`.
  - Results imports `organise/queries` and `score/capture`, and Score imports
    `organise/queries`. Move what they share somewhere common, then add a lint
    rule for import boundaries between the areas.
  - **Done 2026-10-23** (`4fdbbe8`): `src/common/queries.ts`, shared code in
    `src/common/`, area import boundaries in `eslint.config.js`.
- [x] P2 Split `src/score/capture.ts` (about 810 lines) into four parts:
  - the save composite and journal;
  - parsing what is typed;
  - display formatting;
  - the helpers Results uses.
  - **Done 2026-10-23** (`3bb43f8`, with `4fdbbe8`): `score/capture.ts`,
    `score/typed.ts`, `common/metricDisplay.ts`, `common/resultMetrics.ts`.
- [x] P2 `src/score/PilotPage.tsx`:
  - Pull the six-branch refusal ternary into a pure, tested function.
  - Reduce `PilotLoaded`'s 11 props.
  - **Done 2026-10-23** (`44b49c9`): `captureRefusal` in `score/status.ts`,
    tested; `PilotLoaded` takes 5 props.
- [x] P2 Build the inline confirm step for commands once, as a shared
  component. It is rebuilt in six components today.
  - **Done 2026-10-23** (`a066827`): `src/shell/InlineConfirm.tsx`, used by
    all six. Its dropped focus (unchanged) is in `tech-debt.md`.
- [x] P2 Raise `ss_required-id-values.md` (ss_). There are now 46
  `value ?? ''` fallbacks outside tests, which is the trigger in `tech-debt.md`
  ("The generated ID types have an optional `value`").
  - **Raised 2026-10-23** (`fb8c48e`) as `ss_required-id-values.md`, linked
    from the tech-debt entry. Review fixes: `ce1d05f`.
- [x] P2 Add a formatter: **Prettier** (owner, 2026-10-23), plus
  `.editorconfig`.
  - Reformat in one commit of its own, and list that commit in
    `.git-blame-ignore-revs`.
  - Check it with `format:check` in CI and in the pre-push gate.
  - **Done 2026-10-23** (`c3f09a7`, reformat `f69fdc2`, `a01421b`, `5b564e4`):
    Prettier 3.9.9 at the code's own style (no semicolons, single quotes,
    width 120); Markdown and generated files left alone.

### WI-4 — React

- [x] P1 Add error boundaries:
  - a router `defaultErrorComponent` (`src/router.tsx`);
  - one above the router (`src/main.tsx`), so a render error shows a way back
    instead of a blank page.

  Test both.
  - **Done 2026-10-23** (`959f7cc`, Try again `171b1e0`):
    `src/shell/ErrorFallback.tsx`, both levels tested.
- [x] P1 Set one retry default on the `QueryClient` (`src/main.tsx`), with no
  retry on a 4xx refusal (`retryUnlessRefused`, `src/results/queries.ts`).
  - Organise and Score now use TanStack Query's default of three retries with
    backoff, so a refusal takes about 7 s to show.
  - Drop the per-query overrides the default makes redundant.
  - **Done 2026-10-23** (`fa4b1e4`): `src/common/retry.ts`, two retries for
    unreachable or 5xx only; the session reads keep their own rule.
- [x] P2 Batch the per-entry polling. `src/score/TaskRoundPage.tsx`
  (`useEntryViews`) reads `/entry` for every entry every 15 s, about
  80 reads a minute per phone for 20 pilots. Raise an `ss_` story for a batched
  read before a large event, and record it beside the existing
  "One recording read per task-round" entry in `tech-debt.md`. (ss_)
  - **Raised 2026-10-23** (`626e5bc`) as `ss_batched-entry-read.md`, with
    its tech-debt entry.

### WI-5 — TypeScript

- [x] P2 Turn on `noUncheckedIndexedAccess`. It raised 142 errors, 25 of them
  outside tests.
  - **Done 2026-10-23** (`c23e66b`): 146 errors (25 outside tests) fixed by
    narrowing, with no `!`; tests use `src/test/must.ts`.
- [x] P2 Turn on type-aware linting:
  - use `recommendedTypeChecked`;
  - add `no-unnecessary-condition`, `switch-exhaustiveness-check`,
    `no-deprecated` and `no-non-null-assertion` outside tests;
  - leave the style rules off (`no-confusing-void-expression`,
    `restrict-template-expressions`).

  The full `strictTypeChecked` set flagged 253 issues outside tests, 90 of
  them unsafe `any` flows.
  - **Done 2026-10-23** (`5f692d7`): 84 findings fixed with no disables; lint
    takes about 9.5 s, up from 4.5 s.
- [x] P3 Remove the casts:
  - Check `src/score/draft.ts`'s parsed shape properly instead of
    `JSON.parse(text) as Draft`.
  - Remove the internal `as never` casts in `src/api/client.ts` if a typed
    signature allows it.
  - **Done 2026-10-23** (`dad77b0`): drafts were already narrowed by checks
    (WI-2, now `src/drafts/store.ts`); the client keeps one commented cast,
    at openapi-fetch's boundary.
- [x] P3 Decide on `exactOptionalPropertyTypes`, which raised 49 errors and is
  noisy against the generated schema. If not now, record it in
  `deferred-decisions.md`.
  - **Decided 2026-10-23** (`38a6c83`): not now (60 errors, 35 outside
    tests); recorded in `deferred-decisions.md`.
- [ ] P3 Try TypeScript 7 once `typescript-eslint` supports it.
  - Still waiting (2026-10-23): `typescript-eslint` 8.72.0 (and canary
    8.72.1-alpha.8) needs `typescript >=4.8.4 <6.1.0`; TypeScript 7.0.2 is
    out.
  - **Handed to `tech-debt.md` 2026-11-17** on closure; revisit there when
    `typescript-eslint` accepts TypeScript 7.

### WI-6 — Testing

- [x] P1 Type `src/test/fakeEngine.ts` (1,758 lines) against
  `src/api/schema.d.ts`, so a change in the engine breaks `tsc`. Today it uses
  the generated types nowhere.
  - **Done 2026-10-23** (`b5b9fcd`): every answer, record, query and body is
    schema-typed; the typing exposed fields the fake left out and an
    `open-flight` sequence it wrongly required, all fixed.
- [x] P1 Pull `e2e-against-the-real-engine.md`, which has waited since
  2026-10-02. It has its own plan.
  - Still open (2026-10-23): it is its own story, `e2e-against-the-real-engine.md`.
  - **Started 2026-10-27** against engine `master` HEAD (owner's decision):
    the harness, the sign-in slice and the CI job are in; further journeys
    are that story's WI-4.
  - **Done 2026-10-27**: the story is complete, with a competition-day
    journey (setup, draw, capture, refusal, standings) as WI-4.
- [x] P1 Add unit and property tests (fast-check) for `src/score/capture.ts`
  and `src/score/typed.ts`:
  - the save journal and the adoption of a replayed save;
  - duration parsing, including the round trip `parse(format(x)) === x`.
  - **Done 2026-10-23** (`f782499`, `cc24383`): the properties found two
    `toDuration` bugs (hex and exponents read as times; "1:11.165" sent as
    71.16499999999999), both fixed with regression tests.
- [x] P2 Add a coverage report (vitest v8) to CI, for information only and
  with no threshold at first.
  - **Done 2026-10-23** (`579b2c3`): `npm run test:coverage` in CI, totals in
    the job summary; `npm test` unchanged.
- [x] P2 Add accessibility assertions (vitest-axe) on the key screens: sign-in
  landing, Score pilot page, Results standings, draw review.
  - **Done 2026-10-23** (`6bf1a5a`) with `axe-core` directly (vitest-axe has
    only pre-releases), in the real theme, contrast off in jsdom.
- [x] P3 Stub `window.scrollTo` in `src/test/setup.ts`. The router's scroll
  restoration logs "Not implemented" across the run.
  - **Done 2026-10-23** (`63186f0`).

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
  - law 3 extended to `src/score/EntryOutcome.tsx`;
  - `fetch` and `openapi-fetch` only in `src/api/`;
  - browser storage only in drafts and sign-in.
- [x] **The `ui-review` skill and `ui-reviewer` agent:** a read-only reviewer
  with a checklist built from the laws plus the React, TypeScript, testing,
  accessibility and security rules.
- [x] **The `kanban` skill**, and a "Definition of done" in CLAUDE.md.

Still open:

- [x] P1 Run `ui-reviewer` over the three in-progress stories marked "built
  and verified, awaiting review":
  - `draw-group-size.md`;
  - `competition-event-history.md`;
  - `scoring-teams.md`.

  Fix or record what it finds, then complete each with the owner's sign-off.
  - **Done 2026-10-23.** Each story has a "Review" section and a 375 px check.
    The two P1s (draw preview past the field under an advisory minimum; the
    flip offered on a withdrawn team member) are fixed with tests. All three
    await the owner's sign-off to move to `completed/`.
- [x] P1 Tidy the in-progress lane, which holds five stories against the
  keep-it-thin rule:
  - `competitions-paging-and-filtering.md` says "Completed" but is still in
    `in-progress/`.
  - `class-parameters-and-instruments.md` says it is parked on
    `ss_seed-tapes-read.md`, which is completed. Resume it, or re-park it on
    its real blocker.
  - **Done 2026-10-23.** Paging: reviewed, two missing tests added, status
    set to ready to complete on the owner's sign-off. Parameters: nothing
    blocks it; both halves are built and browser-checked, and the story says
    what is left (a review and two deferrals to record).
- [x] P2 Raise `ss_metric-duration-hint.md` (ss_): the engine declares that a
  metric is a duration. This discharges the law-4 `flightTime` entry in
  `tech-debt.md` and the three lint disables in `capture.ts`.
  - **Raised 2026-10-23** as `ss_metric-duration-hint.md`, linked
    from the tech-debt entry.
- [x] P2 Decide whether review becomes a gate, for example a branch and PR per
  story with `ui-reviewer` in CI. This ties to WI-10. (owner)
  - **Deferred 2026-10-23** (owner, WI-10): see `deferred-decisions.md`,
    "One environment, no deploy formality".
- [x] P3 Hook limits:
  - Use `onFailure: "block"` once Claude Code is 2.1.295 or later. Today a
    hook fails open if `node` can't start.
  - The shell guard is a best-effort parser. It misses recursive commands on a
    parent folder (`rm -rf ~/Source`).
  - The reviewer's own Bash hook doesn't run in `-p` mode or without
    workspace trust.
  - **Moved to `tech-debt.md` 2026-10-23** ("The agent hooks have three known
    limits"): Claude Code here is 2.1.278, older than the 2.1.295 that
    `onFailure: "block"` needs.

### WI-8 — Accessibility

- [x] P1 Change the "Saved" alert in `src/score/PilotPage.tsx` from
  `role="group"` to `role="status"`, so a save is announced.
  - **Done 2026-10-23** (`3c3f99a`), with "Corrected" and "Already
    recorded". A phone screen-reader check is owed (`tech-debt.md`).
- [x] P2 Give each route its own document title. Every page is "SoarScore"
  today.
  - **Done 2026-10-23** (`7d454a0`): `src/shell/pageTitle.ts`, a hook, since
    titles need query data the router's `head()` can't see.
- [x] P2 Move focus to the main heading on navigation, or add a route
  announcer.
  - **Done 2026-10-23** (`d88512e`, fix `171b1e0`): a polite announcer in
    the shell reads the new title; focus isn't moved, and the first load
    says nothing.
- [x] P2 Run axe on every screen in the browser, and fix what it finds. WI-6's
  assertions then keep it fixed.
  - **Done 2026-10-23** (`6cef8e3`) against the local engine, both colour
    schemes, every route and five of the six InlineConfirm steps (no
    protection group exists locally). Every serious finding was contrast,
    fixed in `src/theme.ts`; the one moderate (no main landmark on sign-in)
    is fixed. 375 px checked on each, no sideways scroll. `axe-core` is a
    devDependency, unused until WI-6.

### WI-9 — Observability

- [x] P1 Decide on client error reporting: **none for now** (owner,
  2026-10-23). Law 2 stays as it is, and field errors come by word of mouth,
  naming the build id. See `deferred-decisions.md`, "No client error
  reporting".
- [x] P2 Show the build id (git sha and date) in the UI, injected by Vite
  `define`, so a report can name the version. Owner, 2026-10-23: put it in the
  person menu, as a small "Version abc1234 · 23 Oct" line.
  - **Done 2026-10-23** (`96eb5a9`, `3accd58`): `scripts/build-id.mjs`
    (BUILD_SHA, else git, else "dev"), also in `<meta name="soarscore-build">`;
    375 px checked.
- [x] P2 Add a health check to `fly.toml`.
  - **Done 2026-10-23** (`f3cc367`): GET `/`, 10 s grace, 30 s interval, 5 s
    timeout; not yet seen on Fly (`fly checks list` after the next deploy).
- [x] P2 Add a post-deploy smoke step in CI that fetches `index.html` and
  checks for the new build id.
  Owner, 2026-10-23: do both this and the health check.
  - **Done 2026-10-23** (`62209f3`, `3accd58`): `scripts/smoke-check.mjs`
    checks the build id and nginx.conf's six security headers, with backoff;
    first real run is the next deploy.

### WI-10 — Release and deploy

Closed 2026-10-23 (owner).

- [x] P0 Find out whether the last deploy failed. The live `index.html` was
  older than `ec76e18`, which changed `src/`.
  - **Pipeline:** it works. All three pushes on 2026-10-22 and 2026-10-23
    deployed, and the new headers were seen live.
  - **Likely cause:** the deployed engine had added two reads, so `api:check`
    failed and the deploy job never ran. The UI's types were regenerated in
    `66cd44b`.
  - **Not confirmed:** this machine's `gh` account can't see the Actions
    history.
- [x] P1 Review gate before production: **deferred 2026-10-23** (owner). For
  now, review is `ui-reviewer` (CLAUDE.md "Definition of done") plus the
  pre-push gate. See `deferred-decisions.md`, "One environment, no deploy
  formality".
- [x] P2 Deploy the artifact CI tested: **deferred 2026-10-23** (owner), for
  the same reason (`deferred-decisions.md`).
- [x] P2 How the API drift check gates deploys: **decided 2026-10-23**
  (owner). It stays blocking: the UI doesn't ship against an engine contract
  it hasn't seen.
  - When `api:check` fails, run `npm run api:generate`, fix what `tsc`
    flags, and commit.
  - The daily scheduled run raises drift while the UI is idle, so keep
    GitHub's failed-run emails on.

### WI-11 — Performance

- [x] P2 Add a bundle budget to `scripts/check-bundle.mjs`, so the start-up
  chunk can't quietly grow. It is 749 kB (226 kB gzipped) today; `tech-debt.md`
  tracks the size itself.
  - **Done 2026-10-26.** `npm run build` fails when the first-load JavaScript
    (every chunk `index.html` loads or preloads, gzipped, added up) passes
    `BUDGET_KB`, which is 285 kB. Today it is 257.4 kB. The build prints each
    chunk's size, and the script has tests (`check-bundle.test.mjs`).
- [ ] P3 Close the polling fan-outs (WI-4's per-entry reads, and the
  per-task-round reads in `tech-debt.md`) as the engine adds batched reads.
  - Waits on `ss_batched-entry-read.md`, and on a competition-wide recording
    read (`ss_competition-recording-read.md`, raised 2026-10-27; `tech-debt.md`,
    "One recording read per task-round").
  - **Per-entry reads done 2026-10-27** (`ss_batched-entry-read.md`): the
    Score task-round page and the detailed results view read
    `/task-round-entries`. The recording reads still wait.
  - **Handed to `tech-debt.md` 2026-11-17** on closure: "One recording read per
    task-round" (and the newer Results round-column reads) stay open there
    until `ss_competition-recording-read.md` lands.

## Review

Each WI was reviewed as it landed (`ui-reviewer`, as recorded under WI-2, WI-3,
WI-6, WI-7, WI-8 and WI-9). Its findings were fixed in code or entered in
`tech-debt.md`, which still carries the ones not taken up. Closure adds no
code, so there is no new diff to review.

## Verification

- **Gates:** `npm run lint`, `npm run format:check`, `npm run build`, `npm test`
  (933/933) and `npm run e2e` (16/16, phone and desktop) were green on the tree
  at closure. `api:check` was not needed: the engine contract did not change.
- **Viewports:** WI-1 and WI-8 checked every route at 375 px against the local
  engine, in both colour schemes, with no sideways scroll. Organiser and
  Contest Director screens were also checked around 1280 px by the stories
  that touched them (`per-round-parameters.md`,
  `results-standings-round-scores.md`).
- **Inventories:** every debt this story discharged is ticked in
  `tech-debt.md` with a dated note; the two open P3 items are now standing
  entries there. Its "not now" decisions are already in
  `deferred-decisions.md` ("One environment, no deploy formality", "No client
  error reporting", "No bypass of the e2e gate on deploys", "No
  `exactOptionalPropertyTypes`"); none has been taken up, so none was removed.
