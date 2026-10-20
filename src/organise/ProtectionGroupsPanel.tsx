// The draw's protection groups: named sets of competitors the generated
// draw keeps apart (kanban/completed/protection-groups.md WI-2). Defining
// has no phase gate; membership edits close while a live phase exists (WI-3).

import { Alert, Badge, Button, Group, NativeSelect, Stack, Text, TextInput, Title } from '@mantine/core'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { ButtonLink } from '../shell/links'
import { livePhase } from './draw'
import { explainCommandFailure } from './explainCommand'
import { useAddProtectionGroupMember, useDefineProtectionGroup, useRemoveProtectionGroupMember } from './queries'

type Competition = Schema<'Competition'>
type Roster = Schema<'CompetitionRosterView'>

export function ProtectionGroupsPanel({
  competitionId,
  competition,
  roster,
}: {
  competitionId: string
  competition: Competition
  roster: Roster
}) {
  const groups = [...(competition.protectionGroups ?? [])].sort((a, b) => a.name.localeCompare(b.name))
  const frozen = livePhase(competition) !== undefined

  return (
    <Stack gap="md">
      <div>
        <Title order={2} size="h3">
          Protection groups
        </Title>
        <Text size="sm" c="dimmed">
          {groups.length === 0 ? 'None defined yet' : `${groups.length} ${groups.length === 1 ? 'group' : 'groups'}`}
        </Text>
      </div>

      {frozen && (
        <Alert color="blue" title="Membership is frozen">
          <Stack gap="xs" align="flex-start">
            <Text size="sm">
              Membership is frozen while a draw exists. Reject the draw first, then edit, then redraw.
            </Text>
            <ButtonLink
              to="/competitions/$competitionId/organise/draw"
              params={{ competitionId }}
              size="sm"
              variant="light"
            >
              See the draw
            </ButtonLink>
          </Stack>
        </Alert>
      )}

      {groups.length === 0 ? (
        <Text c="dimmed">No protection groups yet.</Text>
      ) : (
        <Stack gap="md" role="list" aria-label="Protection groups">
          {groups.map((group) => (
            <ProtectionGroupBlock
              key={group.id.value}
              competitionId={competitionId}
              competition={competition}
              roster={roster}
              group={group}
              frozen={frozen}
            />
          ))}
        </Stack>
      )}

      <DefineGroupForm competitionId={competitionId} frozen={frozen} />
    </Stack>
  )
}

function ProtectionGroupBlock({
  competitionId,
  competition,
  roster,
  group,
  frozen,
}: {
  competitionId: string
  competition: Competition
  roster: Roster
  group: Schema<'ProtectionGroup'>
  frozen: boolean
}) {
  const nameOf = new Map(roster.entries.map((entry) => [entry.competitorRef.value, entry.name]))
  const memberIds = (competition.protectionGroupMemberships ?? [])
    .filter((membership) => membership.groupRef.value === group.id.value)
    .map((membership) => membership.competitorRef.value)
    .filter((id): id is string => id !== undefined)
  const members = [...new Set(memberIds)].sort()
  // A team-linked group is otherwise ordinary (D6); the link only labels it.
  const teamRef = group.scoringTeamRef?.value
  const teamName =
    teamRef === undefined
      ? undefined
      : (competition.scoringTeams ?? []).find((team) => team.id.value === teamRef)?.name

  return (
    <Stack gap="xs" role="listitem" aria-label={group.name}>
      <Group gap="xs" wrap="wrap">
        <Text fw={500}>{group.name}</Text>
        {teamName !== undefined && (
          <Text size="sm" c="dimmed">
            keeps the {teamName} scoring team apart
          </Text>
        )}
      </Group>
      {members.length === 0 ? (
        <Text size="sm" c="dimmed">
          No one in this group yet.
        </Text>
      ) : (
        <Stack gap={6} role="list" aria-label={`Members of ${group.name}`}>
          {members.map((competitorId) => (
            <MemberRow
              key={competitorId}
              competitionId={competitionId}
              competition={competition}
              nameOf={nameOf}
              competitorId={competitorId}
              group={group}
              frozen={frozen}
            />
          ))}
        </Stack>
      )}
      {!frozen && (
        <AddMemberPicker
          competitionId={competitionId}
          competition={competition}
          nameOf={nameOf}
          group={group}
        />
      )}
    </Stack>
  )
}

