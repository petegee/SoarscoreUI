// One task-round's results (results-and-standings.md
// WI-6): group by group in draw order, each pilot's score as the engine gives
// it, with the engine's group winner marked. Never sorted by score: that
// would be a placing the engine didn't give (D3, law 3).

import { Alert, Badge, Button, Group, Stack, Table, Text, Title } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import type { Schema } from '../api/client'
import { useCompetitionRecord, useRoster, useRecording, useTaskRoundLabel } from '../common/queries'
import {
  findTaskRound,
  neighbours,
  ordinal,
  taskDefinition,
  taskRoundLabel,
  type TaskDefinition,
  type TaskRoundRef,
} from '../common/taskRounds'
import { formatConsumed, metricName } from '../common/metricDisplay'
import { orderedMetricRefs, detailValuesForMetric } from '../common/resultMetrics'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { formatScore } from '../shell/formatScore'
import { AnchorLink, ButtonLink } from '../shell/links'
import { NotFound } from '../shell/NotFound'
import { LoadFailed, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { usePollInterval, useTaskRoundResult } from './queries'
import { CompleteTaskRound } from './CompleteTaskRound'
import { RefusalNotice } from './RefusalNotice'
import { scoreRefusal } from './refusals'
import { pilotName } from './standings'
import { recordedText, timeOf } from './text'

type GroupScore = Schema<'GroupScoreView'>
type Result = Schema<'CompetitorTaskResultView'>
type RosterEntry = Schema<'CompetitionRosterEntry'>
type MetricDefinition = Schema<'MetricDefinition'>

const NUMBERS = { fontVariantNumeric: 'tabular-nums' } as const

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
  const person = usePerson()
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
      {isOrganiser(person) && state !== 'Complete' && state !== 'Annulled' && (
        <CompleteTaskRound target={at} label={taskRoundLabel(competition, drawn)} />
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
        ) : isOrganiser(person) && state === 'Complete' ? (
          <ButtonLink
            to="/competitions/$competitionId/results"
            params={{ competitionId: at.competitionId }}
            variant="filled"
          >
            Finalise…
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

interface GroupToShow {
  key: string
  title: string
  /** The drawn pilots, in draw order. */
  members: string[]
  scores: GroupScore | undefined
}

/** The drawn groups in order, each with its scores, then any group the engine scored that the draw doesn't list. */
function groupsInDrawOrder(groups: Schema<'Group'>[], scored: GroupScore[]): GroupToShow[] {
  const scoresOf = new Map(scored.map((g) => [g.groupRef.value ?? '', g]))
  const drawnIds = new Set(groups.map((g) => g.id.value ?? ''))
  return [
    ...groups.map((g) => ({
      key: g.id.value ?? '',
      title: `Group ${g.ordinal}`,
      members: g.competitorRefs.map((ref) => ref.value ?? ''),
      scores: scoresOf.get(g.id.value ?? ''),
    })),
    ...scored
      .filter((g) => !drawnIds.has(g.groupRef.value ?? ''))
      .map((g) => ({ key: g.groupRef.value ?? '', title: 'Another group', members: [], scores: g })),
  ]
}

function GroupResults({
  title,
  members,
  scores,
  byId,
  task,
  metrics,
  metricRefs,
}: {
  title: string
  members: string[]
  scores: GroupScore | undefined
  byId: Map<string, RosterEntry>
  task: TaskDefinition | undefined
  metrics: MetricDefinition[]
  metricRefs: string[]
}) {
  const results = scores?.results ?? []
  const resultsOf = (id: string) => results.filter((r) => r.competitorRef.value === id)
  // Anyone the engine scored here who isn't drawn in the group (a filler), after the drawn pilots.
  const others = [...new Set(results.map((r) => r.competitorRef.value ?? ''))].filter((id) => !members.includes(id))
  const winner = scores?.winnerRef?.value
  const byName = new Map(metrics.map((m) => [m.name, m]))

  return (
    <Stack gap={4}>
      <Group gap="xs">
        <Text size="sm" fw={600}>
          {title}
        </Text>
        {scores?.isAnnulled && (
          <Badge color="gray" variant="light" size="sm">
            Annulled
          </Badge>
        )}
      </Group>
      <Table.ScrollContainer minWidth={600}>
        <Table fz="sm" verticalSpacing={6} aria-label={title} style={NUMBERS}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Pilot</Table.Th>
              {metricRefs.map((ref) => (
                <Table.Th key={ref} ta="right">
                  {metricName(ref)}
                </Table.Th>
              ))}
              <Table.Th ta="right">Raw</Table.Th>
              <Table.Th ta="right">Score</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {[...members, ...others].flatMap((id) => {
              const entry = byId.get(id)
              const mine = resultsOf(id)
              if (mine.length === 0) {
                return [
                  <Table.Tr key={id}>
                    <Table.Td>{pilotName(entry)}</Table.Td>
                    {metricRefs.map((ref) => (
                      <Table.Td key={ref} ta="right">
                        <Text inherit c="dimmed">
                          —
                        </Text>
                      </Table.Td>
                    ))}
                    <Table.Td colSpan={2} ta="right">
                      <Text inherit c="dimmed">
                        {entry?.withdrawn ? 'Withdrawn' : 'Not recorded'}
                      </Text>
                    </Table.Td>
                  </Table.Tr>,
                ]
              }
              return mine.map((r) => (
                <ResultRow
                  key={`${id}-${r.role}`}
                  result={r}
                  pilot={pilotName(entry)}
                  winner={winner === id}
                  task={task}
                  metricRefs={metricRefs}
                  byName={byName}
                />
              ))
            })}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </Stack>
  )
}

function ResultRow({
  result,
  pilot,
  winner,
  task,
  metricRefs,
  byName,
}: {
  result: Result
  pilot: string
  winner: boolean
  task: TaskDefinition | undefined
  metricRefs: string[]
  byName: Map<string, MetricDefinition>
}) {
  const valid = result.state === 'Valid'
  const multiFlight = result.flights.length > 1
  return (
    <Table.Tr>
      <Table.Td>
        <Group gap={6} wrap="nowrap">
          <Text inherit>
            {pilot}
            {result.role !== 'Original' && ` (${result.role.toLowerCase()} entry)`}
          </Text>
          {winner && (
            <Badge color="green" variant="light" size="sm">
              Winner
            </Badge>
          )}
        </Group>
        {result.awaitingCapture.map((pending) => (
          <Text key={`${pending.flightSequence}-${pending.awaitedMetric}`} size="xs" c="orange">
            Waiting for {metricName(pending.awaitedMetric).toLowerCase()} on flight {pending.flightSequence}
          </Text>
        ))}
        {result.warnings.map((warning) => (
          <Text key={warning.code} size="xs" c="orange">
            {warning.message}
          </Text>
        ))}
      </Table.Td>
      {metricRefs.map((ref) => {
        const values = detailValuesForMetric(task, result, ref)
        return (
          <Table.Td key={ref} ta="right">
            {values.length === 0 ? (
              <Text inherit c="dimmed">
                —
              </Text>
            ) : (
              values
                .map(
                  (v) => `${multiFlight ? `F${v.sequence} ` : ''}${formatConsumed(byName.get(ref), ref, v.consumed)}`,
                )
                .join(' · ')
            )}
          </Table.Td>
        )
      })}
      {valid ? (
        <>
          <Table.Td ta="right">{formatScore(result.preNormalisationScore)}</Table.Td>
          <Table.Td ta="right" fw={600}>
            {formatScore(result.rawScore)}
          </Table.Td>
        </>
      ) : (
        <Table.Td colSpan={2} ta="right">
          <Text inherit c="dimmed">
            No result
          </Text>
        </Table.Td>
      )}
    </Table.Tr>
  )
}
