// The competitor's own entries (competitor-shell.md WI-6). A phone-first list
// of the person's own unrecorded entries, in draw order, with everything
// already recorded still reachable below. Gated by `canEnterOwnScores` (through
// EnterGate), not the Score area's gate.
//
// It is not a "queue": nothing here is FIFO or run order, and it never says
// which entry was just flown (law 6; kanban/deferred-decisions.md "No
// run-control").

import { Alert, Badge, Stack, Text, Title } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import type { Schema } from '../api/client'
import { useCompetitionRecord, useRecordings } from '../common/queries'
import { taskRoundLabel } from '../common/taskRounds'
import { usePerson } from '../session/person'
import { canScoreOthers, competitorEntry } from '../shell/access'
import { AnchorLink, NavLinkLink } from '../shell/links'
import { PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { EnterGate } from './EnterGate'
import { enterRows, ownDrawnTaskRounds, type EnterRow } from './enterRows'
import { statusLabel } from './status'

const POLL_MS = 30_000

export function EnterPage() {
  const { competitionId } = useParams({ from: '/competitions/$competitionId/enter' })
  usePageTitle('Your entries')
  return (
    <EnterGate competitionId={competitionId}>
      <Entries competitionId={competitionId} />
    </EnterGate>
  )
}

function Entries({ competitionId }: { competitionId: string }) {
  const person = usePerson()
  const record = useCompetitionRecord(competitionId)
  const competition = record.data?.competition
  const competitorId = competition ? competitorEntry(person, competition)?.id.value : undefined
  const drawn = competition && competitorId ? ownDrawnTaskRounds(competition, competitorId) : []
  const recordings = useRecordings(
    drawn.map((d) => d.drawn.ref),
    POLL_MS,
  )
  if (!competition || competitorId === undefined) return <PageLoader label="Loading your entries…" />

  // A recording read still in flight, or failed, must not read as "not
  // recorded" (R5): asserting a status the engine hasn't given would be wrong,
  // and a competitor could act on it.
  if (recordings.some((r) => r.isPending)) return <PageLoader label="Loading your entries…" />
  if (recordings.some((r) => r.isError)) {
    return (
      <Alert color="red" role="alert" title="Couldn't load your entries">
        Your recorded entries didn't load. Check your connection and try again.
      </Alert>
    )
  }

  const { pending, recorded } = enterRows(
    competition,
    competitorId,
    recordings.map((r) => r.data),
  )
  const others = canScoreOthers(person, competition)

  return (
    <Stack gap="md">
      <Stack gap={2}>
        <Title order={2} size="h3">
          Your entries
        </Title>
        <Text size="sm" c="dimmed">
          Enter your own scores, in any order. Nothing here is gated on time or order, and this never says which entry
          you just flew.
        </Text>
      </Stack>

      {pending.length === 0 && recorded.length === 0 ? (
        <Alert color="gray" role="group" title="No entries yet">
          You're not drawn in any task-round yet. Once an organiser accepts the draw, your entries appear here.
        </Alert>
      ) : pending.length === 0 ? (
        <Alert color="green" role="group" title="All done">
          Every entry of yours is recorded. Amending them is below.
        </Alert>
      ) : (
        <Stack gap={0} component="nav" aria-label="Not recorded yet">
          {pending.map((row) => (
            <RowLink key={keyOf(row)} competitionId={competitionId} competition={competition} row={row} />
          ))}
        </Stack>
      )}

      {recorded.length > 0 && (
        <Stack gap={0} component="nav" aria-label="Recorded">
          <Title order={3} size="h5" mb={4}>
            Recorded
          </Title>
          {recorded.map((row) => (
            <RowLink key={keyOf(row)} competitionId={competitionId} competition={competition} row={row} />
          ))}
        </Stack>
      )}

      {others && (
        <AnchorLink to="/competitions/$competitionId/score" params={{ competitionId }} size="sm">
          Score another pilot
        </AnchorLink>
      )}
    </Stack>
  )
}

function RowLink({
  competitionId,
  competition,
  row,
}: {
  competitionId: string
  competition: Schema<'Competition'>
  row: EnterRow
}) {
  const { text, color } = statusLabel(row.status)
  const parts = [
    `Group ${row.group.ordinal}`,
    row.spot !== undefined ? `Spot ${row.spot}` : undefined,
    row.summary,
  ].filter((part): part is string => part !== undefined && part !== '')
  return (
    <NavLinkLink
      to="/competitions/$competitionId/enter/$phase/$round/$taskRound"
      params={{
        competitionId,
        phase: String(row.ref.phaseOrdinal),
        round: String(row.ref.roundOrdinal),
        taskRound: String(row.ref.taskRoundOrdinal),
      }}
      label={taskRoundLabel(competition, row.drawn)}
      description={parts.join(' · ')}
      rightSection={
        <Badge color={color} variant="light">
          {text}
        </Badge>
      }
    />
  )
}

function keyOf(row: EnterRow): string {
  return `${row.ref.phaseOrdinal}.${row.ref.roundOrdinal}.${row.ref.taskRoundOrdinal}`
}
