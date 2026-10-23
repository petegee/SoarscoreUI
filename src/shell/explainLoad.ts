import { isApiError } from '../api/errors'

/** What to tell a person when a read from the engine failed. */
export function explainLoadFailure(error: unknown): string {
  if (isApiError(error, 'network.unreachable')) {
    return "SoarScore can't be reached. Check your connection, then try again."
  }
  if (isApiError(error, 'auth.notAuthenticated')) {
    return 'Your sign-in has expired. Sign out, then sign in again.'
  }
  if (isApiError(error)) return `SoarScore couldn't load this (${error.code}). Try again.`
  return 'Something went wrong loading this. Try again.'
}
