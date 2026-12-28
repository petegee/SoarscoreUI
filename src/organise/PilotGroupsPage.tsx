// The organiser's pilot groups: their own short lists of people, kept across
// competitions for entering a field quickly (pilot-groups.md WI-3). The
// engine lists only the caller's groups, so nothing here names an owner.
// Creating sends a name alone; people are added one command each on the
// group's own page (law 5).

import { Button, Group, Stack, Text, TextInput } from '@mantine/core'
import { useNavigate } from '@tanstack/react-router'
import { useState, type SubmitEvent } from 'react'
import { explainCommandFailure } from '../common/explainCommand'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { AnchorLink } from '../shell/links'
import { LoadFailed, OrganisersOnly, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { useCreatePilotGroup, usePilotGroups } from './queries'
import { PageTitle } from '../shell/headings'

export function PilotGroupsPage() {
  const person = usePerson()
  usePageTitle('Pilot groups')
  return (
    <Stack gap="lg" maw={560}>
      <PageTitle order={1}>Pilot groups</PageTitle>
      {isOrganiser(person) ? <PilotGroups /> : <OrganisersOnly />}
    </Stack>
  )
}

function PilotGroups() {
  const groups = usePilotGroups()

  if (groups.isPending) return <PageLoader />
  if (groups.isError) return <LoadFailed error={groups.error} onRetry={() => void groups.refetch()} />

  const sorted = [...groups.data].sort((a, b) => a.name.localeCompare(b.name))
  return (
    <Stack gap="lg">
      <Text size="sm" c="dimmed">
        Your own lists of people, for entering a competition quickly. Only you can see them, and a competition never
        records which group you used.
      </Text>
      {sorted.length === 0 ? (
        <Text c="dimmed">You have no pilot groups yet.</Text>
      ) : (
        <Stack gap="xs" role="list" aria-label="Your pilot groups">
          {sorted.map((group) => (
            <Group key={group.id.value} role="listitem" justify="space-between" wrap="nowrap" gap="xs">
              <AnchorLink
                to="/organise/pilot-groups/$pilotGroupId"
                params={{ pilotGroupId: group.id.value ?? '' }}
                fw={500}
              >
                {group.name}
              </AnchorLink>
              <Text size="sm" c="dimmed">
                {group.members.length} {group.members.length === 1 ? 'person' : 'people'}
              </Text>
            </Group>
          ))}
        </Stack>
      )}
      <CreateGroupForm />
    </Stack>
  )
}

/**
 * One /create-pilot-group, with no members yet; the new group opens next, to
 * add people to. No group exists yet, so a refusal reads as any command's.
 */
function CreateGroupForm() {
  const navigate = useNavigate()
  const create = useCreatePilotGroup()
  const [name, setName] = useState('')

  function submit(event: SubmitEvent) {
    event.preventDefault()
    create.mutate(name, {
      onSuccess: ({ value }) =>
        void navigate({ to: '/organise/pilot-groups/$pilotGroupId', params: { pilotGroupId: value.value ?? '' } }),
    })
  }

  return (
    <form onSubmit={submit} aria-label="New pilot group">
      <Stack gap="xs">
        <TextInput
          label="New pilot group name"
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
          error={create.isError && explainCommandFailure(create.error)}
        />
        <Group gap="xs">
          <Button type="submit" loading={create.isPending}>
            Create pilot group
          </Button>
        </Group>
      </Stack>
    </form>
  )
}
