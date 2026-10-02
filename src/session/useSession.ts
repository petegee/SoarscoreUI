// Who the signed-in person is to SoarScore
// (kanban/in-progress/sign-in-and-identity.md WI-3; docs/architecture.md §6).

import { useQuery } from '@tanstack/react-query'
import type { Schema } from '../api/client'
import { useEngine } from '../api/engine'
import { isApiError } from '../api/errors'
import { useAuth } from '../auth/auth'

export type Person = Schema<'CurrentUserView'>

export type Session =
  | { state: 'signingIn' }
  | { state: 'signedOut' }
  | { state: 'failed'; error: unknown; retry: () => void }
  | { state: 'signedIn'; person: Person }

// Retry only what a retry can fix: no response at all, as on a patchy phone
// connection. A refusal stays a refusal.
function retryUnreachable(failureCount: number, error: unknown): boolean {
  return failureCount < 2 && isApiError(error, 'network.unreachable')
}

export function useSession(): Session {
  const auth = useAuth()
  const engine = useEngine()
  const signedIn = auth.status === 'signedIn'

  // Sign-in is get-or-create and idempotent (integrators guide §3). It runs
  // once per signed-in page load, before anything reads as the person.
  const link = useQuery({
    queryKey: ['session', 'link-sign-in'],
    queryFn: () => engine.command('/link-sign-in'),
    enabled: signedIn,
    staleTime: Infinity,
    retry: retryUnreachable,
  })

  // Roles come from here, never from the token. It refetches when the window
  // regains focus, so a role granted or revoked shows up.
  const whoAmI = useQuery({
    queryKey: ['session', 'who-am-i'],
    queryFn: () => engine.query('/who-am-i'),
    enabled: signedIn && link.isSuccess,
    retry: retryUnreachable,
  })

  if (auth.error) return { state: 'failed', error: auth.error, retry: auth.signIn }
  if (auth.status === 'loading') return { state: 'signingIn' }
  if (auth.status === 'signedOut') return { state: 'signedOut' }
  // A failed background refetch keeps the last known person.
  if (whoAmI.data) return { state: 'signedIn', person: whoAmI.data }
  if (link.isError) return { state: 'failed', error: link.error, retry: () => void link.refetch() }
  if (whoAmI.isError) {
    return { state: 'failed', error: whoAmI.error, retry: () => void whoAmI.refetch() }
  }
  return { state: 'signingIn' }
}
