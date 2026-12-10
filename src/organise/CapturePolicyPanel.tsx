// Who may enter scores for the competition
// (competition-setup.md WI-4). Choosing is local; the
// page's one Save sends one /configure-capture-policy (law 5).

import { Alert, Badge, Button, Group, Radio, Stack, Text, Title } from '@mantine/core'
import type { Schema } from '../api/client'
import { isAccepted, livePhase } from './draw'
import { explainCommandFailure } from '../common/explainCommand'
import { PeopleSearch } from './PeopleSearch'
import { usePersonRecord } from './queries'

type Mode = Schema<'CapturePolicyMode'>
type PersonId = Schema<'PersonId'>

/**
 * The modes the panel offers. A competition stored with any other value (the
 * engine removed `AnyRegisteredPerson`) matches no radio, so it is flagged
 * rather than silently rewritten. Hand-maintained on purpose: when the
 * regenerated schema drops `AnyRegisteredPerson` this compiles unchanged, and
 * a future engine-added mode would slip into the "no longer offered" alert
 * instead of failing `tsc` — revisit the list when the schema next changes.
 */
const OFFERED_MODES: Mode[] = ['CompetitorsOnly', 'OwnEntryOnly', 'AllowList', 'OrganisersOnly']
const offered = (mode: Mode) => OFFERED_MODES.includes(mode)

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
  const phase = livePhase(competition)
  const frozen = phase !== undefined && isAccepted(phase)

  if (frozen) {
    const saved = competition.capturePolicy ?? null
    return (
      <Stack gap="md">
        <Title order={2} size="h3">
          Who can enter scores
        </Title>
        {saved === null && (
          <Text size="sm" c="dimmed">
            Never chosen: only organisers can enter scores.
          </Text>
        )}
        {saved !== null && !offered(saved.mode) && (
          <Alert color="yellow" role="alert" title="Saved setting no longer offered">
            This competition is saved with a capture setting SoarScore no longer offers. The draw has been accepted, so
            it can no longer be changed.
          </Alert>
        )}
        <Radio.Group value={saved?.mode ?? ''} aria-label="Who can enter scores">
          <Stack gap="sm">
            <Radio
              value="CompetitorsOnly"
              label="Only competitors in this competition"
              description="Any entered pilot can score anyone — no list to maintain. Withdrawn pilots can't."
              disabled
            />
            <Radio
              value="OwnEntryOnly"
              label="Pilots enter only their own scores"
              description="Each competitor can only enter their own entry, and sees only their own pilots."
              disabled
            />
            <Radio value="AllowList" label="Only the people I list" disabled />
            <Radio value="OrganisersOnly" label="Organisers only" disabled />
          </Stack>
        </Radio.Group>
        {saved?.mode === 'AllowList' && (
          <FrozenList capturers={saved.capturers} nameOf={(id) => competitorName.get(id.value ?? '')} />
        )}
        <Text size="sm" c="dimmed">
          The draw has been accepted, so who can enter scores can no longer be changed.
        </Text>
      </Stack>
    )
  }

  return (
    <Stack gap="md">
      <Title order={2} size="h3">
        Who can enter scores
      </Title>

      {!offered(mode) && (
        <Alert color="yellow" role="alert" title="Saved setting no longer offered">
          This competition is saved with a capture setting SoarScore no longer offers. Choose who can enter scores.
        </Alert>
      )}

      <Radio.Group value={mode} onChange={(value) => onModeChange(value)} aria-label="Who can enter scores">
        <Stack gap="sm">
          <Radio
            value="CompetitorsOnly"
            label="Only competitors in this competition"
            description="Any entered pilot can score anyone — no list to maintain. Withdrawn pilots can't."
          />
          <Radio
            value="OwnEntryOnly"
            label="Pilots enter only their own scores"
            description="Each competitor can only enter their own entry, and sees only their own pilots."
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

function FrozenList({ capturers, nameOf }: { capturers: PersonId[]; nameOf: (id: PersonId) => string | undefined }) {
  if (capturers.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        No one is listed, so only organisers can enter scores.
      </Text>
    )
  }
  return (
    <Stack gap={4} role="list" aria-label="People who can enter scores">
      {capturers.map((id) => (
        <Text key={id.value} size="sm" role="listitem">
          {nameOf(id) ?? <LookedUpName personId={id.value ?? ''} />}
        </Text>
      ))}
    </Stack>
  )
}
