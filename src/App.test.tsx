import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import { createEngineClient } from './api/client'
import { EngineContext } from './api/engine'
import { AuthContext, type Auth } from './auth/auth'

type Respond = (request: Request) => Response | Promise<Response>

function fakeAuth(overrides: Partial<Auth> = {}): Auth {
  return {
    status: 'signedIn',
    getToken: async () => 'token-1',
    signIn: vi.fn(),
    signOut: vi.fn(),
    ...overrides,
  }
}

function json(body: unknown, status = 200) {
  const type = status < 400 ? 'application/json' : 'application/problem+json'
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } })
}

/** An engine that answers the listed `METHOD /path` calls, and fails anything else loudly. */
function engineAnswering(routes: Record<string, () => Response>): Respond {
  return (request) => {
    const answer = routes[`${request.method} ${new URL(request.url).pathname}`]
    return answer ? answer() : json({ title: 'test.unexpectedCall', status: 500 }, 500)
  }
}

const tama = {
  isAuthenticated: true,
  personId: { value: 'p-1' },
  roles: ['Competitor'],
  name: 'Tama',
}

const signsIn = engineAnswering({
  'POST /link-sign-in': () => json({ personId: { value: 'p-1' } }),
  'GET /who-am-i': () => json(tama),
})

function renderApp(auth: Auth, respond: Respond = signsIn) {
  const requests: Request[] = []
  const engine = createEngineClient({
    baseUrl: 'https://engine.test',
    getToken: auth.getToken,
    fetch: async (input, init) => {
      const request = new Request(input, init)
      requests.push(request)
      return respond(request)
    },
  })
  // retryDelay 0: retries still happen as the session asks, just not slowly.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext value={auth}>
        <EngineContext value={engine}>
          <App />
        </EngineContext>
      </AuthContext>
    </QueryClientProvider>,
  )
  return { requests, queryClient }
}

describe('App', () => {
  it('offers sign-in when signed out, without calling the engine', async () => {
    const auth = fakeAuth({ status: 'signedOut' })
    const { requests } = renderApp(auth)

    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(auth.signIn).toHaveBeenCalledOnce()
    expect(requests).toHaveLength(0)
  })

  it('shows that signing in is under way while the identity provider settles', () => {
    renderApp(fakeAuth({ status: 'loading' }))

    expect(screen.getByRole('status')).toHaveTextContent('Signing in…')
  })

  it('links the sign-in, then shows who the engine says the person is', async () => {
    const { requests } = renderApp(fakeAuth())

    expect(await screen.findByText('Tama')).toBeInTheDocument()
    expect(screen.getByText(/Competitor/)).toBeInTheDocument()
    expect(requests.map((r) => `${r.method} ${new URL(r.url).pathname}`)).toEqual([
      'POST /link-sign-in',
      'GET /who-am-i',
    ])
    expect(requests.every((r) => r.headers.get('Authorization') === 'Bearer token-1')).toBe(true)
  })

  it('explains a refused sign-in, and offers signing in again or out', async () => {
    const auth = fakeAuth()
    renderApp(
      auth,
      engineAnswering({
        'POST /link-sign-in': () =>
          json({ title: 'auth.signIn.emailNotVerified', status: 403, detail: 'Not verified.' }, 403),
      }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent("isn't verified yet")

    await userEvent.click(screen.getByRole('button', { name: 'Sign in again' }))
    expect(auth.signIn).toHaveBeenCalledOnce()

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(auth.signOut).toHaveBeenCalledOnce()
  })

  it('retries when the engine could not be reached, and on request', async () => {
    let online = false
    const { requests } = renderApp(fakeAuth(), (request) => {
      if (!online) throw new TypeError('Failed to fetch')
      return signsIn(request)
    })

    expect(await screen.findByRole('alert')).toHaveTextContent("can't be reached")
    expect(requests).toHaveLength(3) // the first try and two automatic retries

    online = true
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('Tama')).toBeInTheDocument()
  })

  it('explains a failure at the identity provider', async () => {
    const auth = fakeAuth({ status: 'signedOut', error: new Error('Service not found: x') })
    const { requests } = renderApp(auth)

    expect(screen.getByRole('alert')).toHaveTextContent(
      'The sign-in service refused: Service not found: x',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Sign in again' }))
    expect(auth.signIn).toHaveBeenCalledOnce()
    expect(requests).toHaveLength(0)
  })

  it('forgets the person on sign-out', async () => {
    const auth = fakeAuth()
    const { queryClient } = renderApp(auth)
    await screen.findByText('Tama')

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(auth.signOut).toHaveBeenCalledOnce()
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
  })
})
