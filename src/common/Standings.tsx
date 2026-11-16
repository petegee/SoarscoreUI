// The standings section (director-shell-run-the-day.md WI-10, lifted from
// results-and-standings.md WI-4): the heading with the detailed-view link, the
// finalisation banner or provisional badge, the changed-since-finalisation
// alert, the table and the tie annotations. Read-only, no organiser controls:
// Results and Close both render it, and the controls live on Close.
//
// It lives in src/common/ so Organise and Results can share it, and the law-3
// lint rule (eslint.config.js) still covers it through its explicit entry in
// the rule's `files`. Everything is the engine's: nothing here computes a
// score.

import { Alert, Badge, Button, Group, Stack, Table, Text, Title } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { useState } from 'react'
import { useCompetitionRecord, useRoster } from './queries'
import { ButtonLink } from '../shell/links'
import { LoadFailed, PageLoader } from '../shell/notices'
import { formatScore } from '../shell/formatScore'
import { usePendingTieBreaks, useStandings, useTaskRoundResults, BIG_SCREEN_POLL_MS } from './queries'
import { RefusalNotice } from './RefusalNotice'
import { scoreRefusal } from './refusals'
import {
  declaredText,
  latestFinalisation,
  roundScoreOf,
  settledBy,
  standingRows,
  type RoundScore,
  type StandingRow,
} from './standings'
import { drawAccepted, drawnTaskRounds, taskRoundLabel, type DrawnTaskRound } from './taskRounds'
import { timeOf } from './resultsText'

const NUMBERS = { fontVariantNumeric: 'tabular-nums' } as const

