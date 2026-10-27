// The competition's field: who is entered, entering more, and withdrawing
// (competition-setup.md WI-3). Entering is by searching for someone, or by
// picking them from one of the organiser's pilot groups
// (pilot-groups.md WI-5); either way, one /register-competitor per person
// (law 5), and the competition never records which group was used.

import { Alert, Badge, Button, Group, NativeSelect, Stack, Text, Title } from '@mantine/core'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { explainCommandFailure, explainPilotGroupFailure } from '../common/explainCommand'
import { InlineConfirmRow } from '../shell/InlineConfirm'
import { isFieldFrozen } from './field'
import { PeopleSearch } from './PeopleSearch'
import { usePilotGroup, usePilotGroups, useRegisterCompetitor, useWithdrawCompetitor } from './queries'

type Competitor = Schema<'Competitor'>

export function FieldPanel({
  competitionId,
  competition,
  roster,
}: {
  competitionId: string
  competition: Schema<'Competition'>
  roster: Schema<'CompetitionRosterView'>
}) {
  const competitors = [...(competition.competitors ?? [])].sort((a, b) => a.competitorNumber - b.competitorNumber)
  const nameOf = new Map(roster.entries.map((entry) => [entry.competitorRef.value, entry.name]))
  const enteredPeople = new Set(competitors.map((competitor) => competitor.personRef.value))
  const withdrawn = competitors.filter((competitor) => competitor.withdrawnAt).length

  return (
    <Stack gap="md">
      <div>
        <Title order={2} size="h3">
          Competitors
        </Title>
        <Text size="sm" c="dimmed">
          {competitors.length - withdrawn} entered
          {withdrawn > 0 && `, ${withdrawn} withdrawn`}
        </Text>
      </div>

      {competitors.length === 0 ? (
        <Text c="dimmed">No one is entered yet.</Text>
      ) : (
        <Stack gap={6} role="list" aria-label="Competitors">
          {competitors.map((competitor) => (
            <CompetitorRow
              key={competitor.id.value}
              competitionId={competitionId}
              competitor={competitor}
              name={nameOf.get(competitor.id.value) ?? `Competitor #${competitor.competitorNumber}`}
            />
          ))}
        </Stack>
      )}

      {isFieldFrozen(competition) ? (
        <Alert color="blue" title="Entries are closed">
          The draw has been accepted, so no one else can be entered. You can still withdraw competitors.
        </Alert>
      ) : (
        <Stack gap="lg">
          <PeopleSearch
            label="Enter someone"
            hiddenIds={enteredPeople}
            hiddenNotice="Already entered."
            renderAction={(person) => <EnterButton competitionId={competitionId} person={person} />}
          />
          <EnterFromPilotGroup competitionId={competitionId} enteredPeople={enteredPeople} />
        </Stack>
      )}
    </Stack>
  )
}

function CompetitorRow({
  competitionId,
  competitor,
  name,
}: {
  competitionId: string
  competitor: Competitor
  name: string
}) {
  const withdraw = useWithdrawCompetitor(competitionId)

  return (
    <InlineConfirmRow
      label={name}
      idle={
        competitor.withdrawnAt ? (
          <Badge color="gray" variant="light">
            Withdrawn
          </Badge>
        ) : undefined
      }
      trigger={competitor.withdrawnAt ? undefined : { label: 'Withdraw', ariaLabel: `Withdraw ${name}` }}
      question={`Withdraw ${name} from this competition?`}
      confirm={{ label: 'Yes, withdraw' }}
      pending={withdraw.isPending}
      error={withdraw.isError && explainCommandFailure(withdraw.error)}
      onConfirm={(close) => withdraw.mutate(competitor.id, { onSuccess: close })}
    >
      <Text size="sm">{name}</Text>
    </InlineConfirmRow>
  )
}

/**
 * Entering people from one of the organiser's pilot groups: pick a group,
 * then enter its members one at a time. Offered only once they have a group.
 */
function EnterFromPilotGroup({
  competitionId,
  enteredPeople,
}: {
  competitionId: string
  enteredPeople: ReadonlySet<string | undefined>
}) {
  const groups = usePilotGroups()
  const [choice, setChoice] = useState('')
  const group = usePilotGroup(choice || undefined)

  if (groups.isError) {
    return (
      <Group gap="xs">
        <Text size="sm" c="dimmed">
          Your pilot groups couldn't be loaded.
        </Text>
        <Button size="compact-sm" variant="light" onClick={() => void groups.refetch()}>
          Try again
        </Button>
      </Group>
    )
  }
  if (!groups.data || groups.data.length === 0) return null

  const sorted = [...groups.data].sort((a, b) => a.name.localeCompare(b.name))
  const notEntered = [...(group.data?.members ?? [])]
    .filter((member) => !enteredPeople.has(member.personRef.value))
    .sort((a, b) => a.name.localeCompare(b.name))

  return (
    <Stack gap="sm">
      <NativeSelect
        label="Enter from a pilot group"
        value={choice}
        onChange={(event) => setChoice(event.currentTarget.value)}
        data={[{ value: '', label: 'Choose…' }, ...sorted.map((g) => ({ value: g.id.value ?? '', label: g.name }))]}
      />
      {group.isFetching && !group.data ? (
        <Text size="sm" c="dimmed" role="status">
          Loading the pilot group…
        </Text>
      ) : group.isError ? (
        <Text size="sm" c="red" role="alert">
          {explainPilotGroupFailure(group.error)}
        </Text>
      ) : group.data && group.data.members.length === 0 ? (
        <Text size="sm" c="dimmed">
          No one is in this pilot group yet.
        </Text>
      ) : group.data && notEntered.length === 0 ? (
        <Text size="sm" c="dimmed">
          Everyone in this pilot group is already entered.
        </Text>
      ) : (
        group.data && (
          <Stack gap={4} role="list" aria-label={`Members of ${group.data.name}`}>
            {notEntered.map((member) => (
              <Group key={member.personRef.value} role="listitem" justify="space-between" wrap="nowrap" gap="xs">
                <Text size="sm" fw={500}>
                  {member.name}
                </Text>
                <EnterButton competitionId={competitionId} person={{ id: member.personRef, name: member.name }} />
              </Group>
            ))}
          </Stack>
        )
      )}
    </Stack>
  )
}

/** One /register-competitor, for someone found by search or picked from a pilot group. */
function EnterButton({
  competitionId,
  person,
}: {
  competitionId: string
  person: { id: Schema<'PersonId'>; name: string }
}) {
  const register = useRegisterCompetitor(competitionId)
  return (
    <Stack gap={2} align="flex-end">
      <Button
        size="compact-sm"
        loading={register.isPending}
        aria-label={`Enter ${person.name}`}
        onClick={() => register.mutate(person.id)}
      >
        Enter
      </Button>
      {register.isError && (
        <Text size="xs" c="red" role="alert">
          {explainCommandFailure(register.error)}
        </Text>
      )}
    </Stack>
  )
}
