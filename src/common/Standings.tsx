// The standings section (director-shell-run-the-day.md WI-10, lifted from
// results-and-standings.md WI-4): the heading with the detailed-view link, the
// finalisation banner or provisional badge, the changed-since-finalisation
// alert, the table (the signed-in person's own row highlighted) and the tie annotations. Read-only, no organiser controls:
// Results and Close both render it, and the controls live on Close.
//
// It lives in src/common/ so Organise and Results can share it, and the law-3
// lint rule (eslint.config.js) still covers it through its explicit entry in
// the rule's `files`. Everything is the engine's: nothing here computes a
// score.

import { Alert, Group, Stack, Table, Text } from '@mantine/core'
import { useCompetitionRecord, useRoster } from './queries'
import { AnchorLink, ButtonLink } from '../shell/links'
import { usePerson } from '../session/person'
import { competitorEntry } from '../shell/access'
import { LoadFailed, PageLoader } from '../shell/notices'
import { formatScore } from '../shell/formatScore'
import { usePendingTieBreaks, useStandings, BIG_SCREEN_POLL_MS } from './queries'
import { RefusalNotice } from './RefusalNotice'
import { scoreRefusal } from './refusals'
import {
  belowMinimumSummary,
  declaredText,
  latestFinalisation,
  settledBy,
  standingRows,
  type StandingRow,
} from './standings'
import { allRoundsClosed } from './taskRounds'
import { timeOf } from './resultsText'
import { PageTitle, SectionTitle } from '../shell/headings'
import { StatusBadge } from './StatusBadge'

const NUMBERS = { fontVariantNumeric: 'tabular-nums' } as const

export function Standings({
  competitionId,
  poll,
  linkPilots = false,
  section = false,
}: {
  competitionId: string
  poll: number
  /** Results rows open a pilot's breakdown; Close's read-only rows do not (results-row-links-to-pilot.md WI-1). */
  linkPilots?: boolean
  /** Set where the screen has its own title, so this is one part of it (Close). */
  section?: boolean
}) {
  const standings = useStandings(competitionId, poll)
  const ties = usePendingTieBreaks(competitionId, poll)
  const roster = useRoster(competitionId)
  const record = useCompetitionRecord(competitionId)
  const person = usePerson()
  const refusal = scoreRefusal(standings.error)
  const finalisation = latestFinalisation(record.data?.competition.finalisations)
  const heading = (
    <Group justify="space-between" align="center">
      {section ? <SectionTitle>Standings</SectionTitle> : <PageTitle>Standings</PageTitle>}
      <Group gap="xs">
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
  // Every drawn task-round is closed: nothing more is coming, so the note says so instead of "as recorded so far".
  const allClosed = record.data ? allRoundsClosed(record.data.competition) : false
  const myId = record.data ? competitorEntry(person, record.data.competition)?.id.value : undefined
  const changed = rows.filter((row) => row.declared).length
  const shortfall = finalisation ? belowMinimumSummary(finalisation) : undefined

  return (
    <Stack gap="sm">
      {heading}
      {finalisation ? (
        <Stack gap="2xs">
          <Text size="sm">
            Finalised {new Date(finalisation.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}{' '}
            by {finalisation.by}.
          </Text>
          {shortfall && (
            <Text size="sm">
              Declared below the class minimum ({shortfall}).
              {finalisation.belowMinimumReason ? ` Reason: ${finalisation.belowMinimumReason}` : ''}
            </Text>
          )}
        </Stack>
      ) : (
        <Group gap="2xs">
          <StatusBadge status="provisional" />
          <Text size="sm">
            {allClosed
              ? 'All scores entered. Results not yet finalised.'
              : 'As recorded so far. Places change as scores come in.'}
          </Text>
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
          <StandingsTable
            rows={rows}
            big={poll === BIG_SCREEN_POLL_MS}
            competitionId={competitionId}
            myId={myId}
            linkPilots={linkPilots}
          />
        </>
      )}
    </Stack>
  )
}

function StandingsTable({
  rows,
  big,
  competitionId,
  myId,
  linkPilots,
}: {
  rows: StandingRow[]
  big: boolean
  competitionId: string
  myId: string | undefined
  linkPilots: boolean
}) {
  const table = (
    <Table fz={big ? 'lg' : 'sm'} verticalSpacing={big ? 'sm' : '2xs'} aria-label="Standings" style={NUMBERS}>
      <Table.Thead>
        <Table.Tr>
          <Table.Th w="3.5em">Place</Table.Th>
          <Table.Th>Pilot</Table.Th>
          <Table.Th ta="right">Score</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map((row) => (
          <Table.Tr
            key={row.competitorId}
            bg={row.competitorId === myId ? 'var(--mantine-color-blue-light)' : undefined}
          >
            <Table.Td fw={600}>{row.place}</Table.Td>
            <Table.Td>
              {linkPilots ? (
                <AnchorLink
                  to="/competitions/$competitionId/results/pilot/$competitorId"
                  params={{ competitionId, competitorId: row.competitorId }}
                >
                  {row.pilot}
                  {row.competitorId === myId && ' (you)'}
                </AnchorLink>
              ) : (
                <Text inherit>
                  {row.pilot}
                  {row.competitorId === myId && ' (you)'}
                </Text>
              )}
              <PilotNotes row={row} />
            </Table.Td>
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
  return table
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
