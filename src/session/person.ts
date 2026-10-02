import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext } from 'react'
import { useAuth } from '../auth/auth'
import type { Person } from './useSession'

/** The signed-in person. App provides it around the routes once sign-in completes. */
export const PersonContext = createContext<Person | null>(null)

export function usePerson(): Person {
  const person = useContext(PersonContext)
  if (!person) throw new Error('usePerson must be used inside a signed-in PersonContext')
  return person
}

/** Signs out, first forgetting everything cached about the person. */
export function useSignOut(): () => void {
  const auth = useAuth()
  const queryClient = useQueryClient()
  return useCallback(() => {
    queryClient.clear()
    auth.signOut()
  }, [auth, queryClient])
}
