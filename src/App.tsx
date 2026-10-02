// The signed-in landing (kanban/in-progress/sign-in-and-identity.md WI-4).
// It uses plain markup until backlog/app-shell-and-navigation.md brings the
// UI kit and the areas.

import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from './auth/auth'
import { explainSignInFailure } from './session/explain'
import { useSession, type Person } from './session/useSession'

export default function App() {
  const auth = useAuth()
  const session = useSession()
  const queryClient = useQueryClient()

  function signOut() {
    queryClient.clear()
    auth.signOut()
  }

  return (
    <main>
      <h1>SoarscoreUI</h1>
      {session.state === 'signingIn' && <p role="status">Signing in…</p>}
      {session.state === 'signedOut' && (
        <>
          <p>
            Competition management, score capture and current standings for the SoarScore2 scoring
            engine.
          </p>
          <button type="button" onClick={auth.signIn}>
            Sign in
          </button>
        </>
      )}
      {session.state === 'failed' && (
        <SignInFailed
          error={session.error}
          onRetry={session.retry}
          onSignIn={auth.signIn}
          onSignOut={signOut}
        />
      )}
      {session.state === 'signedIn' && <SignedIn person={session.person} onSignOut={signOut} />}
    </main>
  )
}

function SignedIn({ person, onSignOut }: { person: Person; onSignOut: () => void }) {
  return (
    <>
      <p>
        Signed in as <strong>{person.name ?? 'you'}</strong>
        {' · '}
        {person.roles.length > 0 ? person.roles.join(', ') : 'no role yet'}
      </p>
      <button type="button" onClick={onSignOut}>
        Sign out
      </button>
      <p>The competition screens are on their way.</p>
    </>
  )
}

function SignInFailed({
  error,
  onRetry,
  onSignIn,
  onSignOut,
}: {
  error: unknown
  onRetry: () => void
  onSignIn: () => void
  onSignOut: () => void
}) {
  const { message, remedy } = explainSignInFailure(error)
  return (
    <>
      <div role="alert">
        <h2>Couldn't sign you in</h2>
        <p>{message}</p>
      </div>
      {remedy === 'retry' ? (
        <button type="button" onClick={onRetry}>
          Try again
        </button>
      ) : (
        <button type="button" onClick={onSignIn}>
          Sign in again
        </button>
      )}{' '}
      <button type="button" onClick={onSignOut}>
        Sign out
      </button>
    </>
  )
}
