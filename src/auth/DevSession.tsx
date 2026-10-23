// Development only (sign-in-and-identity.md WI-2).
//
// Signs in with a `mock` persona token pasted from the engine's console: an
// engine in mock auth mode prints one per persona at startup (README,
// "Running locally"). The token is kept in this tab's sessionStorage, so a
// reload stays signed in.
//
// AuthSession loads this module only when import.meta.env.DEV, so a
// production build never contains it. `npm run build` fails if the storage
// key below reaches dist/, which is how that is checked.

import { Button, Code, Container, Stack, Text, Textarea, Title } from '@mantine/core'
import { useMemo, useState, type SubmitEvent, type ReactNode } from 'react'
import { AuthContext, type Auth } from './auth'

const STORAGE_KEY = 'soarscore-ui:dev-token-source'

export default function DevSession({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | undefined>(readToken)

  const auth = useMemo<Auth>(() => {
    const signOut = () => {
      writeToken(undefined)
      setToken(undefined)
    }
    return {
      status: token ? 'signedIn' : 'signedOut',
      getToken: () => Promise.resolve(token),
      // Signing in again means pasting a token again.
      signIn: signOut,
      signOut,
    }
  }, [token])

  return (
    <AuthContext value={auth}>
      {token ? (
        children
      ) : (
        <DevSignIn
          onSignIn={(pasted) => {
            writeToken(pasted)
            setToken(pasted)
          }}
        />
      )}
    </AuthContext>
  )
}

function DevSignIn({ onSignIn }: { onSignIn: (token: string) => void }) {
  const [text, setText] = useState('')
  const token = text.trim().replace(/^(Authorization:\s*)?Bearer\s+/i, '')
  const looksLikeToken = /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)

  function submit(event: SubmitEvent) {
    event.preventDefault()
    if (looksLikeToken) onSignIn(token)
  }

  return (
    <Container renderRoot={(props) => <main {...props} />} size="xs" py="xl">
      <form onSubmit={submit}>
        <Stack gap="md" align="flex-start">
          <Title order={1}>SoarscoreUI</Title>
          <Title order={2} size="h4">
            Development sign-in
          </Title>
          <Text size="sm">
            The engine is in mock auth mode. Paste one of the persona tokens it printed at startup: the text after{' '}
            <Code>Authorization: Bearer</Code>.
          </Text>
          <Textarea
            label="Persona token"
            value={text}
            onChange={(event) => setText(event.currentTarget.value)}
            autosize
            minRows={4}
            w="100%"
            styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
          />
          <Button type="submit" disabled={!looksLikeToken}>
            Sign in
          </Button>
        </Stack>
      </form>
    </Container>
  )
}

function readToken(): string | undefined {
  try {
    return sessionStorage.getItem(STORAGE_KEY) ?? undefined
  } catch {
    return undefined
  }
}

function writeToken(token: string | undefined): void {
  try {
    if (token) sessionStorage.setItem(STORAGE_KEY, token)
    else sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // No storage: the token lasts until the next reload.
  }
}
