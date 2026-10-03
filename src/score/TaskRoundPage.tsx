// Choosing the pilot (kanban/in-progress/score-capture.md WI-4). Group by
// group in draw order, each pilot flagged from the engine's recording view,
// which is polled while the page is open.

import { Alert, Badge, NavLink, Stack, Text, Title } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useCompetitionRecord, useRoster } from '../organise/queries'
import { AnchorLink, NavLinkLink } from '../shell/links'
import { NotFound } from '../shell/NotFound'
import { LoadFailed, PageLoader } from '../shell/notices'
import { findTaskRound, isClosed, metricName, ordinal, taskRoundLabel, type TaskRoundRef } from './capture'
import { useRecording } from './queries'
import { ScoreGate } from './ScoreGate'
import { notRecordedCount, pilotStatus, statusLabel, type PilotStatus } from './status'

const POLL_MS = 15_000

export function TaskRoundPage() {
  const params = useParams({ from: '/competitions/$competitionId/score/$phase/$round/$taskRound' })
  const phaseOrdinal = ordinal(params.phase, 0)
  const roundOrdinal = ordinal(params.round, 1)
  const taskRoundOrdinal = ordinal(params.taskRound, 1)
  return (
    <ScoreGate competitionId={params.competitionId}>
      {phaseOrdinal === undefined || roundOrdinal === undefined || taskRoundOrdinal === undefined ? (
        <NotFound what="task-round" />
      ) : (
        <Pilots at={{ competitionId: params.competitionId, phaseOrdinal, roundOrdinal, taskRoundOrdinal }} />
      )}
    </ScoreGate>
  )
}

function Pilots({ at }: { at: TaskRoundRef }) {
  const record = useCompetitionRecord(at.competitionId)
  const roster = useRoster(at.competitionId)
  const recording = useRecording(at, POLL_MS)

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (recording.isError) return <LoadFailed error={recording.error} onRetry={() => void recording.refetch()} />
  if (record.isPending || roster.isPending || recording.isPending) return <PageLoader label="Loading the pilots…" />

  const { competition } = record.data
  const drawn = findTaskRound(competition, at)
  if (!drawn) return <NotFound what="task-round" />
  const byId = new Map(roster.data.entries.map((entry) => [entry.competitorRef.value, entry]))
  const { notRecorded, expected } = notRecordedCount(recording.data)
  const spots = new Map(
    recording.data.groups.flatMap((group) => group.spots.map((spot) => [spot.competitorRef.value, spot.spot])),
  )

  return (
    <Stack gap="md">
      <Stack gap={4}>
        <AnchorLink to="/competitions/$competitionId/score" params={{ competitionId: at.competitionId }} size="sm">
          ← All rounds
        </AnchorLink>
        <Title order={2} size="h3">
          {taskRoundLabel(competition, drawn)}
        </Title>
        <Text size="sm" c="dimmed">
          {notRecorded === 0 ? `All ${expected} recorded.` : `${notRecorded} of ${expected} not recorded yet.`}
        </Text>
      </Stack>

      {isClosed(drawn.taskRound) && (
        <Alert color="gray" role="group" title={drawn.taskRound.state === 'Annulled' ? 'Annulled' : 'Complete'}>
          No new pilots can be entered until an organiser reopens it. Values missing from pilots already
          entered can still be added or corrected.
        </Alert>
      )}

      {drawn.taskRound.groups.map((group) => (
        <Stack key={group.id.value} gap={0} component="nav" aria-label={`Group ${group.ordinal}`}>
          <Text size="sm" fw={600} mb={4}>
            Group {group.ordinal}
          </Text>
          {group.competitorRefs.map((competitorRef) => {
            const id = competitorRef.value ?? ''
            const entry = byId.get(id)
            const name = entry ? `#${entry.competitorNumber} ${entry.name}` : 'Unknown competitor'
            const status = pilotStatus(recording.data, id)
            const spot = spots.get(id)
            if (entry?.withdrawn) {
              return <NavLink key={id} label={name} description="Withdrawn" disabled />
            }
            const { text, color } = statusLabel(status)
            return (
              <NavLinkLink
                key={id}
                to="/competitions/$competitionId/score/$phase/$round/$taskRound/$competitorId"
                params={{
                  competitionId: at.competitionId,
                  phase: String(at.phaseOrdinal),
                  round: String(at.roundOrdinal),
                  taskRound: String(at.taskRoundOrdinal),
                  competitorId: id,
                }}
                label={name}
                description={describe(status, spot)}
                rightSection={
                  <Badge color={color} variant="light">
                    {text}
                  </Badge>
                }
              />
            )
          })}
        </Stack>
      ))}
    </Stack>
  )
}

function describe(status: PilotStatus, spot: number | undefined): string | undefined {
  const parts: string[] = []
  if (spot !== undefined) parts.push(`Spot ${spot}`)
  if (status.kind === 'missing') {
    for (const flight of status.flights) {
      parts.push(`Flight ${flight.sequence}: ${flight.metrics.map(metricName).join(', ').toLowerCase()}`)
    }
  }
  return parts.length > 0 ? parts.join(' · ') : undefined
}
