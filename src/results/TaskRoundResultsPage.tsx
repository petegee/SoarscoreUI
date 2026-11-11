// One task-round's results (results-and-standings.md
// WI-6): group by group in draw order, each pilot's score as the engine gives
// it, with the engine's group winner marked. Never sorted by score: that
// would be a placing the engine didn't give (D3, law 3).
//
// Read-only (director-shell-run-the-day.md WI-11): the organiser's controls
// moved to Run the day (completing a task-round) and Close (finalising). The
// shared rendering is in GroupResults.tsx.

import { Alert, Badge, Button, Group, Stack, Text, Title } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useCompetitionRecord, useRoster, useRecording, useTaskRoundLabel } from '../common/queries'
import {
  findTaskRound,
  neighbours,
  ordinal,
  taskDefinition,
  taskRoundLabel,
  type TaskRoundRef,
} from '../common/taskRounds'
import { orderedMetricRefs } from '../common/resultMetrics'
import { AnchorLink, ButtonLink } from '../shell/links'
import { NotFound } from '../shell/NotFound'
import { LoadFailed, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { usePollInterval, useTaskRoundResult } from '../common/queries'
import { GroupResults } from '../common/GroupResults'
import { groupsInDrawOrder } from '../common/groupResults'
import { RefusalNotice } from '../common/RefusalNotice'
import { scoreRefusal } from '../common/refusals'
import { recordedText, timeOf } from '../common/resultsText'

export function TaskRoundResultsPage() {
  const params = useParams({ from: '/competitions/$competitionId/results/$phase/$round/$taskRound' })
  const phaseOrdinal = ordinal(params.phase, 0)
  const roundOrdinal = ordinal(params.round, 1)
  const taskRoundOrdinal = ordinal(params.taskRound, 1)
  const at =
    phaseOrdinal === undefined || roundOrdinal === undefined || taskRoundOrdinal === undefined
      ? undefined
      : { competitionId: params.competitionId, phaseOrdinal, roundOrdinal, taskRoundOrdinal }
  usePageTitle(useTaskRoundLabel(params.competitionId, at), 'Results')
  if (at === undefined) return <NotFound what="task-round" />
  return <TaskRoundResults at={at} />
}

function TaskRoundResults({ at }: { at: TaskRoundRef }) {
  const poll = usePollInterval()
  const record = useCompetitionRecord(at.competitionId)
  const roster = useRoster(at.competitionId)
  const result = useTaskRoundResult(at, poll)
  const recording = useRecording(at, poll)
  const refusal = scoreRefusal(result.error)

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (record.isPending || roster.isPending) return <PageLoader label="Loading the results…" />

  const { competition } = record.data
  const drawn = findTaskRound(competition, at)
  if (!drawn) return <NotFound what="task-round" />
  const byId = new Map(roster.data.entries.map((entry) => [entry.competitorRef.value ?? '', entry]))
  const state = drawn.taskRound.state
  const { previous, next } = neighbours(competition, at)

  const body = refusal ? (
    <RefusalNotice
      refusal={refusal}
      competitionId={at.competitionId}
      params={competition.adoptedRules.definition.parameters}
    />
  ) : !result.data ? (
    result.isError ? (
      <LoadFailed error={result.error} onRetry={() => void result.refetch()} />
    ) : (
      <PageLoader label="Loading the results…" />
    )
  ) : (
    <>
      <Text size="xs" c="dimmed" aria-live="polite">
        {result.isError
          ? `Couldn't refresh just now. Showing the results from ${timeOf(result.dataUpdatedAt)}.`
          : `Updated ${timeOf(result.dataUpdatedAt)}. Raw is the points before normalising within the group; Score is after.`}
      </Text>
      {(() => {
        const task = taskDefinition(competition, drawn.taskRound.taskRef)
        const metrics = task?.metrics ?? []
        const metricRefs = orderedMetricRefs(metrics, result.data, task)
        return groupsInDrawOrder(drawn.taskRound.groups, result.data).map(({ key, title, members, scores }) => (
          <GroupResults
            key={key}
            title={title}
            members={members}
            scores={scores}
            byId={byId}
            task={task}
            metrics={metrics}
            metricRefs={metricRefs}
          />
        ))
      })()}
    </>
  )

  return (
    <Stack gap="md">
      <Stack gap={4}>
        <AnchorLink to="/competitions/$competitionId/results" params={{ competitionId: at.competitionId }} size="sm">
          ← Standings
        </AnchorLink>
        <Group gap="xs" wrap="nowrap" justify="space-between">
          <Title order={2} size="h3">
            {taskRoundLabel(competition, drawn)}
          </Title>
          {state === 'Complete' || state === 'Annulled' ? (
            <Badge color="gray" variant="light">
              {state}
            </Badge>
          ) : (
            <Badge color="orange" variant="light">
              Provisional
            </Badge>
          )}
        </Group>
        {recording.data && (
          <Text size="sm" c="dimmed">
            {recordedText(recording.data)}.
          </Text>
        )}
      </Stack>
      {state === 'Annulled' && (
        <Alert color="gray" role="group" title="Annulled">
          An organiser annulled this task-round, so its scores don't count.
        </Alert>
      )}
      {body}
      <Group justify="space-between" component="nav" aria-label="More rounds">
        {previous ? (
          <ButtonLink
            to="/competitions/$competitionId/results/$phase/$round/$taskRound"
            params={{
              competitionId: at.competitionId,
              phase: String(previous.ref.phaseOrdinal),
              round: String(previous.ref.roundOrdinal),
              taskRound: String(previous.ref.taskRoundOrdinal),
            }}
            variant="default"
          >
            ← Previous
          </ButtonLink>
        ) : (
          <Button variant="default" disabled>
            ← Previous
          </Button>
        )}
        {next ? (
          <ButtonLink
            to="/competitions/$competitionId/results/$phase/$round/$taskRound"
            params={{
              competitionId: at.competitionId,
              phase: String(next.ref.phaseOrdinal),
              round: String(next.ref.roundOrdinal),
              taskRound: String(next.ref.taskRoundOrdinal),
            }}
            variant="default"
          >
            Next →
          </ButtonLink>
        ) : (
          <Button variant="default" disabled>
            Next →
          </Button>
        )}
      </Group>
    </Stack>
  )
}
