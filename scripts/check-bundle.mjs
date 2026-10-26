// Checks the production bundle after `vite build`; fails the build on either:
//
// - development-only code in dist (sign-in-and-identity.md WI-2). The marker is
//   the development token source's storage key (src/auth/DevSession.tsx),
//   which nothing else uses.
// - first-load JavaScript over budget (engineering-rigour.md WI-11): every
//   chunk index.html loads or preloads, gzipped, added up. Lazy pages don't
//   count. Raise BUDGET_KB only on purpose, and say why in the commit; the
//   size itself is tracked in kanban/tech-debt.md ("The bundle is large for
//   phones").
//
//   node scripts/check-bundle.mjs [dir]    (default: dist)

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'

export const MARKER = 'soarscore-ui:dev-token-source'

/** First-load JavaScript, gzipped, in kB (1000 bytes, as Vite reports). 257 kB on 2026-10-26. */
export const BUDGET_KB = 285

/** The files under dir (relative paths) whose text contains the development marker. */
export function findLeaks(dir) {
  const files = readdirSync(dir, { recursive: true }).filter((f) => /\.(js|html)$/.test(f))
  if (files.length === 0) throw new Error(`no .js or .html files in ${dir}`)
  return { files, leaks: files.filter((f) => readFileSync(join(dir, f), 'utf8').includes(MARKER)) }
}

/** The JavaScript chunks index.html loads at start-up: its module scripts and modulepreloads. */
export function firstLoadChunks(html) {
  const chunks = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="\/([^"]+\.js)"/g)].map((m) => m[1])
  return [...new Set(chunks)]
}

/** Each chunk's gzipped size and the total, against the budget. */
export function measure(chunks, read, budgetKb = BUDGET_KB) {
  const sizes = chunks.map((chunk) => ({ chunk, kb: gzipSync(read(chunk)).length / 1000 }))
  const totalKb = sizes.reduce((sum, s) => sum + s.kb, 0)
  return { sizes, totalKb, budgetKb, over: totalKb > budgetKb }
}

function main() {
  const dir = process.argv[2] ?? 'dist'
  try {
    const { files, leaks } = findLeaks(dir)
    if (leaks.length > 0) throw new Error(`development-only code reached the bundle in ${leaks.join(', ')}`)

    const chunks = firstLoadChunks(readFileSync(join(dir, 'index.html'), 'utf8'))
    if (chunks.length === 0) throw new Error('index.html loads no JavaScript chunk')
    const { sizes, totalKb, budgetKb, over } = measure(chunks, (chunk) => readFileSync(join(dir, chunk)))

    for (const { chunk, kb } of sizes) console.log(`check-bundle: ${chunk} ${kb.toFixed(1)} kB gzipped`)
    const summary = `first-load JavaScript ${totalKb.toFixed(1)} kB gzipped, budget ${budgetKb} kB`
    if (over) throw new Error(`${summary}. Make the new code lazy, or raise BUDGET_KB on purpose.`)
    console.log(`check-bundle: ${files.length} files, no development-only code; ${summary}`)
  } catch (error) {
    console.error(`check-bundle: ${error.message}`)
    process.exit(1)
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()
