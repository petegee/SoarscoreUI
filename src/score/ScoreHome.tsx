// Choosing the task-round (score-capture.md WI-3). Every
// task-round of the draw, in any order the scorer likes (law 6), each with how
// many drawn pilots are still unrecorded.

import { Alert, Badge, Group, Loader, NavLink, Stack, Text, Title } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useCompetitionRecord, useRecordings } from '../common/queries'
import { usePerson } from '../session/person'
import { competitorEntry, isOrganiser } from '../shell/access'
import { NavLinkLink } from '../shell/links'
import { LoadFailed, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { drawAccepted, drawnTaskRounds, groupOf, isClosed, taskRoundLabel } from '../common/taskRounds'
import { ScoreGate } from './ScoreGate'
import { notRecordedCount } from '../common/recording'
import { pilotStatus } from './status'

const POLL_MS = 30_000

export function ScoreHome() {
  const { competitionId } = useParams({ from: '/competitions/$competitionId/score' })
  usePageTitle('Score')
  return (
    <ScoreGate competitionId={competitionId}>
      <TaskRounds competitionId={competitionId} />
    </ScoreGate>
  )
}

function TaskRounds({ competitionId }: { competitionId: string }) {
  const person = usePerson()
  const record = useCompetitionRecord(competitionId)
  const competition = record.data?.competition
  const drawn = competition ? drawnTaskRounds(competition) : []
  const accepted = competition ? competition.phases.some((phase) => phase.draw.status === 'accepted') : false
  const recordings = useRecordings(accepted ? drawn.map((d) => d.ref) : [], POLL_MS)
  // Own-entry shortcut: a pilot's round list links straight to their own
  // page in each round — the intermediate pilot choice would offer only
  // themselves. Organisers keep the round pages with everyone on them.
  const selfOnly = !!competition && competition.capturePolicy?.mode === 'OwnEntryOnly' && !isOrganiser(person)
  const ownId = competition && selfOnly ? competitorEntry(person, competition)?.id.value : undefined

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (!competition) return <PageLoader label="Loading the rounds…" />

  if (drawn.length === 0) {
    return (
      <Alert color="gray" title="No draw yet" role="group">
        Scores can be entered once an organiser has made the draw and accepted it.
      </Alert>
    )
  }

  return (
    <Stack gap="sm">
      <Title order={2} size="h3">
        Enter scores
      </Title>
      <Text size="sm" c="dimmed">
        Choose a round, in any order. Counts update as scores come in.
      </Text>
      <Stack gap={0} component="nav" aria-label="Task-rounds">
        {drawn.map((d, index) => {
          const label = taskRoundLabel(competition, d)
          if (!drawAccepted(competition, d.ref.phaseOrdinal)) {
            // Not yet open, but still legible: Mantine's disabled fade is under 3:1 (engineering-rigour.md WI-8).
            return (
              <NavLink
                key={label}
                label={label}
                description="Draw waiting to be accepted"
                disabled
                aria-disabled
                c="dimmed"
                style={{ opacity: 1 }}
              />
            )
          }
          const recording = recordings[index]
          const ownRef =
            selfOnly && ownId && groupOf(d.taskRound, ownId) !== undefined
              ? {
                  to: '/competitions/$competitionId/score/$phase/$round/$taskRound/$competitorId' as const,
                  params: {
                    competitionId,
                    phase: String(d.ref.phaseOrdinal),
                    round: String(d.ref.roundOrdinal),
                    taskRound: String(d.ref.taskRoundOrdinal),
                    competitorId: ownId,
                  },
                }
              : {
                  to: '/competitions/$competitionId/score/$phase/$round/$taskRound' as const,
                  params: {
                    competitionId,
                    phase: String(d.ref.phaseOrdinal),
                    round: String(d.ref.roundOrdinal),
                    taskRound: String(d.ref.taskRoundOrdinal),
                  },
                }
          return (
            <NavLinkLink
              key={label}
              to={ownRef.to}
              params={ownRef.params}
              label={label}
              description={
                recording?.data ? (
                  <Progress recording={recording.data} />
                ) : recording?.isError ? (
                  "Couldn't load who's recorded"
                ) : (
                  <Loader size={12} />
                )
              }
              rightSection={
                isClosed(d.taskRound) ? (
                  <Badge color="gray" variant="light">
                    {d.taskRound.state === 'Annulled' ? 'Annulled' : 'Complete'}
                  </Badge>
                ) : undefined
              }
            />
          )
        })}
      </Stack>
    </Stack>
  )
}

function Progress({ recording }: { recording: Parameters<typeof notRecordedCount>[0] }) {
  const { notRecorded, expected } = notRecordedCount(recording)
  const short = recording.groups
    .flatMap((group) => group.expectedCompetitorRefs)
    .filter((ref) => {
      const kind = pilotStatus(recording, ref.value ?? '').kind
      return kind === 'missing' || kind === 'noFlights'
    }).length
  return (
    <Group gap={6} component="span">
      <span>{notRecorded === 0 ? `All ${expected} recorded` : `${notRecorded} of ${expected} not recorded`}</span>
      {short > 0 && <span>· {short} missing values</span>}
    </Group>
  )
}
