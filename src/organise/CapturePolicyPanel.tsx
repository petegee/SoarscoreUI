// Who may enter scores for the competition
// (kanban/in-progress/competition-setup.md WI-4). Choosing is local; the
// page's one Save sends one /configure-capture-policy (law 5).

import { Alert, Badge, Button, Group, Radio, Stack, Text, Title } from '@mantine/core'
import type { Schema } from '../api/client'
import { explainCommandFailure } from './explainCommand'
import { PeopleSearch } from './PeopleSearch'
import { usePersonRecord } from './queries'

type Mode = Schema<'CapturePolicyMode'>
type PersonId = Schema<'PersonId'>

export interface Listed {
  id: PersonId
  /** Known when the person came from a search. Otherwise it is looked up. */
  name?: string
}

export function CapturePolicyPanel({
  competition,
  roster,
  mode,
  listed,
  saveError,
  onModeChange,
  onListedChange,
}: {
  competition: Schema<'Competition'>
  roster: Schema<'CompetitionRosterView'>
  mode: Mode
  listed: Listed[]
  saveError: unknown
  onModeChange: (mode: Mode) => void
  onListedChange: (listed: Listed[]) => void
}) {
  // An allow-listed person is usually a competitor, whose name the roster has.
  const rosterName = new Map(roster.entries.map((entry) => [entry.competitorRef.value, entry.name]))
  const competitorName = new Map(
    (competition.competitors ?? []).map((c) => [c.personRef.value, rosterName.get(c.id.value)]),
  )

  return (
    <Stack gap="md">
      <Title order={2} size="h3">
        Who can enter scores
      </Title>

      <Radio.Group value={mode} onChange={(value) => onModeChange(value as Mode)} aria-label="Who can enter scores">
        <Stack gap="sm">
          <Radio
            value="AnyRegisteredPerson"
            label="Anyone registered"
            description="Best when competitors score for each other on their own phones."
          />
          <Radio value="AllowList" label="Only the people I list" />
          <Radio value="OrganisersOnly" label="Organisers only" />
        </Stack>
      </Radio.Group>

      {mode === 'AllowList' && (
        <AllowList listed={listed} onChange={onListedChange} nameOf={(id) => competitorName.get(id.value ?? '')} />
      )}

      {saveError !== undefined && saveError !== null && (
        <Alert color="red" title="Couldn't save">
          {explainCommandFailure(saveError)}
        </Alert>
      )}
    </Stack>
  )
}

function AllowList({
  listed,
  onChange,
  nameOf,
}: {
  listed: Listed[]
  onChange: (listed: Listed[]) => void
  nameOf: (id: PersonId) => string | undefined
}) {
  const isListed = (id: PersonId) => listed.some((person) => person.id.value === id.value)

  return (
    <Stack gap="sm" pl="lg">
      {listed.length === 0 ? (
        <Text size="sm" c="dimmed">
          No one is listed yet, so only organisers could enter scores.
        </Text>
      ) : (
        <Stack gap={4} role="list" aria-label="People who can enter scores">
          {listed.map((person) => (
            <Group key={person.id.value} role="listitem" justify="space-between" wrap="nowrap">
              <Text size="sm">
                {person.name ?? nameOf(person.id) ?? <LookedUpName personId={person.id.value ?? ''} />}
              </Text>
              <Button
                size="compact-sm"
                variant="light"
                color="red"
                onClick={() => onChange(listed.filter((other) => other.id.value !== person.id.value))}
              >
                Remove
              </Button>
            </Group>
          ))}
        </Stack>
      )}
      <PeopleSearch
        label="Add someone to the list"
        renderAction={(person) =>
          isListed(person.id) ? (
            <Badge variant="light">Listed</Badge>
          ) : (
            <Button
              size="compact-sm"
              variant="light"
              aria-label={`List ${person.name}`}
              onClick={() => onChange([...listed, { id: person.id, name: person.name }])}
            >
              List
            </Button>
          )
        }
      />
    </Stack>
  )
}

function LookedUpName({ personId }: { personId: string }) {
  const person = usePersonRecord(personId)
  return <>{person.data?.name ?? (person.isError ? 'Someone (unknown)' : '…')}</>
}
