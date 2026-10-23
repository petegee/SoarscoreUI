// The build id: the git commit a bundle was built from, and when
// (engineering-rigour.md WI-9). vite.config.ts injects it with `define`, the
// person menu shows it, and index.html carries it in
// <meta name="soarscore-build"> for the post-deploy smoke check
// (scripts/smoke-check.mjs).
//
// The commit comes from the first of:
//   1. BUILD_SHA in the environment. Fly's remote Docker build has no .git
//      (.dockerignore), so CI passes it: `flyctl deploy --build-arg
//      BUILD_SHA=…`, and the Dockerfile's ARG makes it an environment variable.
//   2. `git rev-parse HEAD`, for local and CI builds.
//   3. "dev", when neither is there.

import { execFileSync } from 'node:child_process'

const SHA = /^[0-9a-f]{7,40}$/

/** `git rev-parse HEAD` in the working directory; throws without git or a repository. */
export function gitHead() {
  return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
}

/**
 * The commit a build is from: BUILD_SHA, else git, else "dev". A BUILD_SHA
 * that isn't a hex commit id fails the build rather than ship a wrong id.
 */
export function resolveBuildSha(env, git = gitHead) {
  const given = (env.BUILD_SHA ?? '').trim().toLowerCase()
  if (given) {
    if (!SHA.test(given)) throw new Error(`BUILD_SHA '${env.BUILD_SHA}' is not a git commit id`)
    return given
  }
  try {
    const head = git().trim().toLowerCase()
    if (SHA.test(head)) return head
  } catch {
    // No git, or not a repository: fall through.
  }
  return 'dev'
}

/** The build id: the commit, and the build time as an ISO 8601 string. */
export function buildId(env = process.env, { git = gitHead, now = new Date() } = {}) {
  return { sha: resolveBuildSha(env, git), date: now.toISOString() }
}
