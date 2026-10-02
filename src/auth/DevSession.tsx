// Development only (kanban/in-progress/sign-in-and-identity.md WI-2).
//
// Signs in with a `mock` persona token pasted from the engine's console: an
// engine in mock auth mode prints one per persona at startup (README,
// "Running locally"). The token is kept in this tab's sessionStorage, so a
// reload stays signed in.
//
// AuthSession loads this module only when import.meta.env.DEV, so a
// production build never contains it. `npm run build` fails if the storage
// key below reaches dist/, which is how that is checked.

import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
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
      getToken: async () => token,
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

  function submit(event: FormEvent) {
    event.preventDefault()
    if (looksLikeToken) onSignIn(token)
  }

  return (
    <main>
      <h1>SoarscoreUI</h1>
      <form onSubmit={submit}>
        <h2>Development sign-in</h2>
        <p>
          The engine is in mock auth mode. Paste one of the persona tokens it printed at startup:
          the text after <code>Authorization: Bearer</code>.
        </p>
        <label>
          Persona token
          <textarea value={text} onChange={(event) => setText(event.target.value)} rows={4} />
        </label>
        <button type="submit" disabled={!looksLikeToken}>
          Sign in
        </button>
      </form>
    </main>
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
