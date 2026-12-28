// The competition's detailed view: one table per round down the page, every
// table in the engine's current placing order, each round's captured metrics
// with the engine's raw score (before normalising within the group) and
// normalised score, the points a class awards after normalising beside the
// metric they came from, an incidents column, and the pilot's cumulative total
// through that round (the engine's, from /competition-progress — the last
// round's is the final total). Live while the competition is provisional (the
// groups, entries, penalties and running totals poll), fixed once finalised.
// Display only: every number is the engine's, nothing is derived here beyond
// ordering and layout (law 3; the lint rule in eslint.config.js holds this
// folder to it) — nor does any table re-sort, as the engine declares no
// placings per round.

import { Button, Modal, Stack, Table, Text, Group } from '@mantine/core'
import { Fragment, useState } from 'react'
import type { Schema } from '../api/client'
import {
  useCompetitionPenalties,
  useCompetitionRecord,
  useRoster,
  useStandings,
  useTaskRoundResults,
} from '../common/queries'
import {
  detailedMetricRefs,
  detailValuesForMetric,
  flagIncidents,
  normalisedMetricRefs,
  normalisedPointsForMetric,
  pickResult,
  recordedValuesForMetric,
} from '../common/resultMetrics'
import { drawnTaskRounds, taskDefinition, taskRoundLabel, type TaskDefinition } from '../common/taskRounds'
import { formatConsumed, formatMeasurement, metricName } from '../common/metricDisplay'
import { timeOf } from '../common/resultsText'
import { formatScore } from '../shell/formatScore'
import { LoadFailed, PageLoader } from '../shell/notices'
import { placePenalties, penaltyText, type LoggedPenalty } from './penalties'
import { useCompetitionProgress, useRoundEntries } from './queries'
import { RefusalNotice } from '../common/RefusalNotice'
import { scoreRefusal } from '../common/refusals'
import { latestFinalisation, standingRows } from '../common/standings'
import { PageTitle, SectionTitle } from '../shell/headings'
import { StatusBadge } from '../common/StatusBadge'
import { allRoundsClosed } from '../common/taskRounds'

type GroupScore = Schema<'GroupScoreView'>
type TaskResult = Schema<'CompetitorTaskResultView'>
type MetricDefinition = Schema<'MetricDefinition'>
type EntryView = Schema<'EntryView'>

const NUMBERS = { fontVariantNumeric: 'tabular-nums' } as const
/** Alternating tables' share of the zebra shading, round by round down the page. */
const SHADED = 'var(--mantine-color-gray-1)' as const

interface RoundColumn {
  key: string
  /** The phase and round a running total is keyed by (`phase.round`), shared with /competition-progress. */
  progressKey: string
  short: string
  full: string
  annulled: boolean
  shaded: boolean
  task: TaskDefinition | undefined
  metricRefs: string[]
  /** The metrics the class scores after normalising, each given a points column of its own. */
  normalisedRefs: Set<string>
  byName: Map<string, MetricDefinition>
  of: Map<string, TaskResult[]>
  /** The round's live entries by competitor, for values scoring didn't read. */
  entryOf: Map<string, EntryView>
  /** Competition-scoped penalties show on the last table only; every other table shows its own round. */
  last: boolean
}

interface IncidentSelection {
  pilot: string
  roundLabel: string
  flags: { metricRef: string; value: boolean }[]
  penalties: LoggedPenalty[]
}

