// Resuming a session after a reload (kanban/in-progress/sign-in-and-identity.md
// WI-2).
//
// LADR-0001 keeps tokens in memory, so a reload ends the app's session while
// Auth0's own session lives on. A tab that was signed in therefore goes back
// through Auth0 once, automatically, and Auth0 usually returns it straight
// away with no password. Phones reload tabs often, so this saves a tap each
// time.
//
// Both keys live in sessionStorage: this tab only, gone when it closes.

import { useEffect, useRef } from 'react'
import type { Auth } from './auth'

const SIGNED_IN = 'soarscore-ui:signed-in'
const LAST_RESUME = 'soarscore-ui:resumed-at'

/** No second automatic trip to Auth0 within this long of the last one. */
const RESUME_COOLDOWN_MS = 2 * 60 * 1000

export const signedInMarker = {
  set: () => attempt(() => sessionStorage.setItem(SIGNED_IN, '1')),
  clear: () => attempt(() => sessionStorage.removeItem(SIGNED_IN)),
}

/**
 * Whether a settled, signed-out tab should go back through the identity
 * provider. Only when it was signed in, nothing failed, and there was no
 * automatic attempt recently. The cooldown is the loop guard: if Auth0 comes
 * back without a session, the person sees the sign-in button rather than an
 * endless redirect.
 */
export function shouldResume(
  auth: Pick<Auth, 'status' | 'error'>,
  wasSignedIn: boolean,
  lastResumeAt: number | undefined,
  now: number,
): boolean {
  return (
    auth.status === 'signedOut' &&
    !auth.error &&
    wasSignedIn &&
    (lastResumeAt === undefined || now - lastResumeAt > RESUME_COOLDOWN_MS)
  )
}

/** Keeps the marker current, and resumes a reloaded tab at most once per page load. */
export function useResumeSession(auth: Auth): void {
  const tried = useRef(false)

  useEffect(() => {
    if (auth.status === 'signedIn') {
      signedInMarker.set()
      return
    }
    if (auth.error) {
      signedInMarker.clear()
      return
    }
    if (tried.current) return

    const wasSignedIn = read(() => sessionStorage.getItem(SIGNED_IN) === '1') ?? false
    const lastResumeAt = read(() => Number(sessionStorage.getItem(LAST_RESUME)) || undefined)
    const now = Date.now()
    if (shouldResume(auth, wasSignedIn, lastResumeAt, now)) {
      tried.current = true
      attempt(() => sessionStorage.setItem(LAST_RESUME, String(now)))
      auth.signIn()
    }
  }, [auth])
}

// Storage can be unavailable or throw (private modes, blocked site data).
// Then there is simply no resuming: the person taps Sign in.
function attempt(write: () => void): void {
  try {
    write()
  } catch {
    // ignored: see above
  }
}

function read<T>(get: () => T): T | undefined {
  try {
    return get()
  } catch {
    return undefined
  }
}
