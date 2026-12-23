// Sign-ins linked to a person, in words (link-sign-in.md WI-2, WI-3).

import type { Schema } from '../api/client'

export type IdentityLink = Schema<'IdentityLink'>

// The sign-in service's own names for the ways in. One it isn't told about
// shows as the service writes it.
const PROVIDER_NAMES: Record<string, string> = {
  apple: 'Apple',
  auth0: 'Email and password',
  facebook: 'Facebook',
  github: 'GitHub',
  'google-oauth2': 'Google',
  windowslive: 'Microsoft',
}

export function providerName(provider: string): string {
  return PROVIDER_NAMES[provider.toLowerCase()] ?? provider
}

/**
 * A user ID as Auth0 shows it, `provider|subject`, split at the first `|` as
 * the engine splits a token's (a subject may hold one itself). Undefined when
 * it isn't one: without the provider, the engine would store a link that no
 * sign-in ever matches.
 */
export function parseUserId(text: string): IdentityLink | undefined {
  const id = text.trim()
  const at = id.indexOf('|')
  if (at < 1 || at === id.length - 1 || /\s/.test(id)) return undefined
  return { provider: id.slice(0, at), subject: id.slice(at + 1) }
}
