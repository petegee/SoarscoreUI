import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Auth } from './auth'
import { shouldResume, useResumeSession } from './resume'

const now = 10_000_000
const signedOut = { status: 'signedOut' as const, error: undefined }

describe('shouldResume', () => {
  it('resumes a settled, signed-out tab that was signed in', () => {
    expect(shouldResume(signedOut, true, undefined, now)).toBe(true)
  })

  it('leaves a tab that was never signed in alone', () => {
    expect(shouldResume(signedOut, false, undefined, now)).toBe(false)
  })

  it('waits for the identity provider to settle, and leaves a signed-in tab alone', () => {
    expect(shouldResume({ status: 'loading', error: undefined }, true, undefined, now)).toBe(false)
    expect(shouldResume({ status: 'signedIn', error: undefined }, true, undefined, now)).toBe(false)
  })

  it('never resumes past an identity-provider error', () => {
    expect(shouldResume({ ...signedOut, error: new Error('access_denied') }, true, undefined, now)).toBe(
      false,
    )
  })

  it('makes no second automatic attempt within two minutes of the last', () => {
    expect(shouldResume(signedOut, true, now - 60_000, now)).toBe(false)
    expect(shouldResume(signedOut, true, now - 121_000, now)).toBe(true)
  })
})

describe('useResumeSession', () => {
  beforeEach(() => sessionStorage.clear())

  function auth(overrides: Partial<Auth>): Auth {
    return {
      status: 'signedOut',
      getToken: async () => undefined,
      signIn: vi.fn(),
      signOut: vi.fn(),
      ...overrides,
    }
  }

  it('sends a reloaded tab that was signed in back through the identity provider, once', () => {
    const signIn = vi.fn()
    const { rerender } = renderHook((props: { auth: Auth }) => useResumeSession(props.auth), {
      initialProps: { auth: auth({ status: 'signedIn', signIn }) },
    })

    // The reload: a fresh page, settled and signed out.
    rerender({ auth: auth({ status: 'signedOut', signIn }) })
    rerender({ auth: auth({ status: 'signedOut', signIn }) })

    expect(signIn).toHaveBeenCalledOnce()
  })

  it('forgets the tab was signed in when the identity provider reports an error', () => {
    const signIn = vi.fn()
    const { rerender } = renderHook((props: { auth: Auth }) => useResumeSession(props.auth), {
      initialProps: { auth: auth({ status: 'signedIn', signIn }) },
    })

    rerender({ auth: auth({ error: new Error('access_denied'), signIn }) })
    rerender({ auth: auth({ signIn }) })

    expect(signIn).not.toHaveBeenCalled()
  })
})