export function Standings({
  competitionId,
  poll,
  showRounds = false,
}: {
  competitionId: string
  poll: number
  /** The Results page's round columns: each accepted task-round's normalised score per pilot. */
  showRounds?: boolean
}) {
  const standings = useStandings(competitionId, poll)
  const ties = usePendingTieBreaks(competitionId, poll)
  const roster = useRoster(competitionId)
  const record = useCompetitionRecord(competitionId)
  const refusal = scoreRefusal(standings.error)
  const finalisation = latestFinalisation(record.data?.competition.finalisations)
  // Round columns show by default on a laptop or big screen; on a phone they wait for the pilot to ask.
  const wide = useMediaQuery('(min-width: 48em)')
  const [roundsOpen, setRoundsOpen] = useState<boolean | null>(null)
  const roundsWanted = showRounds && (roundsOpen ?? wide)
  const competition = record.data?.competition
  const roundsShown =
    roundsWanted && competition
      ? drawnTaskRounds(competition).filter((d) => drawAccepted(competition, d.ref.phaseOrdinal))
      : []
  const roundReads = useTaskRoundResults(
    roundsShown.map((d) => d.ref),
    poll,
  )
  const columns: RoundColumn[] = roundsShown.map((drawn, index) => {
    const read = roundReads[index]
    return {
      key: `${drawn.ref.phaseOrdinal}.${drawn.ref.roundOrdinal}.${drawn.ref.taskRoundOrdinal}`,
      short: competition ? taskRoundLabel(competition, drawn) : `Round ${drawn.ref.roundOrdinal}`,
      drawn,
      scores: read?.data,
      failed: read?.isError ?? false,
    }
  })

  const heading = (
    <Group justify="space-between" align="center">
      <Title order={2} size="h3">
        Standings
      </Title>
      <Group gap="xs">
        {showRounds && (
          <Button variant="default" size="xs" aria-expanded={roundsWanted} onClick={() => setRoundsOpen(!roundsWanted)}>
            {roundsWanted ? 'Hide round scores' : 'Show round scores'}
          </Button>
        )}
        {(standings.data?.scores.length ?? 0) > 0 && (
          <ButtonLink
            to="/competitions/$competitionId/results/detailed"
            params={{ competitionId }}
            variant="default"
            size="xs"
          >
            Detailed view
          </ButtonLink>
        )}
      </Group>
    </Group>
  )
  if (refusal) {
    return (
      <Stack gap="sm">
        {heading}
        <RefusalNotice
          refusal={refusal}
          competitionId={competitionId}
          params={record.data?.competition.adoptedRules.definition.parameters}
        />
      </Stack>
    )
  }
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (!standings.data) {
    if (standings.isError) return <LoadFailed error={standings.error} onRetry={() => void standings.refetch()} />
    return <PageLoader label="Loading the standings…" />
  }
  if (!roster.data) return <PageLoader label="Loading the standings…" />

  const rows = standingRows(standings.data.scores, roster.data.entries, ties.data?.ties ?? [], finalisation)
  const changed = rows.filter((row) => row.declared).length

  return (
    <Stack gap="sm">
      {heading}
      {finalisation ? (
        <Text size="sm">
          Finalised {new Date(finalisation.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}{' '}
          by {finalisation.by}.
        </Text>
      ) : (
        <Group gap={6}>
          <Badge color="orange" variant="light">
            Provisional
          </Badge>
          <Text size="sm">As recorded so far. Places change as scores come in.</Text>
        </Group>
      )}
      <Text size="xs" c="dimmed" aria-live="polite">
        {standings.isError
          ? `Couldn't refresh just now. Showing the standings from ${timeOf(standings.dataUpdatedAt)}.`
          : `Updated ${timeOf(standings.dataUpdatedAt)}.`}
      </Text>

      {finalisation && changed > 0 && (
        <Alert color="yellow" title="Changed since finalisation" role="group">
          {changed === 1 ? "1 pilot's result differs" : `${changed} pilots' results differ`} from what was declared. The
          declared results stand as published; the standings show what the record gives now.
        </Alert>
      )}

      {standings.data.scores.length === 0 ? (
        <Text c="dimmed">No results yet. Standings appear once scores are entered.</Text>
      ) : (
        <>
          {columns.length > 0 && (
            <Text size="xs" c="dimmed">
              Each round is the pilot's score there, after normalising within its group. — means not yet recorded or not
              drawn.
              {columns.some((c) => c.failed) && " Couldn't load some rounds just now, so they may be out of date."}
            </Text>
          )}
          <StandingsTable rows={rows} big={poll === BIG_SCREEN_POLL_MS} columns={columns} />
        </>
      )}
    </Stack>
  )
}

/** One task-round's column: its drawn ref, the engine's group scores for it, and whether its read failed. */
interface RoundColumn {
  key: string
  short: string
  drawn: DrawnTaskRound
  scores: Parameters<typeof roundScoreOf>[1]
  failed: boolean
}

function StandingsTable({ rows, big, columns }: { rows: StandingRow[]; big: boolean; columns: RoundColumn[] }) {
  const table = (
    <Table fz={big ? 'lg' : 'sm'} verticalSpacing={big ? 'sm' : 6} aria-label="Standings" style={NUMBERS}>
      <Table.Thead>
        <Table.Tr>
          <Table.Th w="3.5em">Place</Table.Th>
          <Table.Th>Pilot</Table.Th>
          {columns.map((column) => (
            <Table.Th key={column.key} ta="right" style={{ whiteSpace: 'nowrap' }}>
              {column.short}
            </Table.Th>
          ))}
          <Table.Th ta="right">Score</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map((row) => (
          <Table.Tr key={row.competitorId}>
            <Table.Td fw={600}>{row.place}</Table.Td>
            <Table.Td>
              <Text inherit>{row.pilot}</Text>
              <PilotNotes row={row} />
            </Table.Td>
            {columns.map((column) => (
              <Table.Td key={column.key} ta="right">
                <RoundCell cell={roundScoreOf(column.drawn.taskRound, column.scores, row.competitorId)} />
              </Table.Td>
            ))}
            <Table.Td ta="right" fw={row.score === undefined ? undefined : 600}>
              {row.score === undefined ? (
                <Text inherit c="dimmed">
                  {row.withdrawn ? 'Withdrawn' : 'No result yet'}
                </Text>
              ) : (
                formatScore(row.score)
              )}
            </Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  )
  // Round columns can outgrow a phone: scroll inside the table, never the page.
  return columns.length === 0 ? table : <Table.ScrollContainer minWidth="max-content">{table}</Table.ScrollContainer>
}

function RoundCell({ cell }: { cell: RoundScore }) {
  if (cell.state === 'score') return <>{formatScore(cell.score)}</>
  if (cell.state === 'annulled')
    return (
      <Text inherit c="dimmed">
        Annulled
      </Text>
    )
  return (
    <Text inherit c="dimmed">
      —
    </Text>
  )
}

function PilotNotes({ row }: { row: StandingRow }) {
  return (
    <>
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
      {row.tie && (
        <Text size="xs" c="orange">
          Tie for ={row.tie.sharedPlace}, to be settled by {settledBy(row.tie.directive)}
        </Text>
      )}
      {row.declared && (
        <Text size="xs" c="yellow.8">
          {declaredText(row.declared)}
        </Text>
      )}
    </>
  )
}
