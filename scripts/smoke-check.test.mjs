// smoke-check.mjs: the live app serves the deployed build, with its headers.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { SECURITY_HEADERS, problems, servedBuild, smokeCheck } from './smoke-check.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SHA = '4b3105ef4281241c825a336358fef4b37f525f4c'
const page = (sha) =>
  `<!doctype html><html><head><meta charset="UTF-8" /><meta name="soarscore-build" content="${sha}"></head></html>`
const allHeaders = () => new Headers(SECURITY_HEADERS.map((name) => [name, 'x']))
const ok = { status: 200, headers: allHeaders(), body: page(SHA) }

describe('servedBuild', () => {
  it('reads the build meta tag, as Vite writes it', () => {
    expect(servedBuild(page(SHA))).toBe(SHA)
  })

  it('reads it with the attributes the other way round', () => {
    expect(servedBuild(`<meta content='dev' name='soarscore-build'>`)).toBe('dev')
  })

  it('is null without one', () => {
    expect(servedBuild('<meta name="description" content="SoarScore">')).toBeNull()
  })
})

describe('problems', () => {
  it('passes the deployed build with every header', () => {
    expect(problems(ok, SHA)).toEqual([])
  })

  it('names an old build', () => {
    expect(problems({ ...ok, body: page('0123456') }, SHA)).toEqual([`serves build 0123456, not ${SHA}`])
  })

  it('names a page with no build id', () => {
    expect(problems({ ...ok, body: '<html></html>' }, SHA)).toEqual(['index.html has no <meta name="soarscore-build">'])
  })

  it('names each missing security header', () => {
    const headers = allHeaders()
    headers.delete('Content-Security-Policy')
    headers.delete('Strict-Transport-Security')
    expect(problems({ ...ok, headers }, SHA)).toEqual(['lacks Content-Security-Policy, Strict-Transport-Security'])
  })

  it('names a status other than 200', () => {
    expect(problems({ ...ok, status: 502 }, SHA)).toEqual(['answered 502, not 200'])
  })

  it('checks every header nginx.conf sets on every response, and no other', () => {
    const declared = [
      ...fs.readFileSync(path.resolve(HERE, '../nginx.conf'), 'utf8').matchAll(/^\s*add_header\s+(\S+)/gm),
    ].map((m) => m[1])
    // Cache-Control varies by location (assets, index.html); it isn't a security header.
    expect(new Set(declared.filter((name) => name !== 'Cache-Control'))).toEqual(new Set(SECURITY_HEADERS))
  })
})

const respond = ({ status = 200, headers = allHeaders(), body = page(SHA) } = {}) =>
  Promise.resolve({ status, headers, text: () => Promise.resolve(body) })

describe('smokeCheck', () => {
  it('passes first time on a warm Machine', async () => {
    const fetch = vi.fn(() => respond())
    const sleep = vi.fn(() => Promise.resolve())
    expect(await smokeCheck('https://app.test/', SHA, { fetch, sleep })).toEqual([])
    expect(fetch).toHaveBeenCalledOnce()
    expect(sleep).not.toHaveBeenCalled()
  })

  it('waits out a cold start, backing off', async () => {
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new Error('ECONNRESET'))
      .mockImplementationOnce(() => respond({ status: 503 }))
      .mockImplementation(() => respond())
    const sleep = vi.fn(() => Promise.resolve())
    expect(await smokeCheck('https://app.test/', SHA, { fetch, sleep, backoff: [2, 4, 8] })).toEqual([])
    expect(sleep.mock.calls).toEqual([[2000], [4000]])
  })

  it('gives up after the last retry, with the last problems', async () => {
    const fetch = vi.fn(() => respond({ body: page('0123456') }))
    const log = vi.fn()
    const found = await smokeCheck('https://app.test/', SHA, {
      fetch,
      sleep: () => Promise.resolve(),
      backoff: [1, 1],
      log,
    })
    expect(found).toEqual([`serves build 0123456, not ${SHA}`])
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(log).toHaveBeenCalledTimes(2)
  })
})
