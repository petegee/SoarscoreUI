import { describe, expect, it } from 'vitest'
import { BUILD, buildLabel } from './buildId'

describe('buildLabel', () => {
  it('names the short commit and the day it was built', () => {
    // Midday local time: the date shown is the browser's own.
    const date = new Date(2026, 9, 23, 12).toISOString()
    expect(buildLabel({ sha: '4b3105e0123456789abcdef0123456789abcdef0', date })).toBe(
      'Version 4b3105e · 23 Oct',
    )
  })

  it('says "dev" for a build outside git', () => {
    expect(buildLabel({ sha: 'dev', date: new Date(2026, 0, 5, 12).toISOString() })).toBe('Version dev · 5 Jan')
  })

  it('leaves out a date it cannot read', () => {
    expect(buildLabel({ sha: 'abcdef1', date: 'yesterday' })).toBe('Version abcdef1')
  })

  it('is injected at build time', () => {
    expect(BUILD.sha).toMatch(/^([0-9a-f]{7,40}|dev)$/)
    expect(Number.isNaN(new Date(BUILD.date).getTime())).toBe(false)
  })
})
