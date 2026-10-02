import { describe, expect, it } from 'vitest'
import { ConfigError, readConfig, type ConfigEnv } from './config'

const auth0: ConfigEnv = {
  VITE_API_BASE: 'https://engine.example/',
  VITE_AUTH0_DOMAIN: ' tenant.example.auth0.com ',
  VITE_AUTH0_CLIENT_ID: 'client-1',
  VITE_AUTH0_AUDIENCE: 'engine-api',
}

const production = { isDevBuild: false }
const development = { isDevBuild: true }

describe('readConfig', () => {
  it('reads Auth0 sign-in by default, trimming values and the trailing slash', () => {
    expect(readConfig(auth0, production)).toEqual({
      apiBase: 'https://engine.example',
      auth: {
        mode: 'auth0',
        domain: 'tenant.example.auth0.com',
        clientId: 'client-1',
        audience: 'engine-api',
      },
    })
  })

  it('names every missing Auth0 value', () => {
    expect(() =>
      readConfig({ VITE_API_BASE: 'http://localhost:5000', VITE_AUTH0_CLIENT_ID: 'c' }, production),
    ).toThrow(/VITE_AUTH0_DOMAIN, VITE_AUTH0_AUDIENCE not set/)
  })

  it('requires the engine origin, as an http or https URL', () => {
    expect(() => readConfig({ ...auth0, VITE_API_BASE: ' ' }, production)).toThrow(
      /VITE_API_BASE is not set/,
    )
    expect(() => readConfig({ ...auth0, VITE_API_BASE: 'localhost:5000' }, production)).toThrow(
      ConfigError,
    )
    expect(() => readConfig({ ...auth0, VITE_API_BASE: 'ftp://engine.example' }, production)).toThrow(
      /http or https/,
    )
  })

  it('allows mock sign-in in development only, needing no Auth0 values', () => {
    const mock = { VITE_API_BASE: 'http://localhost:5000', VITE_AUTH_MODE: 'mock' }

    expect(readConfig(mock, development)).toEqual({
      apiBase: 'http://localhost:5000',
      auth: { mode: 'mock' },
    })
    expect(() => readConfig(mock, production)).toThrow(/works only in development/)
  })

  it('refuses an unknown sign-in mode', () => {
    expect(() => readConfig({ ...auth0, VITE_AUTH_MODE: 'none' }, development)).toThrow(
      /VITE_AUTH_MODE is 'none'/,
    )
  })
})
