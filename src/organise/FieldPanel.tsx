// The competition's field: who is entered, entering more, and withdrawing
// (competition-setup.md WI-3).

import { Alert, Badge, Button, Stack, Text, Title } from '@mantine/core'
import type { Schema } from '../api/client'
import { explainCommandFailure } from '../common/explainCommand'
import { InlineConfirmRow } from '../shell/InlineConfirm'
import { isFieldFrozen } from './field'
import { PeopleSearch, type PersonSummary } from './PeopleSearch'
import { useRegisterCompetitor, useWithdrawCompetitor } from './queries'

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
  const competitors = [...(competition.competitors ?? [])].sort(
    (a, b) => a.competitorNumber - b.competitorNumber,
  )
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
          The draw has been accepted, so no one else can be entered. You can still withdraw
          competitors.
        </Alert>
      ) : (
        <PeopleSearch
          label="Enter someone"
          hiddenIds={enteredPeople}
          hiddenNotice="Already entered."
          renderAction={(person) => <EnterButton competitionId={competitionId} person={person} />}
        />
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

function EnterButton({ competitionId, person }: { competitionId: string; person: PersonSummary }) {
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
