import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { engineAnswering, fakeAuth, json, renderApp, type Respond } from './test/app'

const tama = {
  isAuthenticated: true,
  personId: { value: 'p-1' },
  roles: ['Competitor'],
  name: 'Tama',
}

const signsIn = engineAnswering({
  'POST /link-sign-in': () => json({ personId: { value: 'p-1' } }),
  'GET /who-am-i': () => json(tama),
  'GET /competitions': () => json([]),
})

describe('App, signing in', () => {
  it('offers sign-in when signed out, without calling the engine', async () => {
    const auth = fakeAuth({ status: 'signedOut' })
    const { requests } = renderApp({ auth, respond: signsIn })

    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(auth.signIn).toHaveBeenCalledOnce()
    expect(requests).toHaveLength(0)
  })

  it('shows that signing in is under way while the identity provider settles', () => {
    renderApp({ auth: fakeAuth({ status: 'loading' }), respond: signsIn })

    expect(screen.getByRole('status')).toHaveTextContent('Signing in…')
  })

  it('links the sign-in, asks who the person is, then opens the app as them', async () => {
    const { requests } = renderApp({ respond: signsIn })

    expect(await screen.findByRole('button', { name: 'Tama' })).toBeInTheDocument()
    expect(await screen.findByText('No competitions yet.')).toBeInTheDocument()
    expect(requests.map((r) => `${r.method} ${new URL(r.url).pathname}`)).toEqual([
      'POST /link-sign-in',
      'GET /who-am-i',
      'GET /competitions',
    ])
    expect(requests.every((r) => r.headers.get('Authorization') === 'Bearer token-1')).toBe(true)
  })

  it('explains a refused sign-in, and offers signing in again or out', async () => {
    const auth = fakeAuth()
    renderApp({
      auth,
      respond: engineAnswering({
        'POST /link-sign-in': () =>
          json({ title: 'auth.signIn.emailNotVerified', status: 403, detail: 'Not verified.' }, 403),
      }),
    })

    expect(await screen.findByRole('alert')).toHaveTextContent("isn't verified yet")

    await userEvent.click(screen.getByRole('button', { name: 'Sign in again' }))
    expect(auth.signIn).toHaveBeenCalledOnce()

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(auth.signOut).toHaveBeenCalledOnce()
  })

  it('retries when the engine could not be reached, and on request', async () => {
    let online = false
    const respond: Respond = (request) => {
      if (!online) throw new TypeError('Failed to fetch')
      return signsIn(request)
    }
    const { requests } = renderApp({ respond })

    expect(await screen.findByRole('alert')).toHaveTextContent("can't be reached")
    expect(requests).toHaveLength(3) // the first try and two automatic retries

    online = true
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('button', { name: 'Tama' })).toBeInTheDocument()
  })

  it('explains a failure at the identity provider', async () => {
    const auth = fakeAuth({ status: 'signedOut', error: new Error('Service not found: x') })
    const { requests } = renderApp({ auth, respond: signsIn })

    expect(screen.getByRole('alert')).toHaveTextContent(
      'The sign-in service refused: Service not found: x',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Sign in again' }))
    expect(auth.signIn).toHaveBeenCalledOnce()
    expect(requests).toHaveLength(0)
  })

  it('signs out from the person menu, forgetting what it knew', async () => {
    const auth = fakeAuth()
    const { queryClient } = renderApp({ auth, respond: signsIn })

    await userEvent.click(await screen.findByRole('button', { name: 'Tama' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }))

    expect(auth.signOut).toHaveBeenCalledOnce()
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
  })
})
