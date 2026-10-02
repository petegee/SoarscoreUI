import { Stack, Text, Title } from '@mantine/core'
import { ButtonLink } from './links'

export function NotFound({ what = 'page' }: { what?: string }) {
  return (
    <Stack gap="sm" align="flex-start">
      <Title order={1} size="h2">
        {what === 'page' ? 'Page not found' : `${capitalise(what)} not found`}
      </Title>
      <Text c="dimmed">The link may be old, or mistyped.</Text>
      <ButtonLink to="/" variant="light">
        See all competitions
      </ButtonLink>
    </Stack>
  )
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
