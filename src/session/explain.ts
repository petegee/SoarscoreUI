// What to tell a person whose sign-in failed, by the engine's stable code
// (integrators guide §3) or the identity provider's error.

import { isApiError } from '../api/errors'

export interface Explanation {
  message: string
  /** What helps: the same step again, or signing in afresh. */
  remedy: 'retry' | 'signIn'
}

const EXPIRED = { message: 'Your sign-in has expired. Sign in again.', remedy: 'signIn' } as const

// auth0-spa-js puts the OAuth error code in `error`. These mean the session
// can no longer supply a token.
const EXPIRED_SESSION_CODES = new Set([
  'login_required',
  'missing_refresh_token',
  'invalid_grant',
  'consent_required',
])

export function explainSignInFailure(error: unknown): Explanation {
  if (isApiError(error)) {
    switch (error.code) {
      case 'auth.signIn.emailNotVerified':
        return {
          message:
            "Your email address isn't verified yet. Open the verification email from the sign-in " +
            'service, follow its link, then sign in again.',
          remedy: 'signIn',
        }
      case 'auth.signIn.emailRequired':
        return {
          message:
            "Your sign-in didn't share an email address, and SoarScore needs one to know who you " +
            'are. Sign in with an account that has one.',
          remedy: 'signIn',
        }
      case 'auth.signIn.explicitLinkRequired':
        return {
          message:
            'Your email address belongs to a registration that already signs in another way. Ask ' +
            'an organiser to link this sign-in to it, then try again.',
          remedy: 'retry',
        }
      case 'auth.signIn.identityLookupFailed':
        return {
          message:
            "SoarScore couldn't check your email address with the sign-in service just now. Try " +
            'again in a minute.',
          remedy: 'retry',
        }
      case 'auth.notAuthenticated':
        return EXPIRED
      case 'network.unreachable':
        return {
          message: "SoarScore can't be reached. Check your connection, then try again.",
          remedy: 'retry',
        }
      default:
        return {
          message: `SoarScore refused the sign-in (${error.code}). Try again, or tell an organiser.`,
          remedy: 'retry',
        }
    }
  }

  const code =
    typeof error === 'object' && error !== null && 'error' in error ? String(error.error) : ''
  if (EXPIRED_SESSION_CODES.has(code)) return EXPIRED
  const reason = error instanceof Error && error.message ? error.message : 'no reason given'
  return { message: `The sign-in service refused: ${reason}`, remedy: 'signIn' }
}
