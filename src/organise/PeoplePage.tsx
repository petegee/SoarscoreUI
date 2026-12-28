// Everyone registered in SoarScore, found by name or email, to look after how
// they sign in (link-sign-in.md WI-1).

import { Stack, Text } from '@mantine/core'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { ButtonLink } from '../shell/links'
import { OrganisersOnly } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { PeopleSearch } from './PeopleSearch'
import { PageTitle } from '../shell/headings'

export function PeoplePage() {
  const me = usePerson()
  usePageTitle('People')

  return (
    <Stack gap="lg" maw={560}>
      <PageTitle order={1}>People</PageTitle>
      {isOrganiser(me) ? (
        <>
          <Text size="sm" c="dimmed">
            Find someone to see how they sign in, or to link another sign-in to them.
          </Text>
          <PeopleSearch
            renderAction={(person) => (
              <ButtonLink
                to="/organise/people/$personId"
                params={{ personId: person.id.value ?? '' }}
                size="compact-sm"
                variant="light"
                aria-label={`Open ${person.name}`}
              >
                Open
              </ButtonLink>
            )}
          />
        </>
      ) : (
        <OrganisersOnly />
      )}
    </Stack>
  )
}
