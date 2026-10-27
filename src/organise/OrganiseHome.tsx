// The organiser's work that isn't tied to one competition
// (competition-setup.md WI-5), and their pilot groups (pilot-groups.md WI-3).

import { Group, Stack, Text, Title } from '@mantine/core'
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
          <Group gap="xs">
            <ButtonLink to="/organise/new-competition">New competition</ButtonLink>
            <ButtonLink to="/organise/pilot-groups" variant="light">
              Pilot groups
            </ButtonLink>
          </Group>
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