function MemberRow({
  competitionId,
  competition,
  nameOf,
  competitorId,
  group,
  frozen,
}: {
  competitionId: string
  competition: Competition
  nameOf: Map<string | undefined, string>
  competitorId: string
  group: Schema<'ProtectionGroup'>
  frozen: boolean
}) {
  const [confirming, setConfirming] = useState(false)
  const remove = useRemoveProtectionGroupMember(competitionId)

  const competitor = (competition.competitors ?? []).find((c) => c.id.value === competitorId)
  const personName = nameOf.get(competitorId) ?? `Competitor #${competitor?.competitorNumber ?? '?'}`
  const label =
    nameOf.get(competitorId) !== undefined && competitor !== undefined
      ? `${competitor.competitorNumber} ${personName}`
      : personName
  const withdrawn = competitor?.withdrawnAt != null

  return (
    <Stack gap={2} role="listitem" aria-label={label}>
      <Group justify="space-between" wrap="nowrap" gap="xs">
        <Group gap="xs" wrap="nowrap">
          <Text size="sm">{label}</Text>
          {withdrawn && (
            <Badge color="gray" variant="light">
              Withdrawn
            </Badge>
          )}
        </Group>
        {!frozen &&
          (confirming ? (
            <Group gap={4} wrap="nowrap">
              <Button
                size="compact-sm"
                color="red"
                loading={remove.isPending}
                aria-label={`Yes, remove ${personName} from ${group.name}`}
                onClick={() =>
                  remove.mutate(
                    { competitorRef: { value: competitorId }, groupRef: group.id },
                    { onSuccess: () => setConfirming(false) },
                  )
                }
              >
                Yes, remove
              </Button>
              <Button size="compact-sm" variant="default" onClick={() => setConfirming(false)}>
                No
              </Button>
            </Group>
          ) : (
            <Button
              size="compact-sm"
              variant="light"
              color="red"
              aria-label={`Remove ${personName} from ${group.name}`}
              onClick={() => setConfirming(true)}
            >
              Remove
            </Button>
          ))}
      </Group>
      {confirming && !remove.isError && (
        <Text size="xs" c="dimmed">
          Remove {personName} from {group.name}?
        </Text>
      )}
      {remove.isError && (
        <Text size="xs" c="red" role="alert">
          {explainCommandFailure(remove.error)}
        </Text>
      )}
    </Stack>
  )
}

function AddMemberPicker({
  competitionId,
  competition,
  nameOf,
  group,
}: {
  competitionId: string
  competition: Competition
  nameOf: Map<string | undefined, string>
  group: Schema<'ProtectionGroup'>
}) {
  const add = useAddProtectionGroupMember(competitionId)
  const [choice, setChoice] = useState('')

  const inThisGroup = new Set(
    (competition.protectionGroupMemberships ?? [])
      .filter((membership) => membership.groupRef.value === group.id.value)
      .map((membership) => membership.competitorRef.value),
  )
  const offerable = [...(competition.competitors ?? [])]
    .filter((competitor) => !competitor.withdrawnAt)
    .filter((competitor) => !inThisGroup.has(competitor.id.value))
    .sort((a, b) => a.competitorNumber - b.competitorNumber)

  if (offerable.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        Everyone entered is already in this group.
      </Text>
    )
  }

  return (
    <Stack gap={4}>
      <NativeSelect
        label="Competitor"
        value={choice}
        onChange={(event) => setChoice(event.currentTarget.value)}
        data={[
          { value: '', label: 'Choose…' },
          ...offerable.map((competitor) => ({
            value: competitor.id.value ?? '',
            label:
              nameOf.get(competitor.id.value) ?? `Competitor #${competitor.competitorNumber}`,
          })),
        ]}
      />
      <Group gap="xs">
        <Button
          size="compact-sm"
          disabled={!choice}
          loading={add.isPending}
          aria-label={`Add to ${group.name}`}
          onClick={() =>
            add.mutate(
              { competitorRef: { value: choice }, groupRef: group.id },
              { onSuccess: () => setChoice('') },
            )
          }
        >
          Add
        </Button>
      </Group>
      {add.isError && (
        <Text size="xs" c="red" role="alert">
          {explainCommandFailure(add.error)}
        </Text>
      )}
    </Stack>
  )
}

function DefineGroupForm({ competitionId, frozen }: { competitionId: string; frozen: boolean }) {
  const define = useDefineProtectionGroup(competitionId)
  const [name, setName] = useState('')

  return (
    <Stack gap="xs">
      <TextInput
        label="Group name"
        value={name}
        onChange={(event) => setName(event.currentTarget.value)}
      />
      {frozen && (
        <Text size="sm" c="dimmed">
          A group defined now only affects the next draw.
        </Text>
      )}
      <Group gap="xs">
        <Button
          loading={define.isPending}
          onClick={() => define.mutate(name, { onSuccess: () => setName('') })}
        >
          Add group
        </Button>
      </Group>
      {define.isError && (
        <Text size="xs" c="red" role="alert">
          {explainCommandFailure(define.error)}
        </Text>
      )}
    </Stack>
  )
}
