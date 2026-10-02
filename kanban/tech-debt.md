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
- [ ] The bundle is 498 kB (148 kB gzipped); about 230 kB of it is
  `@auth0/auth0-spa-js`.
  - It is acceptable for a first load that is then cached for good (hashed
    assets are immutable).
  - Revisit with route-level code splitting once
    `app-shell-and-navigation.md` brings the router and the areas
    (`in-progress/sign-in-and-identity.md`).
