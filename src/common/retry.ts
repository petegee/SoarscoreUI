// The app's one retry rule for engine reads (engineering-rigour.md WI-4),
// set as the QueryClient default in main.tsx and in the test providers.

import { isApiError } from '../api/errors'

/** Retries after the first failure, for a read that may pass next time. */
export const READ_RETRIES = 2

/**
 * Retries only what might pass next time: no response at all, as on a patchy
 * phone connection, or a 5xx. A refusal (a 4xx, such as a score read waiting
 * on a ruling) gives the same answer until someone acts, so it shows at once;
 * a live view's next poll asks again anyway. Anything that isn't an engine
 * error is a bug, and retrying won't fix it.
 */
export function retryUnlessRefused(failureCount: number, error: unknown): boolean {
  if (!isApiError(error)) return false
  const transient = error.status === 0 || error.status >= 500
  return transient && failureCount < READ_RETRIES
}
