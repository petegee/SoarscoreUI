import { Stack, Text } from '@mantine/core'
import { ButtonLink } from './links'
import { usePageTitle } from './pageTitle'
import { PageTitle } from './headings'

export function NotFound({ what = 'page' }: { what?: string }) {
  const heading = what === 'page' ? 'Page not found' : `${capitalise(what)} not found`
  usePageTitle(heading)
  return (
    <Stack gap="sm" align="flex-start">
      <PageTitle order={1}>{heading}</PageTitle>
      <Text c="dimmed">The link may be old, or mistyped.</Text>
      <ButtonLink to="/competitions" variant="light">
        See all competitions
      </ButtonLink>
    </Stack>
  )
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
