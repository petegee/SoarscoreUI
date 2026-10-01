# Tech debt

Residual technical debt identified or intentionally deferred while implementing
a story. See `CLAUDE.md`, "House-keeping".

- [ ] Third-party GitHub Actions are not pinned.
  - `superfly/flyctl-actions/setup-flyctl@master` tracks a moving branch, and
    `actions/checkout@v4` / `actions/setup-node@v4` track a major version.
    Both mirror the NdcScore workflow.
  - Pin to a release tag or commit SHA when the workflow next changes
    (`kanban/completed/walking-skeleton.md` WI-3).
