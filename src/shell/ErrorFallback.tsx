// What a render error shows instead of a blank page (engineering-rigour.md
// WI-4): plain words and a way back. The router's default error component
// covers every route, inside the shell where it still renders; the app
// boundary in main.tsx covers everything else, sign-in included, where there
// is no router to go Home with.

import { Button, Code, Container, Group, Stack, Text } from '@mantine/core'
import type { ErrorComponentProps } from '@tanstack/react-router'
import { Component, type ReactNode } from 'react'
import { ButtonLink } from './links'
import { usePageTitle } from './pageTitle'
import { PageTitle } from './headings'

function ErrorFallback({ error, home, onRetry }: { error: unknown; home: boolean; onRetry?: () => void }) {
  usePageTitle('Something went wrong')
  return (
    <Stack gap="sm" align="flex-start">
      <PageTitle order={1}>Something went wrong</PageTitle>
      <Text>
        This page hit a problem it didn't expect. Anything SoarScore has already saved is safe.
        {home ? ' Try again, or go back to the competitions.' : ' Reload the page to try again.'}
      </Text>
      <Group gap="sm">
        {/* In place first: a full reload may mean signing in again. */}
        {onRetry && <Button onClick={onRetry}>Try again</Button>}
        <Button variant={onRetry ? 'default' : 'filled'} onClick={() => window.location.reload()}>
          Reload
        </Button>
        {home && (
          <ButtonLink to="/competitions" variant="default">
            See all competitions
          </ButtonLink>
        )}
      </Group>
      {import.meta.env.DEV && (
        <Code block w="100%">
          {error instanceof Error ? (error.stack ?? error.message) : String(error)}
        </Code>
      )}
    </Stack>
  )
}

/** The router's `defaultErrorComponent`: a route's render error, with Try again and Home still working. */
export function RouteError({ error, reset }: ErrorComponentProps) {
  return <ErrorFallback error={error} home onRetry={reset} />
}

/** The last line, above the router: React needs a class for this. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, { error: unknown; failed: boolean }> {
  state = { error: undefined as unknown, failed: false }

  static getDerivedStateFromError(error: unknown) {
    return { error, failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <Container renderRoot={(props) => <main {...props} />} size="sm" py="xl">
        <ErrorFallback error={this.state.error} home={false} />
      </Container>
    )
  }
}
