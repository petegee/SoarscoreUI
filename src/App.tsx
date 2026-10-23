// Signing in, then the app (sign-in-and-identity.md WI-4;
// app-shell-and-navigation.md WI-3). Until the engine says
// who the person is, the sign-in screens show. After that, the routes do.

import { Alert, Button, Container, Group, Loader, Stack, Text, Title } from '@mantine/core'
import { RouterProvider } from '@tanstack/react-router'
import { useEffect, type ReactNode } from 'react'
import { useAuth } from './auth/auth'
import type { AppRouter } from './router'
import { draftOwner, pruneDrafts } from './drafts/store'
import { explainSignInFailure } from './session/explain'
import { PersonContext, useSignOut } from './session/person'
import { useSession } from './session/useSession'
import { usePageTitle } from './shell/pageTitle'

export default function App({ router }: { router: AppRouter }) {
  const auth = useAuth()
  const session = useSession()
  const signOut = useSignOut()

  // On a borrowed phone, the last person's unsaved drafts go as soon as the
  // next one is known; expired ones go at start-up whoever it is
  // (src/drafts/store.ts).
  const personId = session.state === 'signedIn' ? draftOwner(session.person) : undefined
  useEffect(() => {
    pruneDrafts(personId)
  }, [personId])

  if (session.state === 'signedIn') {
    return (
      <PersonContext value={session.person}>
        <RouterProvider router={router} />
      </PersonContext>
    )
  }

  return (
    <SignInFrame>
      {session.state === 'signingIn' && (
        <Group gap="xs" role="status">
          <Loader size="sm" />
          <Text>Signing in…</Text>
        </Group>
      )}
      {session.state === 'signedOut' && (
        <>
          <Text>
            Competition management, score capture and current standings for the SoarScore2 scoring
            engine.
          </Text>
          <Button onClick={auth.signIn} size="md">
            Sign in
          </Button>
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
    </SignInFrame>
  )
}

function SignInFrame({ children }: { children: ReactNode }) {
  usePageTitle()
  return (
    <Container renderRoot={(props) => <main {...props} />} size="xs" py="xl">
      <Stack gap="md" align="flex-start">
        <Title order={1}>SoarscoreUI</Title>
        {children}
      </Stack>
    </Container>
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
      <Alert color="red" title="Couldn't sign you in" w="100%">
        {message}
      </Alert>
      <Group gap="sm">
        {remedy === 'retry' ? (
          <Button onClick={onRetry}>Try again</Button>
        ) : (
          <Button onClick={onSignIn}>Sign in again</Button>
        )}
        <Button variant="default" onClick={onSignOut}>
          Sign out
        </Button>
      </Group>
    </>
  )
}
