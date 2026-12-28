// One pilot group: its members, adding and removing them, renaming and
// deleting the group (pilot-groups.md WI-4). Each is one command (law 5).
// Adding someone uses the person search, where registering someone new is
// its own command too. A group deleted elsewhere, or not the caller's, says so
// rather than showing what it last knew.

import { Button, Group, Stack, Text, TextInput } from '@mantine/core'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from '@tanstack/react-router'
import { useState, type SubmitEvent } from 'react'
import type { Schema } from '../api/client'
import { isApiError } from '../api/errors'
import { explainPilotGroupFailure } from '../common/explainCommand'
import { queryKeys } from '../common/queries'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { InlineConfirm, InlineConfirmRow } from '../shell/InlineConfirm'
import { AnchorLink } from '../shell/links'
import { LoadFailed, OrganisersOnly, PageLoader, Refused } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { PeopleSearch, type PersonSummary } from './PeopleSearch'
import {
  useAddPilotGroupMember,
  useDeletePilotGroup,
  usePilotGroup,
  useRemovePilotGroupMember,
  useRenamePilotGroup,
} from './queries'
import { PageTitle } from '../shell/headings'

type PilotGroupView = Schema<'PilotGroupView'>

export function PilotGroupPage() {
  const { pilotGroupId } = useParams({ from: '/organise/pilot-groups/$pilotGroupId' })
  const person = usePerson()
  const group = usePilotGroup(isOrganiser(person) ? pilotGroupId : undefined)
  usePageTitle(group.data?.name, 'Pilot groups')

  return (
    <Stack gap="lg" maw={560}>
      <AnchorLink to="/organise/pilot-groups" size="sm">
        All pilot groups
      </AnchorLink>
      {!isOrganiser(person) ? (
        <OrganisersOnly />
      ) : group.isError && isApiError(group.error, 'pilotGroup.notFound') ? (
        <Refused title="This pilot group is gone">It has been deleted. The people in it are not affected.</Refused>
      ) : group.isError && isApiError(group.error, 'auth.forbidden') ? (
        <Refused title="This pilot group isn't yours">
          Pilot groups are seen only by the organiser who keeps them.
        </Refused>
      ) : group.isError ? (
        <LoadFailed error={group.error} onRetry={() => void group.refetch()} />
      ) : group.isPending ? (
        <PageLoader />
      ) : (
        <PilotGroupDetail pilotGroupId={pilotGroupId} group={group.data} />
      )}
    </Stack>
  )
}

function PilotGroupDetail({ pilotGroupId, group }: { pilotGroupId: string; group: PilotGroupView }) {
  const members = [...group.members].sort((a, b) => a.name.localeCompare(b.name))
  const memberIds = new Set(members.map((member) => member.personRef.value))

  return (
    <Stack gap="lg">
      <div>
        <PageTitle order={1}>{group.name}</PageTitle>
        <Text size="sm" c="dimmed">
          {members.length === 0 ? 'No one yet' : `${members.length} ${members.length === 1 ? 'person' : 'people'}`}
        </Text>
      </div>

      {members.length > 0 && (
        <Stack gap="2xs" role="list" aria-label={`Members of ${group.name}`}>
          {members.map((member) => (
            <MemberRow key={member.personRef.value} pilotGroupId={pilotGroupId} group={group} member={member} />
          ))}
        </Stack>
      )}

      <PeopleSearch
        label="Add someone"
        hiddenIds={memberIds}
        hiddenNotice="Already a member."
        renderAction={(person) => <AddButton pilotGroupId={pilotGroupId} person={person} />}
      />

      <RenameForm key={group.name} pilotGroupId={pilotGroupId} name={group.name} />
      <DeleteGroup pilotGroupId={pilotGroupId} name={group.name} />
    </Stack>
  )
}

function MemberRow({
  pilotGroupId,
  group,
  member,
}: {
  pilotGroupId: string
  group: PilotGroupView
  member: Schema<'PilotGroupMemberView'>
}) {
  const remove = useRemovePilotGroupMember(pilotGroupId)
  return (
    <InlineConfirmRow
      label={member.name}
      trigger={{ label: 'Remove', ariaLabel: `Remove ${member.name} from ${group.name}` }}
      question={`Remove ${member.name} from ${group.name}?`}
      confirm={{ label: 'Yes, remove', ariaLabel: `Yes, remove ${member.name} from ${group.name}` }}
      pending={remove.isPending}
      error={remove.isError && explainPilotGroupFailure(remove.error)}
      onConfirm={(close) => remove.mutate(member.personRef, { onSuccess: close })}
    >
      <Text size="sm">{member.name}</Text>
    </InlineConfirmRow>
  )
}

function AddButton({ pilotGroupId, person }: { pilotGroupId: string; person: PersonSummary }) {
  const add = useAddPilotGroupMember(pilotGroupId)
  return (
    <Stack gap="3xs" align="flex-end">
      <Button
        size="compact-sm"
        loading={add.isPending}
        aria-label={`Add ${person.name}`}
        onClick={() => add.mutate(person.id)}
      >
        Add
      </Button>
      {add.isError && (
        <Text size="xs" c="red" role="alert">
          {explainPilotGroupFailure(add.error)}
        </Text>
      )}
    </Stack>
  )
}

/** One /rename-pilot-group. Its draft starts from the group's name, and starts again when the name changes. */
function RenameForm({ pilotGroupId, name }: { pilotGroupId: string; name: string }) {
  const rename = useRenamePilotGroup(pilotGroupId)
  const [draft, setDraft] = useState(name)

  function submit(event: SubmitEvent) {
    event.preventDefault()
    rename.mutate(draft)
  }

  return (
    <form onSubmit={submit} aria-label="Rename the pilot group">
      <Stack gap="xs">
        <TextInput
          label="Pilot group name"
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
          error={rename.isError && explainPilotGroupFailure(rename.error)}
        />
        <Group gap="xs">
          <Button type="submit" variant="light" loading={rename.isPending} disabled={draft === name}>
            Rename
          </Button>
        </Group>
      </Stack>
    </form>
  )
}

/**
 * One /delete-pilot-group, after asking; the list opens next. Once this page
 * has gone, the group's last read is dropped, so a later visit or a field
 * panel's picker never shows its old members.
 */
function DeleteGroup({ pilotGroupId, name }: { pilotGroupId: string; name: string }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const remove = useDeletePilotGroup(pilotGroupId)
  const [confirming, setConfirming] = useState(false)

  if (!confirming) {
    return (
      <Group>
        <Button variant="light" color="red" onClick={() => setConfirming(true)}>
          Delete pilot group…
        </Button>
      </Group>
    )
  }

  return (
    <InlineConfirm
      title={`Delete ${name}?`}
      color="red"
      confirm={{ label: 'Yes, delete', color: 'red' }}
      pending={remove.isPending}
      errors={[remove.isError && explainPilotGroupFailure(remove.error)]}
      onConfirm={() =>
        remove.mutate(undefined, {
          onSuccess: () =>
            void navigate({ to: '/organise/pilot-groups' }).then(() =>
              queryClient.removeQueries({ queryKey: queryKeys.pilotGroup(pilotGroupId) }),
            ),
        })
      }
      onCancel={() => setConfirming(false)}
    >
      <Text size="sm">
        Only the list goes. The people in it, and any competition they are entered in, stay as they are.
      </Text>
    </InlineConfirm>
  )
}
