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
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { AnchorLink, ButtonLink } from '../shell/links'
import { LoadFailed, PageLoader } from '../shell/notices'
import { formatScore } from '../shell/formatScore'
import { usePendingTieBreaks, useStandings, useTaskRoundResults, BIG_SCREEN_POLL_MS } from './queries'
import { explainLoadFailure } from '../shell/explainLoad'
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

// Keep the place and the overall Score in view while the round columns scroll
// inside the table (standings-round-columns-phone.md WI-1).
const PINNED = { backgroundColor: 'var(--mantine-color-body)', zIndex: 2 } as const
const PIN_LEFT = { ...PINNED, position: 'sticky', left: 0 } as const
const PIN_RIGHT = { ...PINNED, position: 'sticky', right: 0 } as const
// Labels wrap at word boundaries on a phone: narrower than one line, but not
// a tall stack of broken words (standings-round-columns-phone.md WI-1).
const ROUND_HEADER_PHONE = { whiteSpace: 'normal' } as const

export function Standings({
  competitionId,
  poll,
  showRounds = false,
  linkPilots = false,
}: {
  competitionId: string
  poll: number
  /** The Results page's round columns: each accepted task-round's normalised score per pilot. */
  showRounds?: boolean
  /** Results rows open a pilot's breakdown; Close's read-only rows do not (results-row-links-to-pilot.md WI-1). */
  linkPilots?: boolean
}) {
  const standings = useStandings(competitionId, poll)
  const ties = usePendingTieBreaks(competitionId, poll)
  const organiser = isOrganiser(usePerson())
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
    const refusal = read?.isError ? scoreRefusal(read.error) : undefined
    return {
      key: `${drawn.ref.phaseOrdinal}.${drawn.ref.roundOrdinal}.${drawn.ref.taskRoundOrdinal}`,
      short: competition ? taskRoundLabel(competition, drawn) : `Round ${drawn.ref.roundOrdinal}`,
      drawn,
      scores: read?.data,
      failed: read?.isError ?? false,
      // A state-only refusal tells a viewer what is waiting and an organiser
      // what to fix; other failures (network, auth) can be retried by anyone.
      failure: read?.isError
        ? refusal
          ? organiser
            ? refusal.fix
            : refusal.waiting
          : explainLoadFailure(read.error)
        : undefined,
      canRetry: read?.isError ? (refusal ? organiser : true) : false,
      retry: () => void read?.refetch(),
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
          {columns.length > 0 && !wide && (
            <Text size="xs" c="dimmed">
              Scroll the table to see each round; the Score column stays in view.
            </Text>
          )}
          <StandingsTable
            rows={rows}
            big={poll === BIG_SCREEN_POLL_MS}
            columns={columns}
            phone={!wide}
            competitionId={competitionId}
            linkPilots={linkPilots}
          />
          {columns.some((column) => column.failure) && (
            <Stack gap="xs">
              {columns
                .filter((column) => column.failure)
                .map((column) => (
                  <Alert key={column.key} color="red" title={column.short} role="group">
                    <Stack gap={6} align="flex-start">
                      <Text size="sm" role="alert">
                        {column.failure}
                      </Text>
                      {column.canRetry && (
                        <Button size="xs" variant="light" color="red" onClick={column.retry}>
                          {`Try again for ${column.short}`}
                        </Button>
                      )}
                    </Stack>
                  </Alert>
                ))}
            </Stack>
          )}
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
  /** Plain words for this column's failed read (standings-round-columns-phone.md WI-2). */
  failure?: string
  canRetry: boolean
  retry: () => void
}

function StandingsTable({
  rows,
  big,
  columns,
  phone,
  competitionId,
  linkPilots,
}: {
  rows: StandingRow[]
  big: boolean
  columns: RoundColumn[]
  phone: boolean
  competitionId: string
  linkPilots: boolean
}) {
  const table = (
    <Table fz={big ? 'lg' : 'sm'} verticalSpacing={big ? 'sm' : 6} aria-label="Standings" style={NUMBERS}>
      <Table.Thead>
        <Table.Tr>
          <Table.Th w="3.5em" style={PIN_LEFT}>
            Place
          </Table.Th>
          <Table.Th>Pilot</Table.Th>
          {columns.map((column) => (
            <Table.Th
              key={column.key}
              ta="right"
              w={phone ? 140 : undefined}
              style={phone ? ROUND_HEADER_PHONE : { whiteSpace: 'nowrap' }}
              fw={500}
            >
              {column.short}
            </Table.Th>
          ))}
          <Table.Th ta="right" style={PIN_RIGHT}>
            Score
          </Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map((row) => (
          <Table.Tr key={row.competitorId}>
            <Table.Td fw={600} style={PIN_LEFT}>
              {row.place}
            </Table.Td>
            <Table.Td>
              {linkPilots ? (
                <AnchorLink
                  to="/competitions/$competitionId/results/pilot/$competitorId"
                  params={{ competitionId, competitorId: row.competitorId }}
                >
                  {row.pilot}
                </AnchorLink>
              ) : (
                <Text inherit>{row.pilot}</Text>
              )}
              <PilotNotes row={row} />
            </Table.Td>
            {columns.map((column) => (
              <Table.Td key={column.key} ta="right">
                <RoundCell cell={roundScoreOf(column.drawn.taskRound, column.scores, row.competitorId)} />
              </Table.Td>
            ))}
            <Table.Td ta="right" fw={row.score === undefined ? undefined : 600} style={PIN_RIGHT}>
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
