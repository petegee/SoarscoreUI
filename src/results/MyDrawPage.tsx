// The competitor's own draw (competitor-draw-and-standings.md WI-3;
// docs/jobs-to-be-done.md C4, C5, C7): one phone-sized row per task-round the
// person is drawn in, in draw order — round, task, group, spot and group-mates,
// each with the engine's meeting count; and, for a closed task-round, the
// engine's result for their group with them
// highlighted. Everything is the engine's; nothing is computed here (law 3).
// It shows the plan the engine holds and never says what is flying or is next
// (law 6; kanban/deferred-decisions.md "No run-control").

import { Badge, Card, Group, Loader, Stack, Switch, Table, Text, Title } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import type { Schema } from '../api/client'
import { useCompetitionRecord, usePollInterval, useRoster, useTaskRoundResults } from '../common/queries'
import { scoreRefusal } from '../common/refusals'
import type { TaskRoundRef } from '../common/taskRounds'
import { usePerson } from '../session/person'
import { competitorEntry, isLiveCompetitor } from '../shell/access'
import { explainLoadFailure } from '../shell/explainLoad'
import { formatScore } from '../shell/formatScore'
import { AnchorLink, ButtonLink } from '../shell/links'
import { LoadFailed, PageLoader, Refused } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { hideCompleted, myDrawRows, type MyDrawRow } from './myDraw'

type GroupScore = Schema<'GroupScoreView'>
type RosterEntry = Schema<'CompetitionRosterEntry'>
type TaskRoundQuery = ReturnType<typeof useTaskRoundResults>[number]

const NUMBERS = { fontVariantNumeric: 'tabular-nums' } as const

/** A task-round's coordinate as a map key, matching a row to its result query. */
function refKey(ref: TaskRoundRef): string {
  return `${ref.phaseOrdinal}.${ref.roundOrdinal}.${ref.taskRoundOrdinal}`
}

export function MyDrawPage() {
  const { competitionId } = useParams({ from: '/competitions/$competitionId/my-draw' })
  const poll = usePollInterval()
  const person = usePerson()
  const record = useCompetitionRecord(competitionId)
  const roster = useRoster(competitionId)
  const [hideClosed, setHideClosed] = useState(false)
  usePageTitle('My draw')

  const competition = record.data?.competition
  const competitorId = competition ? competitorEntry(person, competition)?.id.value : undefined
  const rows =
    competition && roster.data && competitorId
      ? myDrawRows(competition, record.data?.pairwiseCoOccurrence ?? [], roster.data.entries, competitorId)
      : []
  const closedRows = rows.filter((row) => row.closed)
  // The person's closed task-rounds only: an open one has no result to show.
  const results = useTaskRoundResults(
    closedRows.map((row) => row.ref),
    poll,
  )
  const resultOf = new Map(closedRows.map((row, index) => [refKey(row.ref), results[index]] as const))

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (!competition || !roster.data) return <PageLoader label="Loading your draw…" />

  if (!isLiveCompetitor(person, competition)) {
    return (
      <Refused title="No draw for you here">
        You aren't entered in this competition (or you've withdrawn), so there's no draw of yours.{' '}
        <AnchorLink to="/competitions/$competitionId/results" params={{ competitionId }}>
          See the results
        </AnchorLink>
        .
      </Refused>
    )
  }

  const byId = new Map(roster.data.entries.map((entry) => [entry.competitorRef.value ?? '', entry]))
  const shown = hideCompleted(rows, hideClosed)

  return (
    <Stack gap="md">
      <Group justify="space-between" align="center">
        <Title order={2} size="h3">
          My draw
        </Title>
        <ButtonLink to="/competitions/$competitionId/results" params={{ competitionId }} variant="default" size="xs">
          Full results
        </ButtonLink>
      </Group>
      {rows.length === 0 ? (
        <Text c="dimmed">You aren't drawn in any task-round yet. The draw appears here once it's accepted.</Text>
      ) : (
        <>
          <Switch
            label="Hide completed rounds"
            checked={hideClosed}
            onChange={(event) => setHideClosed(event.currentTarget.checked)}
          />
          {shown.length === 0 ? (
            <Text c="dimmed">Every task-round you're drawn in is completed.</Text>
          ) : (
            shown.map((row) => (
              <DrawRow
                key={refKey(row.ref)}
                row={row}
                competitionId={competitionId}
                competitorId={competitorId}
                byId={byId}
                result={resultOf.get(refKey(row.ref))}
              />
            ))
          )}
        </>
      )}
    </Stack>
  )
}

