// What the build bakes in (docs/architecture.md §11;
// kanban/in-progress/sign-in-and-identity.md WI-1). These are public values
// only: in production they come from fly.toml [build.args], and in
// development from a git-ignored .env (see .env.example). They are read once
// at startup. A bad value stops the app with a visible message, rather than
// surfacing later as a 401.

export interface Auth0Config {
  mode: 'auth0'
  domain: string
  clientId: string
  audience: string
}

/** Development only: sign in with a `mock` persona token from the engine's console. */
export interface MockAuthConfig {
  mode: 'mock'
}

export interface AppConfig {
  /** The SoarScore2 engine's origin, with no trailing slash. */
  apiBase: string
  auth: Auth0Config | MockAuthConfig
}

export interface ConfigEnv {
  VITE_API_BASE?: string
  VITE_AUTH_MODE?: string
  VITE_AUTH0_DOMAIN?: string
  VITE_AUTH0_CLIENT_ID?: string
  VITE_AUTH0_AUDIENCE?: string
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ConfigError'
  }
}

export function readConfig(env: ConfigEnv, { isDevBuild }: { isDevBuild: boolean }): AppConfig {
  return { apiBase: readApiBase(env.VITE_API_BASE), auth: readAuth(env, isDevBuild) }
}

function readApiBase(raw: string | undefined): string {
  const apiBase = (raw ?? '').trim().replace(/\/+$/, '')
  if (!apiBase) {
    throw new ConfigError(
      "VITE_API_BASE is not set. It is the SoarScore2 engine's origin, such as http://localhost:5000.",
    )
  }
  let url: URL
  try {
    url = new URL(apiBase)
  } catch {
    throw new ConfigError(`VITE_API_BASE '${apiBase}' is not a URL.`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ConfigError(`VITE_API_BASE '${apiBase}' must be an http or https URL.`)
  }
  return apiBase
}

function readAuth(env: ConfigEnv, isDevBuild: boolean): AppConfig['auth'] {
  const mode = (env.VITE_AUTH_MODE ?? '').trim() || 'auth0'
  if (mode === 'mock') {
    if (!isDevBuild) {
      throw new ConfigError(
        'VITE_AUTH_MODE=mock works only in development. A production build signs in through Auth0.',
      )
    }
    return { mode: 'mock' }
  }
  if (mode !== 'auth0') {
    throw new ConfigError(`VITE_AUTH_MODE is '${mode}'. Use auth0, or mock in development.`)
  }

  const domain = (env.VITE_AUTH0_DOMAIN ?? '').trim()
  const clientId = (env.VITE_AUTH0_CLIENT_ID ?? '').trim()
  const audience = (env.VITE_AUTH0_AUDIENCE ?? '').trim()
  const missing = [
    !domain && 'VITE_AUTH0_DOMAIN',
    !clientId && 'VITE_AUTH0_CLIENT_ID',
    !audience && 'VITE_AUTH0_AUDIENCE',
  ].filter(Boolean)
  if (missing.length > 0) {
    throw new ConfigError(
      `${missing.join(', ')} not set. Auth0 sign-in needs VITE_AUTH0_DOMAIN, ` +
        'VITE_AUTH0_CLIENT_ID and VITE_AUTH0_AUDIENCE.',
    )
  }
  return { mode: 'auth0', domain, clientId, audience }
}
