// The organiser's day board (organiser-day-board.md WI-1, WI-2, WI-4): every
// drawn task-round with who it is still waiting on, the task-round rulings
// (reopen, annul), and penalties against a competitor. Corrections to one
// pilot's entry live on their Score page, which each pilot here links to.
//
// Polled like the Score list. The recording view states facts, so the board
// does too: it says what is outstanding, never that a task-round is done.

import { Alert, Badge, Button, Card, Group, Loader, NativeSelect, Stack, Text, Textarea, Title } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { explainCommandFailure } from '../common/explainCommand'
import { metricLabel, metricName } from '../common/metricDisplay'
import { useCompetitionPenalties, useCompetitionRecord, useRecordings, useRoster } from '../common/queries'
import { notRecordedCount } from '../common/recording'
import {
  drawAccepted,
  drawnTaskRounds,
  taskDefinition,
  taskRoundLabel,
  type DrawnTaskRound,
} from '../common/taskRounds'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { InlineConfirm } from '../shell/InlineConfirm'
import { AnchorLink } from '../shell/links'
import { LoadFailed, OrganisersOnly, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { useRecordedBy } from '../shell/RecordedBy'
import { effectText, penaltyChoices, penaltyName, scopeText } from '../common/penalties'
import { mayAnnul, mayReopen, outstanding, stateText, type Outstanding } from './day'
import { OrganiseNav } from './OrganiseNav'
import { ReflightSection } from './ReflightsPanel'
import { useRecordCompetitionPenalty, useTaskRoundRuling } from './queries'
import { DiscretionaryPenaltyForm } from './DiscretionaryPenaltyForm'

type Competition = Schema<'Competition'>
type Roster = Schema<'CompetitionRosterView'>
type Recording = Schema<'TaskRoundRecordingView'>

const POLL_MS = 30_000

export function DayBoardPage() {
  const { competitionId } = useParams({ from: '/competitions/$competitionId/organise/day' })
  const person = usePerson()
  usePageTitle('Day board')
  if (!isOrganiser(person)) return <OrganisersOnly />
  return (
    <Stack gap="lg">
      <OrganiseNav competitionId={competitionId} />
      <DayBoard competitionId={competitionId} />
    </Stack>
  )
}

function DayBoard({ competitionId }: { competitionId: string }) {
  const record = useCompetitionRecord(competitionId)
  const roster = useRoster(competitionId)
  const competition = record.data?.competition
  const drawn = competition ? drawnTaskRounds(competition) : []
  const open = competition ? drawn.filter((d) => drawAccepted(competition, d.ref.phaseOrdinal)) : []
  const recordings = useRecordings(
    open.map((d) => d.ref),
    POLL_MS,
  )

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (!competition || !roster.data) return <PageLoader label="Loading the day…" />

  return (
    <Stack gap="lg">
      <Stack gap={4}>
        <Title order={2} size="h3">
          Day board
        </Title>
        <Text size="sm" c="dimmed">
          Who each task-round is still waiting on, in any order. Tap a pilot to enter or correct their scores. Updates
          as scores come in.
        </Text>
      </Stack>

      {drawn.length === 0 ? (
        <Alert color="gray" title="No draw yet" role="group">
          Task-rounds show here once the draw is made.
        </Alert>
      ) : (
        <Stack gap="md" component="section" aria-label="Task-rounds">
          {drawn.map((d) => {
            const index = open.indexOf(d)
            return (
              <TaskRoundCard
                key={`${d.ref.phaseOrdinal}.${d.ref.roundOrdinal}.${d.ref.taskRoundOrdinal}`}
                competition={competition}
                roster={roster.data}
                drawn={d}
                recording={index === -1 ? undefined : recordings[index]}
              />
            )
          })}
        </Stack>
      )}

      <CompetitionPenalties competitionId={competitionId} competition={competition} roster={roster.data} />
    </Stack>
  )
}

function TaskRoundCard({
  competition,
  roster,
  drawn,
  recording,
}: {
  competition: Competition
  roster: Roster
  drawn: DrawnTaskRound
  /** The recording read, or undefined while the phase's draw waits to be accepted. */
  recording: { data?: Recording; isError: boolean } | undefined
}) {
  const label = taskRoundLabel(competition, drawn)
  const state = drawn.taskRound.state
  return (
    <Card withBorder padding="sm" role="group" aria-label={label}>
      <Stack gap="xs">
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Text fw={600}>{label}</Text>
          <Badge
            color={state === 'Annulled' ? 'red' : state === 'Complete' ? 'gray' : 'blue'}
            variant="light"
            style={{ flexShrink: 0 }}
          >
            {stateText(state)}
          </Badge>
        </Group>
        {recording === undefined ? (
          <Text size="sm" c="dimmed">
            Draw waiting to be accepted.
          </Text>
        ) : recording.data ? (
          <OutstandingList competition={competition} roster={roster} drawn={drawn} recording={recording.data} />
        ) : recording.isError ? (
          <Text size="sm" c="dimmed">
            Couldn&apos;t load who&apos;s recorded. It tries again shortly.
          </Text>
        ) : (
          <Loader size={16} aria-label="Loading who's recorded" />
        )}
        {recording !== undefined && (
          <ReflightSection competition={competition} roster={roster} drawn={drawn} label={label} />
        )}
        <TaskRoundRulings drawn={drawn} label={label} />
      </Stack>
    </Card>
  )
}

function OutstandingList({
  competition,
  roster,
  drawn,
  recording,
}: {
  competition: Competition
  roster: Roster
  drawn: DrawnTaskRound
  recording: Recording
}) {
  const waiting = outstanding(recording)
  if (waiting.length === 0) {
    return <Text size="sm">Every pilot drawn here has an entry, and no flight is waiting for a value.</Text>
  }
  const task = taskDefinition(competition, drawn.taskRound.taskRef)
  const label = (name: string) => {
    const metric = task?.metrics.find((m) => m.name === name)
    return metric ? metricLabel(metric) : metricName(name)
  }
  const names = new Map(roster.entries.map((entry) => [entry.competitorRef.value, entry.name]))
  const { notRecorded, expected } = notRecordedCount(recording)
  return (
    <Stack gap={4}>
      <Text size="sm">
        {notRecorded === 0 ? `All ${expected} have an entry.` : `${notRecorded} of ${expected} not recorded.`}
      </Text>
      <Stack gap={4} component="ul" aria-label="Waiting on" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {waiting.map((pilot) => (
          <li key={pilot.competitorId}>
            <Group gap={6} wrap="wrap">
              <AnchorLink
                to="/competitions/$competitionId/score/$phase/$round/$taskRound/$competitorId"
                params={{
                  competitionId: drawn.ref.competitionId,
                  phase: String(drawn.ref.phaseOrdinal),
                  round: String(drawn.ref.roundOrdinal),
                  taskRound: String(drawn.ref.taskRoundOrdinal),
                  competitorId: pilot.competitorId,
                }}
                size="sm"
              >
                {names.get(pilot.competitorId) ?? 'Unknown competitor'}
              </AnchorLink>
              <Text size="sm" c="dimmed">
                {`Group ${pilot.groupOrdinal} · ${factText(pilot.fact, label)}`}
              </Text>
            </Group>
          </li>
        ))}
      </Stack>
    </Stack>
  )
}

function factText(fact: Outstanding['fact'], label: (metric: string) => string): string {
  switch (fact.kind) {
    case 'notRecorded':
      return 'Not recorded'
    case 'noFlights':
      return 'No flights'
    case 'awaiting':
      return fact.flights
        .map((flight) => `Flight ${flight.sequence} awaits ${flight.metrics.map(label).join(', ')}`)
        .join('; ')
  }
}

/** Reopen and annul, each its own command with its reason, asked in place. */
function TaskRoundRulings({ drawn, label }: { drawn: DrawnTaskRound; label: string }) {
  const [asking, setAsking] = useState<'/reopen-task-round' | '/annul-task-round' | null>(null)
  const [reason, setReason] = useState('')
  const [missingReason, setMissingReason] = useState(false)
  const ruling = useTaskRoundRuling(drawn.ref.competitionId)
  const state = drawn.taskRound.state

  const ask = (command: '/reopen-task-round' | '/annul-task-round') => {
    ruling.reset()
    setMissingReason(false)
    setReason('')
    setAsking(command)
  }

  if (asking === null) {
    if (!mayAnnul(state) && !mayReopen(state)) return null
    return (
      <Group gap="xs">
        {mayReopen(state) && (
          <Button size="xs" variant="light" onClick={() => ask('/reopen-task-round')} aria-label={`Reopen ${label}`}>
            Reopen…
          </Button>
        )}
        {mayAnnul(state) && (
          <Button
            size="xs"
            variant="light"
            color="red"
            onClick={() => ask('/annul-task-round')}
            aria-label={`Annul ${label}`}
          >
            Annul…
          </Button>
        )}
      </Group>
    )
  }

  const reopening = asking === '/reopen-task-round'
  const confirm = () => {
    if (!reason.trim()) {
      setMissingReason(true)
      return
    }
    setMissingReason(false)
    ruling.mutate({ command: asking, target: drawn.ref, reason: reason.trim() }, { onSuccess: () => setAsking(null) })
  }

  return (
    <InlineConfirm
      title={reopening ? `Reopen ${label}?` : `Annul ${label}?`}
      color={reopening ? 'blue' : 'red'}
      errors={[
        missingReason && 'Say why. The reason is kept as the ruling.',
        ruling.isError && explainCommandFailure(ruling.error),
      ]}
      confirm={{ label: reopening ? 'Yes, reopen' : 'Yes, annul', color: reopening ? undefined : 'red' }}
      pending={ruling.isPending}
      onConfirm={confirm}
      onCancel={() => setAsking(null)}
    >
      <Text size="sm">
        {reopening
          ? 'It goes back to drawn, so pilots can be entered again. Scores already entered stay as they are.'
          : 'It then counts for nothing in the results, and not towards dropped rounds or finalising. Scores entered stay on the record, and it can be reopened later.'}
      </Text>
      <Textarea
        label="Reason"
        description="Kept with the ruling"
        value={reason}
        onChange={(event) => setReason(event.currentTarget.value)}
        autosize
        minRows={2}
      />
    </InlineConfirm>
  )
}

const COMPETITOR_SCOPES = ['TaskRound', 'Competition'] as const

/** A recorded penalty in words: the class's infraction, or the Contest Director's effect. */
function recordedPenaltyText(penalty: Schema<'CompetitionPenaltyView'>): string {
  const cost = penalty.effect ? effectText({ effect: penalty.effect, points: penalty.amount }) : null
  if (penalty.infractionType) return penaltyName(penalty.infractionType)
  return cost ? `Conduct ruling (${cost})` : 'Conduct ruling'
}

/** Penalties recorded in the competition, and recording another (WI-2, WI-3). */
function CompetitionPenalties({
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
        For the competition, or for one task-round. A penalty on one entry is recorded on the pilot&apos;s Score page.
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
