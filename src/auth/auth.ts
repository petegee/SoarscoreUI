// One way to ask "who is signed in, and with what token?", whichever source
// answers it: Auth0, or the development token source
// (kanban/in-progress/sign-in-and-identity.md WI-2).

import { createContext, useContext } from 'react'

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn'

export interface Auth {
  status: AuthStatus
  /** An access token for the engine. Rejects when the session can't supply one. */
  getToken: () => Promise<string | undefined>
  signIn: () => void
  signOut: () => void
  /** Why signing in at the identity provider failed, if it did. */
  error?: Error
}

export const AuthContext = createContext<Auth | null>(null)

export function useAuth(): Auth {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth must be used inside an AuthContext provider')
  return auth
}
