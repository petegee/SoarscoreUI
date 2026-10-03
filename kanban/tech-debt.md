# Tech debt

Residual technical debt identified or intentionally deferred while implementing
a story. See `CLAUDE.md`, "House-keeping".

- [x] Third-party GitHub Actions are not pinned.
  - `superfly/flyctl-actions/setup-flyctl@master` tracks a moving branch, and
    `actions/checkout@v4` / `actions/setup-node@v4` track a major version.
    Both mirror the NdcScore workflow.
  - Pin to a release tag or commit SHA when the workflow next changes
    (`kanban/completed/walking-skeleton.md` WI-3).
  - **Discharged 2026-10-02** (`sign-in-and-identity.md`). Every action is
    pinned to a commit SHA, with its version in a comment:
    - `actions/checkout` v7.0.1;
    - `actions/setup-node` v7.0.0;
    - `setup-flyctl` at a `master` commit. Its latest release, 1.5, still
      runs on the node20 runtime GitHub is retiring.

    Bump them deliberately.
- [ ] The bundle is large for phones.
  - **Sizes** (2026-10-03, after `app-shell-and-navigation.md`): JavaScript
    767 kB (233 kB gzipped) and CSS 234 kB (34 kB gzipped).
  - **By source map:** `@auth0/auth0-react` with its bundled SPA SDK is
    224 kB, `react-dom` 203 kB, `@mantine/core` 126 kB, TanStack Router 63 kB
    and Query 30 kB. The app's own code is 18 kB.
  - **Acceptable for now.** It's a first load, after which hashed assets are
    cached for good. Vite's ">500 kB chunk" warning stays on as the reminder.
  - **Options, roughly by payoff:**
    - lazy routes for each area as it grows (split area code out of the
      start-up chunk). Started by `competition-setup.md`: the organiser's
      screens load on first use, which keeps about 66 kB (22 kB gzipped) out of the
      start-up chunk. `draw-review.md` added its page the same way (47 kB,
      17 kB gzipped), leaving the start-up chunk at 770 kB;
    - Mantine's per-component CSS instead of `styles.css`;
    - a smaller OIDC client in place of the Auth0 SDK. That changes LADR-0001,
      so it needs the owner.
  - First raised by `completed/sign-in-and-identity.md` at 498 kB.
- [ ] The generated ID types have an optional `value`.
  - The engine's OpenAPI document doesn't mark `value` as required on its id
    schemas (`CompetitionId`, `PersonId`, …), so `src/api/schema.d.ts` gives
    `{ value?: string }`. The UI falls back (`competition.id.value ?? ''`)
    where an id must be a string.
  - The engine always sends `value`. If the fallbacks spread, raise an `ss_`
    story asking the engine to mark id `value` as required
    (`app-shell-and-navigation.md`).
