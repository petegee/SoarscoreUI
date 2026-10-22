// render-nginx-conf.mjs: fills nginx.conf's CSP origins from the build args.

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { render } from './render-nginx-conf.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SCRIPT = path.join(HERE, 'render-nginx-conf.mjs')
const NGINX_CONF = fs.readFileSync(path.resolve(HERE, '../nginx.conf'), 'utf8')

const ENV = {
  VITE_API_BASE: 'https://engine.example.dev',
  VITE_AUTH0_DOMAIN: 'tenant.eu.auth0.com',
}
const TEMPLATE = 'connect-src @ENGINE_ORIGIN@ @AUTH0_ORIGIN@;'

describe('render', () => {
  it('fills the engine and Auth0 origins', () => {
    expect(render(TEMPLATE, ENV)).toBe(
      'connect-src https://engine.example.dev https://tenant.eu.auth0.com;',
    )
  })

  it.each([
    'https://engine.example.dev/',
    'https://engine.example.dev/api/v1',
    '  https://engine.example.dev/api/  ',
  ])('reduces the API base %j to its origin', (base) => {
    expect(render('@ENGINE_ORIGIN@', { ...ENV, VITE_API_BASE: base })).toBe('https://engine.example.dev')
  })

  it('keeps a port on the API base', () => {
    expect(render('@ENGINE_ORIGIN@', { ...ENV, VITE_API_BASE: 'http://localhost:5000/' })).toBe(
      'http://localhost:5000',
    )
  })

  it.each([
    'https://tenant.auth0.com',
    'tenant.auth0.com/path',
    "tenant.auth0.com; script-src 'unsafe-inline'",
    'tenant.auth0.com https://evil.example',
    'localhost',
    'tenant.auth0.com"',
  ])('rejects the Auth0 domain %j', (domain) => {
    expect(() => render(TEMPLATE, { ...ENV, VITE_AUTH0_DOMAIN: domain })).toThrow(
      /VITE_AUTH0_DOMAIN .* is not a host name/,
    )
  })

  it.each(['not a url', 'ftp://engine.example.dev'])('rejects the API base %j', (base) => {
    expect(() => render(TEMPLATE, { ...ENV, VITE_API_BASE: base })).toThrow(/VITE_API_BASE/)
  })

  it('fails on an unknown placeholder', () => {
    expect(() => render('@ENGINE_ORIGIN@ @CDN_ORIGIN@', ENV)).toThrow('unknown placeholder @CDN_ORIGIN@')
  })

  it.each([
    ['VITE_API_BASE', /VITE_API_BASE is not set/],
    ['VITE_AUTH0_DOMAIN', /VITE_AUTH0_DOMAIN is not set/],
  ])('fails when %s is missing or blank', (name, message) => {
    expect(() => render(TEMPLATE, { ...ENV, [name]: undefined })).toThrow(message)
    expect(() => render(TEMPLATE, { ...ENV, [name]: '  ' })).toThrow(message)
  })
})

describe('the rendered nginx.conf', () => {
  const conf = render(NGINX_CONF, ENV)
  const header = (name) => {
    const match = conf.match(new RegExp(`^\\s*add_header ${name} "([^"]*)" always;$`, 'm'))
    expect(match, `${name} with always`).not.toBeNull()
    return match[1]
  }

  it('leaves no placeholder behind', () => {
    expect(conf).not.toMatch(/@[A-Z0-9_]+@/)
  })

  it('sends the full Content-Security-Policy', () => {
    expect(header('Content-Security-Policy').split('; ')).toEqual([
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      'connect-src https://engine.example.dev https://tenant.eu.auth0.com',
      'worker-src blob:',
      'child-src blob:',
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "form-action 'self'",
    ])
  })

  it('sends the other five security headers', () => {
    expect(header('Strict-Transport-Security')).toBe('max-age=31536000')
    expect(header('X-Content-Type-Options')).toBe('nosniff')
    expect(header('Referrer-Policy')).toBe('same-origin')
    expect(header('Permissions-Policy')).toMatch(/(^|, )camera=\(\)/)
    expect(header('Cross-Origin-Opener-Policy')).toBe('same-origin')
  })

  it('keeps them in locations that add their own headers', () => {
    expect(conf).toMatch(/^\s*add_header_inherit merge;$/m)
  })
})

describe('render-nginx-conf as a command', () => {
  const run = (env, ...args) =>
    spawnSync(process.execPath, [SCRIPT, ...args], {
      env: { PATH: process.env.PATH, ...env },
      encoding: 'utf8',
    })

  it('writes the rendered file', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'render-nginx-conf-'))
    const input = path.join(dir, 'in.conf')
    const output = path.join(dir, 'out.conf')
    fs.writeFileSync(input, TEMPLATE)

    const result = run(ENV, input, output)

    expect(result.status).toBe(0)
    expect(fs.readFileSync(output, 'utf8')).toBe(render(TEMPLATE, ENV))
    fs.rmSync(dir, { recursive: true })
  })

  it('exits 1 with the reason when a value is missing', () => {
    const result = run({ VITE_AUTH0_DOMAIN: ENV.VITE_AUTH0_DOMAIN }, path.resolve(HERE, '../nginx.conf'), '/dev/null')

    expect(result.status).toBe(1)
    expect(result.stderr).toContain('VITE_API_BASE is not set')
  })
})
