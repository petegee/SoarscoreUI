// Set up · Field (director-prepare-and-draw.md WI-3): who is entered, in a
// sortable table, with entering and withdrawing. Entering is by searching for
// someone, or by picking them from one of the organiser's pilot groups
// (pilot-groups.md WI-5); either way, one /register-competitor per person
// (law 5), and the competition never records which group was used. Withdrawing
// is one /withdraw-competitor. This is not a settings page: nothing batches.

import { Alert, Badge, Button, Group, NativeSelect, Stack, Table, Text, UnstyledButton } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { explainCommandFailure, explainPilotGroupFailure } from '../common/explainCommand'
import { useCompetitionRecord, useRoster } from '../common/queries'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { InlineConfirmRow } from '../shell/InlineConfirm'
import { LoadFailed, OrganisersOnly, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { isFieldFrozen } from './field'
import { NextStep } from './NextStep'
import { PeopleSearch } from './PeopleSearch'
import { usePilotGroup, usePilotGroups, useRegisterCompetitor, useWithdrawCompetitor } from './queries'
import { PageTitle } from '../shell/headings'

type Competitor = Schema<'Competitor'>
type SortKey = 'number' | 'name'

export function PrepareFieldPage() {
  const { competitionId } = useParams({ strict: false })
  const person = usePerson()
  usePageTitle('Field')
  if (!isOrganiser(person)) return <OrganisersOnly />
  return (
    <Stack gap="lg">
      <Field competitionId={competitionId ?? ''} />
      <NextStep after="organise/field" />
    </Stack>
  )
}

function Field({ competitionId }: { competitionId: string }) {
  const record = useCompetitionRecord(competitionId)
  const roster = useRoster(competitionId)

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (record.isPending || roster.isPending) return <PageLoader label="Loading the field…" />

  return <FieldTable competitionId={competitionId} competition={record.data.competition} roster={roster.data} />
}

function FieldTable({
  competitionId,
  competition,
  roster,
}: {
  competitionId: string
  competition: Schema<'Competition'>
  roster: Schema<'CompetitionRosterView'>
}) {
  // Sort order is component state: returning to the page starts by number
  // again (kanban/tech-debt.md, "The field table forgets its sort").
  const [sort, setSort] = useState<SortKey>('number')
  const nameOf = new Map(roster.entries.map((entry) => [entry.competitorRef.value, entry.name]))
  const nameFor = (competitor: Competitor) =>
    nameOf.get(competitor.id.value) ?? `Competitor #${competitor.competitorNumber}`
  const competitors = [...(competition.competitors ?? [])].sort((a, b) =>
    sort === 'number' ? a.competitorNumber - b.competitorNumber : nameFor(a).localeCompare(nameFor(b)),
  )
  const enteredPeople = new Set(competitors.map((competitor) => competitor.personRef.value))
  const withdrawn = competitors.filter((competitor) => competitor.withdrawnAt).length

  return (
    <Stack gap="md">
      <div>
        <PageTitle>Field</PageTitle>
        <Text size="sm" c="dimmed">
          {competitors.length - withdrawn} entered
          {withdrawn > 0 && `, ${withdrawn} withdrawn`}
        </Text>
      </div>

      {competitors.length === 0 ? (
        <Text c="dimmed">No one is entered yet.</Text>
      ) : (
        <Table.ScrollContainer minWidth={480}>
          <Table aria-label="Competitors">
            <Table.Thead>
              <Table.Tr>
                <Table.Th aria-sort={sort === 'number' ? 'ascending' : 'none'}>
                  <UnstyledButton onClick={() => setSort('number')}>Number</UnstyledButton>
                </Table.Th>
                <Table.Th aria-sort={sort === 'name' ? 'ascending' : 'none'}>
                  <UnstyledButton onClick={() => setSort('name')}>Name</UnstyledButton>
                </Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th>Withdraw</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {competitors.map((competitor) => {
                const name = nameFor(competitor)
                return (
                  <Table.Tr key={competitor.id.value}>
                    <Table.Td>{competitor.competitorNumber}</Table.Td>
                    <Table.Td>{name}</Table.Td>
                    <Table.Td>
                      {competitor.withdrawnAt ? (
                        <Badge color="gray" variant="light">
                          Withdrawn
                        </Badge>
                      ) : (
                        <Text size="sm">Entered</Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      {!competitor.withdrawnAt && (
                        <WithdrawCell competitionId={competitionId} competitor={competitor} name={name} />
                      )}
                    </Table.Td>
                  </Table.Tr>
                )
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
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

/** The table's inline withdraw: the InlineConfirmRow pattern, but as a cell group rather than a list row. */
function WithdrawCell({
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
      role="group"
      label={`Withdraw ${name}`}
      wrap="wrap"
      trigger={{ label: 'Withdraw', ariaLabel: `Withdraw ${name}` }}
      question={`Withdraw ${name} from this competition?`}
      confirm={{ label: 'Yes, withdraw', ariaLabel: `Yes, withdraw ${name}` }}
      pending={withdraw.isPending}
      error={withdraw.isError && explainCommandFailure(withdraw.error)}
      onConfirm={(close) => withdraw.mutate(competitor.id, { onSuccess: close })}
    >
      <></>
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
          <Stack gap="2xs" role="list" aria-label={`Members of ${group.data.name}`}>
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
    <Stack gap="3xs" align="flex-end">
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
