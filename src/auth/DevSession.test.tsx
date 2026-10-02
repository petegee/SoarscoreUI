import { MantineProvider } from '@mantine/core'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, useState } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useAuth } from './auth'
import DevSession from './DevSession'

/** Shows the token the session hands the engine client, and offers sign-out. */
function Probe() {
  const auth = useAuth()
  const [token, setToken] = useState<string>()
  useEffect(() => {
    void auth.getToken().then(setToken)
  }, [auth])
  return (
    <>
      <p>token: {token}</p>
      <button type="button" onClick={auth.signOut}>
        Sign out
      </button>
    </>
  )
}

function renderSession() {
  return render(
    <MantineProvider env="test">
      <DevSession>
        <Probe />
      </DevSession>
    </MantineProvider>,
  )
}

describe('DevSession', () => {
  beforeEach(() => sessionStorage.clear())

  it('signs in with a persona token pasted as the engine prints it', async () => {
    renderSession()
    const signIn = screen.getByRole('button', { name: 'Sign in' })
    expect(signIn).toBeDisabled()

    await userEvent.type(screen.getByLabelText('Persona token'), 'Authorization: Bearer aaa.bbb.ccc')
    await userEvent.click(signIn)

    expect(await screen.findByText('token: aaa.bbb.ccc')).toBeInTheDocument()
  })

  it('refuses text that is not a token', async () => {
    renderSession()

    await userEvent.type(screen.getByLabelText('Persona token'), 'not a token')

    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled()
  })

  it('stays signed in across a reload, until sign-out', async () => {
    const first = renderSession()
    await userEvent.type(screen.getByLabelText('Persona token'), 'aaa.bbb.ccc')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    first.unmount()

    renderSession()
    expect(await screen.findByText('token: aaa.bbb.ccc')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(screen.getByLabelText('Persona token')).toBeInTheDocument()
  })
})
