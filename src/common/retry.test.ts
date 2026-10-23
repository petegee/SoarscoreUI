import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/errors'
import { READ_RETRIES, retryUnlessRefused } from './retry'

// main.tsx's client, with TanStack Query's own backoff (1 s, then 2 s).
const appClient = () => new QueryClient({ defaultOptions: { queries: { retry: retryUnlessRefused } } })

describe('retryUnlessRefused (engineering-rigour.md WI-4)', () => {
  it.each([
    ['a refusal', new ApiError(403, 'auth.forbidden'), false],
    ['a missing thing', new ApiError(404, 'competition.notFound'), false],
    ['a conflict', new ApiError(409, 'http.409'), false],
    ['no response at all', ApiError.unreachable(new TypeError('offline')), true],
    ['a server failure', new ApiError(503, 'http.503'), true],
    ['a bug, not an engine error', new TypeError('undefined is not a function'), false],
  ])('%s: retries %s', (_what, error, retries) => {
    expect(retryUnlessRefused(0, error)).toBe(retries)
  })

  it('stops after a small, bounded number of retries', () => {
    const unreachable = ApiError.unreachable(new TypeError('offline'))
    expect(retryUnlessRefused(READ_RETRIES - 1, unreachable)).toBe(true)
    expect(retryUnlessRefused(READ_RETRIES, unreachable)).toBe(false)
  })

  it('shows a refusal at once, with one call and no retry delay', async () => {
    let calls = 0
    const started = Date.now()
    await expect(
      appClient().fetchQuery({
        queryKey: ['refused'],
        queryFn: () => {
          calls += 1
          throw new ApiError(403, 'auth.forbidden')
        },
      }),
    ).rejects.toMatchObject({ code: 'auth.forbidden' })
    expect(calls).toBe(1)
    expect(Date.now() - started).toBeLessThan(500)
  })

  it('tries an unreachable engine again, then gives up', async () => {
    let calls = 0
    const client = new QueryClient({ defaultOptions: { queries: { retry: retryUnlessRefused, retryDelay: 0 } } })
    await expect(
      client.fetchQuery({
        queryKey: ['unreachable'],
        queryFn: () => {
          calls += 1
          throw ApiError.unreachable(new TypeError('offline'))
        },
      }),
    ).rejects.toMatchObject({ code: 'network.unreachable' })
    expect(calls).toBe(1 + READ_RETRIES)
  })
})
