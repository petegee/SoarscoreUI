// coverage-summary.mjs: the coverage totals as a Markdown table.

import { describe, expect, it } from 'vitest'
import { summarise } from './coverage-summary.mjs'

const metric = (covered, total, pct) => ({ covered, total, skipped: 0, pct })

describe('summarise', () => {
  it('tabulates each total with its percentage and counts', () => {
    const report = {
      total: {
        lines: metric(80, 100, 80),
        statements: metric(81, 100, 81),
        functions: metric(9, 10, 90),
        branches: metric(30, 40, 75),
      },
    }
    expect(summarise(report)).toBe(
      [
        '## Test coverage',
        '',
        '| | Covered | |',
        '| --- | ---: | ---: |',
        '| Lines | 80% | 80 / 100 |',
        '| Statements | 81% | 81 / 100 |',
        '| Functions | 90% | 9 / 10 |',
        '| Branches | 75% | 30 / 40 |',
        '',
      ].join('\n'),
    )
  })
})
