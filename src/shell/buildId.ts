// The build this bundle is, so a report from the field can name the version
// (engineering-rigour.md WI-9). vite.config.ts injects the commit and build
// time (scripts/build-id.mjs); the person menu shows them.

export interface BuildId {
  /** The full commit id, or "dev" for a build outside git. */
  sha: string
  /** When it was built, ISO 8601. */
  date: string
}

export const BUILD: BuildId = { sha: __BUILD_SHA__, date: __BUILD_DATE__ }

const DAY_MONTH = new Intl.DateTimeFormat('en-NZ', { day: 'numeric', month: 'short' })

/** "Version abc1234 · 23 Oct": the short commit and the build's local date. */
export function buildLabel({ sha, date }: BuildId): string {
  const built = new Date(date)
  const short = sha.slice(0, 7)
  return Number.isNaN(built.getTime()) ? `Version ${short}` : `Version ${short} · ${DAY_MONTH.format(built)}`
}
