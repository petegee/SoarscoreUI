import { Alert, Button, Center, Loader, Stack, Text, Title } from '@mantine/core'
import type { ReactNode } from 'react'
import { explainLoadFailure } from './explainLoad'

export function PageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <Center py="xl">
      <Stack align="center" gap="xs" role="status">
        <Loader size="sm" />
        <Text size="sm" c="dimmed">
          {label}
        </Text>
      </Stack>
    </Center>
  )
}

export function LoadFailed({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Alert color="red" title="Couldn't load this">
      <Stack gap="sm" align="flex-start">
        <Text size="sm">{explainLoadFailure(error)}</Text>
        <Button size="xs" variant="light" color="red" onClick={onRetry}>
          Try again
        </Button>
      </Stack>
    </Alert>
  )
}

/** An area someone reached by its URL that isn't theirs to use, explained. */
export function Refused({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Alert color="yellow" title={title}>
      {children}
    </Alert>
  )
}

/** What a non-organiser sees on an organiser's page reached by its URL. */
export function OrganisersOnly() {
  return (
    <Refused title="Organising is for organisers">
      Ask an organiser to give you the Organiser role if you should have it.
    </Refused>
  )
}

/** Stands in for an area whose screens haven't been built yet. */
export function ComingSoon({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack gap="xs">
      <Title order={2} size="h3">
        {title}
      </Title>
      <Text c="dimmed">{children}</Text>
    </Stack>
  )
}
