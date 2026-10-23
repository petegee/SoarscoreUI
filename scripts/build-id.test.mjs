// build-id.mjs: which commit a build names, and when.

import { describe, expect, it } from 'vitest'
import { buildId, resolveBuildSha } from './build-id.mjs'

const FULL = '4b3105e0123456789abcdef0123456789abcdef0'
const git = () => `${FULL}\n`
const noGit = () => {
  throw new Error('spawn git ENOENT')
}

describe('resolveBuildSha', () => {
  it('takes BUILD_SHA first, over git', () => {
    expect(resolveBuildSha({ BUILD_SHA: 'abcdef1234567' }, git)).toBe('abcdef1234567')
  })

  it('accepts a short or upper-case BUILD_SHA, as lower case', () => {
    expect(resolveBuildSha({ BUILD_SHA: ' ABCDEF1 ' }, noGit)).toBe('abcdef1')
  })

  it('falls back to git when BUILD_SHA is unset or empty', () => {
    expect(resolveBuildSha({}, git)).toBe(FULL)
    expect(resolveBuildSha({ BUILD_SHA: '' }, git)).toBe(FULL)
  })

  it('falls back to "dev" without git', () => {
    expect(resolveBuildSha({}, noGit)).toBe('dev')
  })

  it('falls back to "dev" when git answers something else', () => {
    expect(resolveBuildSha({}, () => 'fatal: not a git repository')).toBe('dev')
  })

  it.each(['main', 'abc', '${{ github.sha }}', 'abcdefg1234567'])('refuses a BUILD_SHA of %j', (sha) => {
    expect(() => resolveBuildSha({ BUILD_SHA: sha }, git)).toThrow(/not a git commit id/)
  })
})

describe('buildId', () => {
  it('pairs the commit with the build time', () => {
    const now = new Date('2026-10-23T04:05:06.000Z')
    expect(buildId({ BUILD_SHA: FULL }, { git: noGit, now })).toEqual({ sha: FULL, date: '2026-10-23T04:05:06.000Z' })
  })

  it('reads this repository by default', () => {
    expect(buildId({}).sha).toMatch(/^([0-9a-f]{40}|dev)$/)
  })
})
