// The post-deploy smoke check (engineering-rigour.md WI-9). After
// `flyctl deploy`, CI fetches the live app and fails unless:
//   - it answers 200;
//   - <meta name="soarscore-build"> names the commit just deployed
//     (scripts/build-id.mjs);
//   - the security headers nginx.conf declares are all present.
//
//   node scripts/smoke-check.mjs <url> <commit-sha>
//
// The Machine may be stopped (min_machines_running = 0), so the first request
// may wait for a cold start: every failure is retried with backoff before the
// check gives up.

import { pathToFileURL } from 'node:url'

/** The headers nginx.conf sets on every response (engineering-rigour.md WI-2). */
export const SECURITY_HEADERS = [
  'Content-Security-Policy',
  'Strict-Transport-Security',
  'X-Content-Type-Options',
  'Referrer-Policy',
  'Permissions-Policy',
  'Cross-Origin-Opener-Policy',
]

/** Seconds to wait before each retry: about a minute and a half in all. */
export const BACKOFF = [2, 4, 8, 16, 30, 30]

/** The commit in index.html's <meta name="soarscore-build">, or null. */
export function servedBuild(html) {
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (!/\bname=["']soarscore-build["']/i.test(tag)) continue
    return /\bcontent=["']([^"']*)["']/i.exec(tag)?.[1] ?? null
  }
  return null
}

/** What is wrong with one response, as sentences; empty when it passes. */
export function problems({ status, headers, body }, sha) {
  if (status !== 200) return [`answered ${status}, not 200`]
  const found = []
  const served = servedBuild(body)
  if (served === null) found.push('index.html has no <meta name="soarscore-build">')
  else if (served.toLowerCase() !== sha.toLowerCase()) found.push(`serves build ${served}, not ${sha}`)
  const missing = SECURITY_HEADERS.filter((name) => !headers.get(name)?.trim())
  if (missing.length > 0) found.push(`lacks ${missing.join(', ')}`)
  return found
}

/**
 * Fetches `url` until it passes, retrying after each wait in `backoff`.
 * Returns the last attempt's problems: empty when it passed.
 */
export async function smokeCheck(
  url,
  sha,
  { fetch = globalThis.fetch, sleep = defaultSleep, backoff = BACKOFF, log = () => {} } = {},
) {
  let found = []
  for (let attempt = 0; attempt <= backoff.length; attempt++) {
    if (attempt > 0) {
      log(`Attempt ${attempt} failed: ${found.join('; ')}. Retrying in ${backoff[attempt - 1]} s.`)
      await sleep(backoff[attempt - 1] * 1000)
    }
    try {
      const response = await fetch(url, { cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(30_000) })
      found = problems({ status: response.status, headers: response.headers, body: await response.text() }, sha)
    } catch (error) {
      found = [`couldn't be fetched (${error.message})`]
    }
    if (found.length === 0) return []
  }
  return found
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function main() {
  const [url, sha] = process.argv.slice(2)
  if (!url || !/^[0-9a-f]{7,40}$/i.test(sha ?? '')) {
    console.error('usage: smoke-check.mjs <url> <commit-sha>')
    process.exit(1)
  }
  const found = await smokeCheck(url, sha, { log: (line) => console.log(line) })
  if (found.length > 0) {
    // A GitHub Actions error annotation, and plain text for anywhere else.
    console.error(`::error title=Smoke check failed::${url} ${found.join('; ')}.`)
    process.exit(1)
  }
  console.log(`smoke-check: ${url} serves build ${sha} with its security headers.`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
