// The organiser's work that isn't tied to one competition
// (competition-setup.md WI-5).

import { Stack, Text, Title } from '@mantine/core'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { ButtonLink } from '../shell/links'
import { OrganisersOnly } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'

export function OrganiseHome() {
  const person = usePerson()
  usePageTitle('Organise')
  return (
    <Stack gap="lg">
      <Title order={1} size="h2">
        Organise
      </Title>
      {isOrganiser(person) ? (
        <Stack gap="xs" align="flex-start">
          <ButtonLink to="/organise/new-competition">New competition</ButtonLink>
          <Text size="sm" c="dimmed">
            To set up an existing competition, open it from Competitions and choose Organise.
          </Text>
        </Stack>
      ) : (
        <OrganisersOnly />
      )}
    </Stack>
  )
}
