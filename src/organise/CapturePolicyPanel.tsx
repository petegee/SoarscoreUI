// Who may enter scores for the competition
// (kanban/in-progress/competition-setup.md WI-4). Choosing is local; Save
// sends one /configure-capture-policy (law 5).

import { Alert, Badge, Button, Group, Radio, Stack, Text, Title } from '@mantine/core'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { explainCommandFailure } from './explainCommand'
import { PeopleSearch } from './PeopleSearch'
import { useConfigureCapturePolicy, usePersonRecord } from './queries'

type Mode = Schema<'CapturePolicyMode'>
type PersonId = Schema<'PersonId'>

interface Listed {
  id: PersonId
  /** Known when the person came from a search. Otherwise it is looked up. */
  name?: string
}

export function CapturePolicyPanel({
  competitionId,
  competition,
  roster,
}: {
  competitionId: string
  competition: Schema<'Competition'>
  roster: Schema<'CompetitionRosterView'>
}) {
  const saved = competition.capturePolicy ?? null
  // Unset means organisers only. Scorers on their own phones need more, so
  // the form starts on "anyone registered"; nothing is saved until Save.
  const [mode, setMode] = useState<Mode>(saved?.mode ?? 'AnyRegisteredPerson')
  const [listed, setListed] = useState<Listed[]>(() => (saved?.capturers ?? []).map((id) => ({ id })))
  const configure = useConfigureCapturePolicy(competitionId)

  const capturers = mode === 'AllowList' ? listed.map((person) => person.id) : []
  const changed =
    !saved || saved.mode !== mode || ids(saved.capturers).join() !== ids(capturers).join()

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

      {!saved && (
        <Alert color="yellow" title="Not chosen yet">
          Until you save a choice, only organisers can enter scores.
        </Alert>
      )}

      <Radio.Group value={mode} onChange={(value) => setMode(value as Mode)} aria-label="Who can enter scores">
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
        <AllowList
          listed={listed}
          onChange={setListed}
          nameOf={(id) => competitorName.get(id.value ?? '')}
        />
      )}

      {configure.isError && (
        <Alert color="red" title="Couldn't save">
          {explainCommandFailure(configure.error)}
        </Alert>
      )}
      <Group gap="sm">
        <Button
          disabled={!changed}
          loading={configure.isPending}
          onClick={() => configure.mutate({ mode, capturers })}
        >
          Save
        </Button>
        {configure.isSuccess && !changed && (
          <Text size="sm" c="dimmed" role="status">
            Saved.
          </Text>
        )}
      </Group>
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
                variant="subtle"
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

function ids(personIds: readonly PersonId[]): string[] {
  return personIds.map((id) => id.value ?? '').sort()
}
