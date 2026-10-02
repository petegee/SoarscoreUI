// Fails the build if development-only code reached a production bundle
// (kanban sign-in-and-identity.md WI-2). The marker is the development token
// source's storage key (src/auth/DevSession.tsx), which nothing else uses.
//
//   node scripts/check-bundle.mjs [dir]    (default: dist)

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const MARKER = 'soarscore-ui:dev-token-source'
const dir = process.argv[2] ?? 'dist'

const files = readdirSync(dir, { recursive: true }).filter((f) => /\.(js|html)$/.test(f))
const leaks = files.filter((f) => readFileSync(join(dir, f), 'utf8').includes(MARKER))

if (files.length === 0) {
  console.error(`check-bundle: no .js or .html files in ${dir}`)
  process.exit(1)
}
if (leaks.length > 0) {
  console.error(`check-bundle: development-only code reached the bundle in ${leaks.join(', ')}`)
  process.exit(1)
}
console.log(`check-bundle: ${files.length} files, no development-only code`)