function DrawRow({
  row,
  competitionId,
  competitorId,
  byId,
  result,
}: {
  row: MyDrawRow
  competitionId: string
  competitorId: string | undefined
  byId: Map<string, RosterEntry>
  result: TaskRoundQuery | undefined
}) {
  const scores = result?.data?.find((group) => group.groupRef.value === row.groupId)
  return (
    <Card withBorder padding="sm" component="article" aria-label={row.label}>
      <Stack gap="xs">
        <Group justify="space-between" align="flex-start" wrap="nowrap">
          <Text fw={600}>{row.label}</Text>
          <Badge color={row.closed ? 'gray' : 'orange'} variant="light">
            {row.state}
          </Badge>
        </Group>
        <Text size="sm">
          Group {row.groupOrdinal}
          {row.spot !== undefined && ` · spot ${row.spot}`}
        </Text>
        {row.mates.length > 0 && (
          <>
            <Text size="sm" fw={500}>
              With
            </Text>
            <Stack gap={2} role="list" aria-label="Group-mates">
              {row.mates.map((mate) => (
                <Text key={mate.competitorId} size="sm" role="listitem">
                  {mate.name} ({meetsText(mate.meetings)})
                </Text>
              ))}
            </Stack>
          </>
        )}
        {row.closed ? (
          <ClosedRowResult
            row={row}
            result={result}
            scores={scores}
            competitorId={competitorId}
            byId={byId}
            competitionId={competitionId}
          />
        ) : (
          <Text size="sm" c="dimmed">
            No result yet.
          </Text>
        )}
      </Stack>
    </Card>
  )
}

/** A completed task-round's result for the person's group, or why there is none. */
function ClosedRowResult({
  row,
  result,
  scores,
  competitorId,
  byId,
  competitionId,
}: {
  row: MyDrawRow
  result: TaskRoundQuery | undefined
  scores: GroupScore | undefined
  competitorId: string | undefined
  byId: Map<string, RosterEntry>
  competitionId: string
}) {
  const refusal = scoreRefusal(result?.error)
  let body: ReactNode
  if (!result || result.isPending) {
    body = <Loader size={14} />
  } else if (refusal) {
    // A score read refused by design is a state, not a failure: the words
    // explain what the results wait on (docs/architecture.md §5).
    body = (
      <Text size="sm" c="dimmed">
        {refusal.waiting}
      </Text>
    )
  } else if (result.isError) {
    // An `auth.*` (or other) refusal: the engine authorises every read.
    body = (
      <Text size="sm" c="dimmed">
        {explainLoadFailure(result.error)}
      </Text>
    )
  } else if (!scores) {
    body = (
      <Text size="sm" c="dimmed">
        Result not published yet.
      </Text>
    )
  } else {
    body = (
      <Table fz="sm" verticalSpacing={2} aria-label={`${row.label} result`} style={NUMBERS}>
        <Table.Tbody>
          {scores.results.map((scoreResult) => {
            const id = scoreResult.competitorRef.value ?? ''
            // A dummy names no pilot: shown by its label, greyed, for reference only.
            const dummy = scoreResult.referenceOnly
            const entry = byId.get(id)
            const mine = !dummy && id === competitorId
            const winner = !dummy && scores.winnerRef?.value === id
            return (
              <Table.Tr key={dummy ? `dummy-${scoreResult.label}` : id} c={dummy ? 'dimmed' : undefined}>
                <Table.Td>
                  <Group gap={6} wrap="nowrap">
                    <Text inherit fw={mine ? 700 : undefined}>
                      {dummy ? (scoreResult.label ?? 'Dummy') : (entry?.name ?? 'Unknown competitor')}
                      {mine && ' (you)'}
                    </Text>
                    {dummy && (
                      <Badge color="gray" variant="light" size="sm">
                        Reference only
                      </Badge>
                    )}
                    {winner && (
                      <Badge color="green" variant="light" size="sm">
                        Winner
                      </Badge>
                    )}
                  </Group>
                </Table.Td>
                <Table.Td ta="right" fw={mine ? 700 : undefined}>
                  {scoreResult.state === 'Valid' ? (
                    formatScore(scoreResult.rawScore)
                  ) : (
                    <Text inherit c="dimmed">
                      No result
                    </Text>
                  )}
                </Table.Td>
              </Table.Tr>
            )
          })}
        </Table.Tbody>
      </Table>
    )
  }
  return (
    <Stack gap={4}>
      {body}
      <AnchorLink
        to="/competitions/$competitionId/results/$phase/$round/$taskRound"
        params={{
          competitionId,
          phase: String(row.ref.phaseOrdinal),
          round: String(row.ref.roundOrdinal),
          taskRound: String(row.ref.taskRoundOrdinal),
        }}
        size="sm"
      >
        Full round results
      </AnchorLink>
    </Stack>
  )
}

/** How often the pair meets as people read it. Display only; the count is the engine's. */
function meetsText(count: number): string {
  return count === 1 ? 'meets once' : `meets ${count}×`
}
