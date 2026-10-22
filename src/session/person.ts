import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext } from 'react'
import { useAuth } from '../auth/auth'
import { clearAllDrafts } from '../drafts/store'
import type { Person } from './useSession'

/** The signed-in person. App provides it around the routes once sign-in completes. */
export const PersonContext = createContext<Person | null>(null)

export function usePerson(): Person {
  const person = useContext(PersonContext)
  if (!person) throw new Error('usePerson must be used inside a signed-in PersonContext')
  return person
}

/**
 * Signs out, first forgetting everything cached about the person. With
 * `discardDrafts`, every unsaved draft on this device goes too: the person
 * menu's sign-out, which warns first. The sign-in-failed screen keeps them,
 * since whoever signs in next is usually the same scorer, and the next
 * sign-in discards anyone else's (src/drafts/store.ts).
 */
export function useSignOut({ discardDrafts = false } = {}): () => void {
  const auth = useAuth()
  const queryClient = useQueryClient()
  return useCallback(() => {
    queryClient.clear()
    if (discardDrafts) clearAllDrafts()
    auth.signOut()
  }, [auth, queryClient, discardDrafts])
}
