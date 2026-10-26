// check-bundle.mjs: no development-only code, and first-load JavaScript within budget.

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { BUDGET_KB, MARKER, findLeaks, firstLoadChunks, measure } from './check-bundle.mjs'

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'check-bundle.mjs')

const HTML = `<!doctype html><html><head>
  <script type="module" crossorigin src="/assets/index-abc.js"></script>
  <link rel="modulepreload" crossorigin href="/assets/notices-def.js">
  <link rel="stylesheet" crossorigin href="/assets/index-ghi.css">
  <link rel="icon" href="/favicon.svg" />
</head><body><div id="root"></div></body></html>`

/** A dist directory holding index.html and the given chunks. */
function dist(chunks, html = HTML) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-bundle-'))
  fs.mkdirSync(path.join(dir, 'assets'))
  fs.writeFileSync(path.join(dir, 'index.html'), html)
  for (const [name, text] of Object.entries(chunks)) fs.writeFileSync(path.join(dir, 'assets', name), text)
  return dir
}

const run = (dir) => spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' })

/** Text that gzips to roughly `kb` kB: random hex barely compresses. */
const incompressible = (kb) => {
  let text = ''
  while (text.length < kb * 2000) text += Math.random().toString(16).slice(2)
  return text
}

describe('firstLoadChunks', () => {
  it('finds the module script and the modulepreloads, not CSS or icons', () => {
    expect(firstLoadChunks(HTML)).toEqual(['assets/index-abc.js', 'assets/notices-def.js'])
  })

  it('names a chunk once', () => {
    expect(firstLoadChunks(`${HTML}<link rel="modulepreload" href="/assets/notices-def.js">`)).toHaveLength(2)
  })
})

describe('measure', () => {
  it('adds up the gzipped sizes against the budget', () => {
    const result = measure(['a.js', 'b.js'], () => Buffer.from('x'.repeat(10_000)), 1)
    expect(result.sizes.map((s) => s.chunk)).toEqual(['a.js', 'b.js'])
    expect(result.totalKb).toBeCloseTo(result.sizes[0].kb + result.sizes[1].kb)
    expect(result.over).toBe(false)
  })

  it('is over budget when the total is', () => {
    expect(measure(['a.js'], () => Buffer.from(incompressible(3)), 2).over).toBe(true)
  })

  it('defaults to the committed budget', () => {
    expect(measure([], () => Buffer.alloc(0)).budgetKb).toBe(BUDGET_KB)
  })
})

describe('findLeaks', () => {
  it('finds the development marker in a chunk', () => {
    const dir = dist({ 'index-abc.js': `const k = '${MARKER}'`, 'notices-def.js': '' })
    expect(findLeaks(dir).leaks).toEqual([path.join('assets', 'index-abc.js')])
  })
})

describe('check-bundle as a command', () => {
  it('passes a small clean bundle and reports its size', () => {
    const result = run(dist({ 'index-abc.js': 'console.log(1)', 'notices-def.js': 'export {}' }))
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('first-load JavaScript')
    expect(result.stdout).toContain(`budget ${BUDGET_KB} kB`)
  })

  it('fails on development-only code', () => {
    const result = run(dist({ 'index-abc.js': `'${MARKER}'`, 'notices-def.js': '' }))
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('development-only code reached the bundle')
  })

  it('fails when first-load JavaScript is over budget', () => {
    const result = run(dist({ 'index-abc.js': incompressible(BUDGET_KB + 10), 'notices-def.js': '' }))
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(`budget ${BUDGET_KB} kB`)
    expect(result.stderr).toContain('raise BUDGET_KB on purpose')
  })

  it('ignores a lazy chunk index.html never loads', () => {
    const result = run(
      dist({ 'index-abc.js': 'x', 'notices-def.js': '', 'BigLazyPage-zzz.js': incompressible(BUDGET_KB + 10) }),
    )
    expect(result.status).toBe(0)
  })
})
