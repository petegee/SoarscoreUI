// Rendering the app in tests: the real engine client over a fake engine, a
// fake sign-in source, and every provider main.tsx sets up.

import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory } from '@tanstack/react-router'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { vi } from 'vitest'
import App from '../App'
import { createEngineClient } from '../api/client'
import { EngineContext } from '../api/engine'
import { AuthContext, type Auth } from '../auth/auth'
import { retryUnlessRefused } from '../common/retry'
import { createAppRouter } from '../router'
import { cssVariablesResolver, theme } from '../theme'

export type Respond = (request: Request) => Response | Promise<Response>

export function fakeAuth(overrides: Partial<Auth> = {}): Auth {
  return {
    status: 'signedIn',
    getToken: () => Promise.resolve('token-1'),
    signIn: vi.fn(),
    signOut: vi.fn(),
    ...overrides,
  }
}

export function json(body: unknown, status = 200) {
  const type = status < 400 ? 'application/json' : 'application/problem+json'
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } })
}

/** An engine that answers the listed `METHOD /path` calls, and fails anything else loudly. */
export function engineAnswering(routes: Record<string, () => Response>): Respond {
  return (request) => {
    const answer = routes[`${request.method} ${new URL(request.url).pathname}`]
    return answer ? answer() : json({ title: 'test.unexpectedCall', status: 500 }, 500)
  }
}

/** Renders `ui` inside the app's providers and its real theme (main.tsx), over a fake engine. */
export function renderWithProviders(ui: ReactNode, auth: Auth, respond: Respond) {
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
  // main.tsx's retry rule; retryDelay 0: retries still happen as the code asks, just not slowly.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: retryUnlessRefused, retryDelay: 0 } },
  })
  render(
    <MantineProvider env="test" theme={theme} cssVariablesResolver={cssVariablesResolver}>
      <QueryClientProvider client={queryClient}>
        <AuthContext value={auth}>
          <EngineContext value={engine}>{ui}</EngineContext>
        </AuthContext>
      </QueryClientProvider>
    </MantineProvider>,
  )
  return { requests, queryClient }
}

/** Renders the whole app, signed in or not, at `path`. */
export function renderApp({
  auth = fakeAuth(),
  respond,
  path = '/',
}: {
  auth?: Auth
  respond: Respond
  path?: string
}) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }))
  return { router, ...renderWithProviders(<App router={router} />, auth, respond) }
}
