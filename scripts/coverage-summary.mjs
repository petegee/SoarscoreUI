// coverage-summary.mjs: the coverage totals as a Markdown table, for CI's job
// summary (engineering-rigour.md WI-6). For information: no threshold.
//
// Usage: node scripts/coverage-summary.mjs [coverage/coverage-summary.json]
//   (written by `npm run test:coverage`; prints to stdout)

import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const METRICS = ['lines', 'statements', 'functions', 'branches']

/** The table for a vitest json-summary report's totals. */
export function summarise(report) {
  const total = report.total
  const rows = METRICS.map((metric) => {
    const { covered, total: count, pct } = total[metric]
    return `| ${metric[0].toUpperCase()}${metric.slice(1)} | ${pct}% | ${covered} / ${count} |`
  })
  return ['## Test coverage', '', '| | Covered | |', '| --- | ---: | ---: |', ...rows, ''].join('\n')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2] ?? 'coverage/coverage-summary.json'
  process.stdout.write(summarise(JSON.parse(fs.readFileSync(file, 'utf8'))) + '\n')
}
