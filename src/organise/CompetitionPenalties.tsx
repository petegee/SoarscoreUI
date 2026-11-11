// The competition-scoped penalties on Run the day
// (organiser-day-board.md WI-2, WI-3; director-shell-run-the-day.md WI-6):
// the penalties recorded in the competition, then recording another against a
// pilot for the competition or one task-round, then the CD's conduct ruling.
// Each is one command (law 5). Competition-scoped, so it lives on the Run the
// day page, not the selected task-round's detail.

import { Button, Group, NativeSelect, Stack, Text, Title } from '@mantine/core'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { explainCommandFailure } from '../common/explainCommand'
import { effectText, penaltyChoices, penaltyName, scopeText } from '../common/penalties'
import { useCompetitionPenalties } from '../common/queries'
import { drawnTaskRounds, taskRoundLabel, type DrawnTaskRound } from '../common/taskRounds'
import { usePerson } from '../session/person'
import { InlineConfirm } from '../shell/InlineConfirm'
import { useRecordedBy } from '../shell/RecordedBy'
import { DiscretionaryPenaltyForm } from './DiscretionaryPenaltyForm'
import { useRecordCompetitionPenalty } from './queries'

type Competition = Schema<'Competition'>
type Roster = Schema<'CompetitionRosterView'>

const COMPETITOR_SCOPES = ['TaskRound', 'Competition'] as const

/** A recorded penalty in words: the class's infraction, or the Contest Director's effect. */
function recordedPenaltyText(penalty: Schema<'CompetitionPenaltyView'>): string {
  const cost = penalty.effect ? effectText({ effect: penalty.effect, points: penalty.amount }) : null
  if (penalty.infractionType) return penaltyName(penalty.infractionType)
  return cost ? `Conduct ruling (${cost})` : 'Conduct ruling'
}

/** Penalties recorded in the competition, and recording another (WI-2, WI-3). */
export function CompetitionPenalties({
  competitionId,
  competition,
  roster,
}: {
  competitionId: string
  competition: Competition
  roster: Roster
}) {
  const person = usePerson()
  const penalties = useCompetitionPenalties(competitionId)
  const choices = penaltyChoices(competition.adoptedRules.definition.penalties ?? [], COMPETITOR_SCOPES)
  const recorded = penalties.data ?? []

  return (
    <Stack gap="sm" component="section" aria-labelledby="competition-penalties">
      <Title order={3} size="h4" id="competition-penalties">
        Penalties against a pilot
      </Title>
      <Text size="sm" c="dimmed">
        For the competition, or for one task-round. A penalty on one entry is recorded on the pilot&apos;s entry in the
        task-round detail.
      </Text>
      {penalties.isError && <Text size="sm">The recorded penalties could not be loaded.</Text>}
      {penalties.isSuccess && recorded.length === 0 && (
        <Text size="sm" c="dimmed">
          No penalties recorded yet.
        </Text>
      )}
      {recorded.length > 0 && (
        <Stack gap={4} component="ul" aria-label="Recorded penalties" style={{ paddingLeft: '1.2em', margin: 0 }}>
          {recorded.map((penalty, index) => (
            <Text component="li" size="sm" key={index}>
              {`${penalty.competitor ?? 'Unknown competitor'}: ${recordedPenaltyText(penalty)}, ${scopeText(penalty.scope)}`}
              {penalty.flightSequence !== null && ` (flight ${penalty.flightSequence})`}
              {penalty.by && ` (by ${penalty.by})`}
              {penalty.reason && (
                <Text component="span" size="sm" c="dimmed" display="block">
                  {`Reason: ${penalty.reason}`}
                </Text>
              )}
            </Text>
          ))}
        </Stack>
      )}
      {choices.length > 0 && (
        <CompetitionPenaltyForm
          competitionId={competitionId}
          competition={competition}
          roster={roster}
          choices={choices}
          personName={person.name ?? null}
        />
      )}
      <DiscretionaryPenaltyForm
        competitionId={competitionId}
        competition={competition}
        roster={roster}
        personName={person.name ?? null}
      />
    </Stack>
  )
}

