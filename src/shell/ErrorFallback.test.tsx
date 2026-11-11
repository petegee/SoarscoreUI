import { MantineProvider } from '@mantine/core'
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { engineAnswering, json, renderApp } from '../test/app'
import { AppErrorBoundary } from './ErrorFallback'

// The competitions page breaks while rendering, as a bug would.
vi.mock('../competitions/CompetitionsPage', () => ({
  CompetitionsPage: () => {
    throw new Error('The list fell over')
  },
}))

const pete = { isAuthenticated: true, personId: { value: 'p-pete' }, roles: ['Organiser'], name: 'Pete' }

let consoleError: MockInstance
beforeEach(() => {
  // React and the router report the caught error; that's expected here.
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  consoleError.mockRestore()
})

function Broken(): never {
  throw new Error('Sign-in fell over')
}

describe('error boundaries (engineering-rigour.md WI-4)', () => {
  it("shows a route's render error inside the shell, with Try again, Reload and Home", async () => {
    renderApp({
      respond: engineAnswering({
        'POST /link-sign-in': () => json({ personId: pete.personId }),
        'GET /who-am-i': () => json(pete),
        'GET /competitions': () => json([]),
      }),
    })

    expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See all competitions' })).toHaveAttribute('href', '/competitions')
    // The shell still stands around it.
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
    // Development builds show the error itself.
    expect(screen.getByText(/The list fell over/)).toBeInTheDocument()
  })

  it('catches what the router cannot, with a Reload and no Home', () => {
    render(
      <MantineProvider env="test">
        <AppErrorBoundary>
          <Broken />
        </AppErrorBoundary>
      </MantineProvider>,
    )

    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.getByText(/Sign-in fell over/)).toBeInTheDocument()
  })
})
