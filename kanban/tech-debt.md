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