function CompetitionPenaltyForm({
  competitionId,
  competition,
  roster,
  choices,
  personName,
}: {
  competitionId: string
  competition: Competition
  roster: Roster
  choices: ReturnType<typeof penaltyChoices>
  personName: string | null
}) {
  const [open, setOpen] = useState(false)
  const [competitorId, setCompetitorId] = useState('')
  const [infractionType, setInfractionType] = useState(choices[0]?.infractionType ?? '')
  const [scope, setScope] = useState('')
  const [taskRound, setTaskRound] = useState('')
  const [missing, setMissing] = useState<string | null>(null)
  const recordedBy = useRecordedBy(personName)
  const record = useRecordCompetitionPenalty(competitionId)

  if (!open) {
    return (
      <Group>
        <Button
          size="xs"
          variant="light"
          onClick={() => {
            record.reset()
            setMissing(null)
            setOpen(true)
          }}
        >
          Record a penalty…
        </Button>
      </Group>
    )
  }

  const choice = choices.find((c) => c.infractionType === infractionType) ?? choices[0]
  const scopes = choice?.scopes ?? []
  const chosenScope = scopes.find((s) => s === scope) ?? scopes[0]
  const drawn = drawnTaskRounds(competition)
  const keyOf = (d: DrawnTaskRound) => `${d.ref.phaseOrdinal}.${d.ref.roundOrdinal}.${d.ref.taskRoundOrdinal}`
  const chosenTaskRound = drawn.find((d) => keyOf(d) === taskRound)

  const confirm = () => {
    if (!competitorId) return setMissing('Choose the pilot the penalty is against.')
    if (!recordedBy.by) return setMissing('Give your name so the record shows who did this.')
    if (!choice || !chosenScope) return
    setMissing(null)
    record.mutate(
      {
        competitorRef: { value: competitorId },
        infractionType: choice.infractionType,
        scope: chosenScope,
        taskRound: chosenTaskRound
          ? {
              phaseOrdinal: chosenTaskRound.ref.phaseOrdinal,
              roundOrdinal: chosenTaskRound.ref.roundOrdinal,
              taskRoundOrdinal: chosenTaskRound.ref.taskRoundOrdinal,
            }
          : null,
        by: recordedBy.by,
      },
      {
        onSuccess: () => {
          setOpen(false)
          setCompetitorId('')
          setTaskRound('')
        },
      },
    )
  }

  return (
    <InlineConfirm
      title="Record a penalty"
      errors={[missing, record.isError && explainCommandFailure(record.error)]}
      confirm={{ label: 'Record penalty' }}
      pending={record.isPending}
      onConfirm={confirm}
      onCancel={() => setOpen(false)}
    >
      <NativeSelect
        label="Pilot"
        value={competitorId}
        onChange={(event) => setCompetitorId(event.currentTarget.value)}
        data={[
          { value: '', label: 'Choose a pilot' },
          ...roster.entries.map((entry) => ({ value: entry.competitorRef.value ?? '', label: entry.name })),
        ]}
        maw={320}
      />
      <NativeSelect
        label="Penalty"
        value={choice?.infractionType ?? ''}
        onChange={(event) => setInfractionType(event.currentTarget.value)}
        data={choices.map((c) => ({ value: c.infractionType, label: penaltyName(c.infractionType) }))}
        maw={320}
      />
      {scopes.length === 1 && chosenScope && <Text size="sm">{`Applies to: ${scopeText(chosenScope)}`}</Text>}
      {scopes.length > 1 && (
        <NativeSelect
          label="Applies to"
          value={chosenScope ?? ''}
          onChange={(event) => setScope(event.currentTarget.value)}
          data={scopes.map((s) => ({ value: s, label: scopeText(s) }))}
          maw={320}
        />
      )}
      <NativeSelect
        label="Task-round"
        description="Optional. A penalty that zeroes a score needs one."
        value={taskRound}
        onChange={(event) => setTaskRound(event.currentTarget.value)}
        data={[
          { value: '', label: 'None' },
          ...drawn.map((d) => ({ value: keyOf(d), label: taskRoundLabel(competition, d) })),
        ]}
        maw={320}
      />
      {recordedBy.field}
    </InlineConfirm>
  )
}