export function DetailedResults({ competitionId, poll }: { competitionId: string; poll: number }) {
  const record = useCompetitionRecord(competitionId)
  const roster = useRoster(competitionId)
  const standings = useStandings(competitionId, poll)
  const [incidents, setIncidents] = useState<IncidentSelection | null>(null)

  const competition = record.data?.competition
  const drawn = competition ? drawnTaskRounds(competition) : []
  const refs = drawn.map((d) => d.ref)
  const finalisation = competition ? latestFinalisation(competition.finalisations) : undefined

  // A finalised competition never changes under this view, so the rounds,
  // entries, event log and running totals read once; while provisional they
  // poll with the page, so the detailed view follows the day (the standings
  // keep their poll either way; any change since finalisation is flagged on
  // the results page).
  const live = finalisation ? undefined : poll
  const rounds = useTaskRoundResults(refs, live)
  const roundEntries = useRoundEntries(refs, live)
  const penaltyList = useCompetitionPenalties(competitionId, live)
  const progress = useCompetitionProgress(competitionId, live)

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (standings.isError && !standings.data) {
    return <LoadFailed error={standings.error} onRetry={() => void standings.refetch()} />
  }
  const reads = [...rounds, ...roundEntries, penaltyList, progress]
  if (
    !competition ||
    !roster.data ||
    !standings.data ||
    !progress.data ||
    reads.some((read) => !read.data && read.isPending && read.fetchStatus !== 'idle')
  ) {
    return <PageLoader label="Loading the detailed results…" />
  }

  const failed = reads.find((read) => read.isError && !read.data)
  if (failed) {
    const refusal = scoreRefusal(failed.error)
    if (refusal) {
      return (
        <RefusalNotice
          refusal={refusal}
          competitionId={competitionId}
          params={competition.adoptedRules.definition.parameters}
        />
      )
    }
    return (
      <LoadFailed
        error={failed.error}
        onRetry={() => {
          for (const read of reads) {
            void read.refetch()
          }
        }}
      />
    )
  }

  // While provisional the view polls, so say when the engine last answered —
  // and, if a refresh failed, that what is shown is from then. The same line
  // the standings and a task-round's results carry (engineering-rigour.md
  // WI-8). A finalised view reads once, so it says nothing.
  let updatedAt = 0
  for (const read of [...reads, standings]) {
    if (read.dataUpdatedAt > updatedAt) updatedAt = read.dataUpdatedAt
  }
  const stale = reads.some((read) => read.isError) || standings.isError

  const definitions = new Map(
    (competition.adoptedRules.definition.penalties ?? []).map(
      (definition) => [definition.infractionType, definition] as const,
    ),
  )
  const logged = placePenalties(penaltyList.data)
  const roundLabel = (at: { phaseOrdinal: number; roundOrdinal: number; taskRoundOrdinal: number }): string => {
    const found = drawn.find(
      (d) =>
        d.ref.phaseOrdinal === at.phaseOrdinal &&
        d.ref.roundOrdinal === at.roundOrdinal &&
        d.ref.taskRoundOrdinal === at.taskRoundOrdinal,
    )
    return found ? taskRoundLabel(competition, found) : `Round ${at.roundOrdinal}`
  }

  const columns: RoundColumn[] = []
  {
    let shaded = false
    drawn.forEach((d, index) => {
      const task = taskDefinition(competition, d.taskRound.taskRef)
      const metrics = task?.metrics ?? []
      const groups = rounds[index]?.data
      columns.push({
        key: `${d.ref.phaseOrdinal}.${d.ref.roundOrdinal}.${d.ref.taskRoundOrdinal}`,
        progressKey: `${d.ref.phaseOrdinal}.${d.ref.roundOrdinal}`,
        short: taskRoundLabel(competition, d),
        full: taskRoundLabel(competition, d),
        annulled: d.taskRound.state === 'Annulled',
        shaded,
        task,
        metricRefs: detailedMetricRefs(task, groups ?? []),
        normalisedRefs: new Set(normalisedMetricRefs(task, groups ?? [])),
        byName: new Map(metrics.map((metric) => [metric.name, metric] as const)),
        of: resultsByCompetitor(groups),
        entryOf: entriesByCompetitor(roundEntries[index]?.data),
        last: false,
      })
      shaded = !shaded
    })
    // Competition-scoped penalties show on the last table only.
    const lastColumn = columns.at(-1)
    if (lastColumn) lastColumn.last = true
  }

  const rows = standingRows(standings.data.scores, roster.data.entries, [], finalisation)

  // Each competitor's cumulative total keyed by phase.round, from the engine's
  // /competition-progress. Display only: the running total is the engine's.
  const cumulativeByCompetitor = new Map<string, Map<string, number>>()
  for (const entry of progress.data.competitors) {
    const byRound = new Map<string, number>()
    for (const total of entry.rounds) {
      byRound.set(`${total.phaseOrdinal}.${total.roundOrdinal}`, total.score)
    }
    cumulativeByCompetitor.set(entry.competitorRef.value ?? '', byRound)
  }

  return (
    <Stack gap="xl">
      <Stack gap="xs">
        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
          <PageTitle>Detailed results</PageTitle>
          {!finalisation && <StatusBadge status="provisional" />}
        </Group>
        {!finalisation && !allRoundsClosed(competition) && (
          <Text size="sm">As recorded so far. Results change as scores come in.</Text>
        )}
        {!finalisation && (
          <Text size="xs" c="dimmed" aria-live="polite">
            {stale
              ? `Couldn't refresh just now. Showing the results from ${timeOf(updatedAt)}.`
              : `Updated ${timeOf(updatedAt)}.`}
          </Text>
        )}
      </Stack>
      {columns.map((column) => (
        <Stack key={column.key} gap="xs">
          <SectionTitle order={3} sub>
            {column.full}
            {column.annulled ? ' (annulled)' : ''}
          </SectionTitle>
          <Table.ScrollContainer minWidth={720}>
            <Table fz="sm" verticalSpacing="2xs" aria-label={column.full} style={NUMBERS}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th style={column.shaded ? { backgroundColor: SHADED } : undefined}>Place</Table.Th>
                  <Table.Th style={column.shaded ? { backgroundColor: SHADED } : undefined}>Pilot</Table.Th>
                  {column.metricRefs.map((ref) => (
                    <Fragment key={ref}>
                      <Table.Th ta="right" style={column.shaded ? { backgroundColor: SHADED } : undefined}>
                        {metricName(ref)}
                      </Table.Th>
                      {column.normalisedRefs.has(ref) && (
                        <Table.Th ta="right" style={column.shaded ? { backgroundColor: SHADED } : undefined}>
                          {`${scoreName(ref)} Score`}
                        </Table.Th>
                      )}
                    </Fragment>
                  ))}
                  <Table.Th ta="right" style={column.shaded ? { backgroundColor: SHADED } : undefined}>
                    Raw
                  </Table.Th>
                  <Table.Th ta="right" style={column.shaded ? { backgroundColor: SHADED } : undefined}>
                    Norm
                  </Table.Th>
                  <Table.Th ta="right" style={column.shaded ? { backgroundColor: SHADED } : undefined}>
                    Total
                  </Table.Th>
                  <Table.Th style={column.shaded ? { backgroundColor: SHADED } : undefined}>Incidents</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.map((row) => {
                  const result = pickResult(column.of.get(row.competitorId))
                  const entry = column.entryOf.get(row.competitorId)
                  const flags = flagIncidents(column.task, result, entry)
                  const cumulative = cumulativeByCompetitor.get(row.competitorId)?.get(column.progressKey)
                  const penalties = logged.filter(
                    (penalty) =>
                      penalty.competitorId === row.competitorId &&
                      (matchesRound(penalty, column) || (!penalty.atRound && column.last)),
                  )
                  return (
                    <Table.Tr key={row.competitorId}>
                      <Table.Td fw={600}>{row.place}</Table.Td>
                      <Table.Td>
                        <Text inherit>{row.pilot}</Text>
                        {row.disqualified && (
                          <Text size="xs" c="red">
                            Disqualified
                          </Text>
                        )}
                        {row.withdrawn && row.score !== undefined && (
                          <Text size="xs" c="dimmed">
                            Withdrawn
                          </Text>
                        )}
                      </Table.Td>
                      {column.metricRefs.map((ref) => (
                        <Fragment key={ref}>
                          <MetricCell text={metricText(column.task, result, entry, ref, column.byName)} />
                          {column.normalisedRefs.has(ref) && (
                            <MetricCell text={normalisedText(result, ref, column.task)} />
                          )}
                        </Fragment>
                      ))}
                      {result && result.state === 'Valid' ? (
                        <>
                          <Table.Td ta="right">{formatScore(result.preNormalisationScore)}</Table.Td>
                          <Table.Td ta="right" fw={600}>
                            {formatScore(result.rawScore)}
                          </Table.Td>
                        </>
                      ) : (
                        <>
                          <Table.Td ta="right">
                            <Text inherit c="dimmed">
                              {result ? 'No result' : row.withdrawn ? 'Withdrawn' : 'Not recorded'}
                            </Text>
                          </Table.Td>
                          <Table.Td ta="right">
                            <Text inherit c="dimmed">
                              —
                            </Text>
                          </Table.Td>
                        </>
                      )}
                      <Table.Td ta="right" fw={cumulative === undefined ? undefined : 600}>
                        {cumulative === undefined ? (
                          <Text inherit c="dimmed">
                            —
                          </Text>
                        ) : (
                          formatScore(cumulative)
                        )}
                      </Table.Td>
                      <Table.Td>
                        {flags.length === 0 && penalties.length === 0 ? (
                          <Text inherit c="dimmed">
                            —
                          </Text>
                        ) : (
                          <Button
                            variant="filled"
                            color="red"
                            size="xs"
                            aria-label={`Incidents for ${row.pilot} in ${column.short}`}
                            onClick={() =>
                              setIncidents({ pilot: row.pilot, roundLabel: column.full, flags, penalties })
                            }
                          >
                            !
                          </Button>
                        )}
                      </Table.Td>
                    </Table.Tr>
                  )
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </Stack>
      ))}
      <Modal
        opened={incidents !== null}
        onClose={() => setIncidents(null)}
        closeButtonProps={{ 'aria-label': 'Close' }}
        title={incidents ? `Incidents — ${incidents.pilot}, ${incidents.roundLabel}` : 'Incidents'}
      >
        <Stack gap="xs">
          {incidents?.flags.map((flag) => (
            <Text key={flag.metricRef} size="sm">
              {metricName(flag.metricRef)}: {flag.value ? 'yes' : 'no'}
            </Text>
          ))}
          {incidents?.penalties.map((penalty, index) => (
            <Stack key={`${penalty.infractionType ?? 'conduct'}.${index}`} gap={0}>
              <Text size="sm">
                {penaltyText(penalty, definitions)}
                {penalty.by ? ` — recorded by ${penalty.by}` : ''}
              </Text>
              {penalty.reason && <Text size="xs">{`Reason: ${penalty.reason}`}</Text>}
              <Text size="xs" c="dimmed">
                {penalty.scope ? `${penalty.scope} scope` : 'Scope not named'}
                {penalty.atRound ? ` · ${roundLabel(penalty)}` : ''}
              </Text>
            </Stack>
          ))}
        </Stack>
      </Modal>
    </Stack>
  )
}

/** Whether a logged penalty names the column's task-round. */
function matchesRound(penalty: LoggedPenalty, column: { key: string }): boolean {
  const [phase, round, taskRound] = column.key.split('.')
  return (
    penalty.atRound &&
    penalty.phaseOrdinal === Number(phase) &&
    penalty.roundOrdinal === Number(round) &&
    penalty.taskRoundOrdinal === Number(taskRound)
  )
}

/** Each result in the round's groups by competitor, in the engine's order. */
function resultsByCompetitor(groups: readonly GroupScore[] | undefined): Map<string, TaskResult[]> {
  const of = new Map<string, TaskResult[]>()
  for (const group of groups ?? []) {
    for (const result of group.results) {
      const id = result.competitorRef.value ?? ''
      const list = of.get(id)
      if (list) {
        list.push(result)
      } else {
        of.set(id, [result])
      }
    }
  }
  return of
}

/** One metric's captured values as people read them: a flight time as M:SS, joined across flights. Display only. */
function metricText(
  task: TaskDefinition | undefined,
  result: TaskResult | undefined,
  entry: EntryView | undefined,
  ref: string,
  byName: Map<string, MetricDefinition>,
): string {
  if (result) {
    const scored = detailValuesForMetric(task, result, ref)
    if (scored.length > 0) {
      const multi = result.flights.length > 1
      return scored
        .map((value) => `${multi ? `F${value.sequence} ` : ''}${formatConsumed(byName.get(ref), ref, value.consumed)}`)
        .join(' · ')
    }
  }
  // What was recorded, where scoring read nothing: a landing the normalised
  // pass awards, or a metric whose flight has no result yet.
  const recorded = recordedValuesForMetric(entry, ref)
  if (recorded.length === 0) return '—'
  const multi = (entry?.flights.length ?? 0) > 1
  return recorded
    .map((value) => `${multi ? `F${value.sequence} ` : ''}${formatMeasurement(byName.get(ref), value.value)}`)
    .join(' · ')
}

/**
 * A points column's heading, named for what the class scores rather than the
 * measure: "Landing distance" reads "Landing Score" (owner, 2026-11-13). The
 * hint is the metric's own first word, so it isn't written for one class.
 */
function scoreName(ref: string): string {
  return metricName(ref).split(' ')[0] ?? metricName(ref)
}

/**
 * One metric's points from the normalised pass, as the engine sent them
 * (ALES 200's landing, for example), joined across flights and terms; a dash
 * where the engine awarded none. Display only.
 */
function normalisedText(result: TaskResult | undefined, ref: string, task: TaskDefinition | undefined): string {
  if (!result) return '—'
  const points = normalisedPointsForMetric(task, result, ref)
  if (points.length === 0) return '—'
  const multi = result.flights.length > 1
  return points.map((p) => `${multi ? `F${p.sequence} ` : ''}${formatScore(p.points)}`).join(' · ')
}

/** The round's live entries by competitor: the original where there is one, else whatever counts. */
function entriesByCompetitor(list: readonly EntryView[] | undefined): Map<string, EntryView> {
  const of = new Map<string, EntryView>()
  for (const view of list ?? []) {
    if (view.annulment) continue
    const competitor = view.competitorRef.value ?? ''
    const prev = of.get(competitor)
    if (!prev || (prev.role !== 'Original' && view.role === 'Original')) of.set(competitor, view)
  }
  return of
}

function MetricCell({ text }: { text: string }) {
  if (text === '—') {
    return (
      <Table.Td ta="right">
        <Text inherit c="dimmed">
          —
        </Text>
      </Table.Td>
    )
  }
  return <Table.Td ta="right">{text}</Table.Td>
}
