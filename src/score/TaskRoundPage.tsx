// Choosing the pilot (score-capture.md WI-4). Group by
// group in draw order, each pilot flagged from the engine's recording view,
// which is polled while the page is open, with the values entered so far
// alongside.

import { Alert, Badge, Button, Group, NavLink, Stack, Text, TextInput, Title } from '@mantine/core'
import { Navigate, useParams } from '@tanstack/react-router'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { isApiError } from '../api/errors'
import { useCompetitionRecord, useRoster, useRecording, useTaskRoundLabel } from '../common/queries'
import { usePerson } from '../session/person'
import { competitorEntry, isLiveCompetitor, isOrganiser } from '../shell/access'
import { AnchorLink, ButtonLink, NavLinkLink } from '../shell/links'
import { NotFound } from '../shell/NotFound'
import { LoadFailed, PageLoader, Refused } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import {
  findTaskRound,
  groupOf,
  isClosed,
  neighbours,
  ordinal,
  taskDefinition,
  taskRoundLabel,
  type DrawnTaskRound,
  type TaskDefinition,
  type TaskRoundRef,
} from '../common/taskRounds'
import { formatMeasurement, metricName } from '../common/metricDisplay'
import { useTaskRoundEntries } from '../common/queries'
import { needsRecording } from './enterRows'
import { ScoreGate } from './ScoreGate'
import { notRecordedCount } from '../common/recording'
import { pilotStatus, statusLabel, type PilotStatus } from './status'

const POLL_MS = 15_000

export function TaskRoundPage() {
  const params = useParams({ from: '/competitions/$competitionId/score/$phase/$round/$taskRound' })
  const phaseOrdinal = ordinal(params.phase, 0)
  const roundOrdinal = ordinal(params.round, 1)
  const taskRoundOrdinal = ordinal(params.taskRound, 1)
  const at =
    phaseOrdinal === undefined || roundOrdinal === undefined || taskRoundOrdinal === undefined
      ? undefined
      : { competitionId: params.competitionId, phaseOrdinal, roundOrdinal, taskRoundOrdinal }
  usePageTitle(useTaskRoundLabel(params.competitionId, at), 'Score')
  return (
    <ScoreGate competitionId={params.competitionId}>
      {at === undefined ? <NotFound what="task-round" /> : <Pilots at={at} />}
    </ScoreGate>
  )
}

function Pilots({ at }: { at: TaskRoundRef }) {
  const person = usePerson()
  const record = useCompetitionRecord(at.competitionId)
  const roster = useRoster(at.competitionId)
  const recording = useRecording(at, POLL_MS)
  // The entered values arrive after the list: the pilots show from the
  // recording view, and their measurements pop in when the entries read.
  const entries = useTaskRoundEntries(at, POLL_MS)
  const [search, setSearch] = useState('')

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (recording.isError) return <LoadFailed error={recording.error} onRetry={() => void recording.refetch()} />
  if (record.isPending || roster.isPending || recording.isPending) return <PageLoader label="Loading the pilots…" />

  const { competition } = record.data
  const drawn = findTaskRound(competition, at)
  if (!drawn) return <NotFound what="task-round" />
  const { previous, next } = neighbours(competition, at)

  // Own-entry policy: a pilot picks only themselves (organisers see
  // everything). The Score area gate already keeps out non-competitors, so a
  // missing holding here is a stale read, refused rather than guessed.
  const selfOnly = competition.capturePolicy?.mode === 'OwnEntryOnly' && !isOrganiser(person)
  const ownId = selfOnly ? competitorEntry(person, competition)?.id.value : undefined
  if (selfOnly && (ownId === undefined || !isLiveCompetitor(person, competition))) {
    return (
      <Refused title="You can't enter scores for this competition">
        Only competitors entered in this competition can enter scores for it. Ask an organiser if you should be able to.
      </Refused>
    )
  }
  // Own-entry shortcut: the pilot has only themselves to choose here, so a
  // choice of one is no choice — go straight to their own page. ScoreHome
  // already links there directly; this catches direct visits and bookmarks.
  if (selfOnly && ownId && groupOf(drawn.taskRound, ownId) !== undefined) {
    return (
      <Navigate
        to="/competitions/$competitionId/score/$phase/$round/$taskRound/$competitorId"
        params={{
          competitionId: at.competitionId,
          phase: String(at.phaseOrdinal),
          round: String(at.roundOrdinal),
          taskRound: String(at.taskRoundOrdinal),
          competitorId: ownId,
        }}
        replace
      />
    )
  }
  const source = selfOnly
    ? drawn.taskRound.groups
        .filter((group) => group.competitorRefs.some((ref) => ref.value === ownId))
        .map((group) => ({ ...group, competitorRefs: group.competitorRefs.filter((ref) => ref.value === ownId) }))
    : drawn.taskRound.groups
  const byId = new Map(roster.data.entries.map((entry) => [entry.competitorRef.value, entry]))
  const { notRecorded, expected } = notRecordedCount(recording.data)
  const spots = new Map(
    recording.data.groups.flatMap((group) => group.spots.map((spot) => [spot.competitorRef.value, spot.spot])),
  )
  const task = taskDefinition(competition, drawn.taskRound.taskRef)
  // A name-or-number search narrows the list, and unrecorded pilots come
  // first within each group — grouped as before, never gated (law 6;
  // competitor-shell.md WI-9).
  const needle = search.trim().toLowerCase()
  const matches = (id: string): boolean => {
    if (needle === '') return true
    const entry = byId.get(id)
    return (entry?.name ?? '').toLowerCase().includes(needle) || String(entry?.competitorNumber ?? '').includes(needle)
  }
  const rank = (id: string): number => {
    if (byId.get(id)?.withdrawn) return 2
    return needsRecording(pilotStatus(recording.data, id)) ? 0 : 1
  }
  const groups = source
    .map((group) => ({
      ...group,
      competitorRefs: [...group.competitorRefs]
        .filter((ref) => matches(ref.value ?? ''))
        .sort((a, b) => rank(a.value ?? '') - rank(b.value ?? '')),
    }))
    .filter((group) => group.competitorRefs.length > 0)
  // The live entry per pilot: the Original where there is one, else any live
  // entry (a reflight may have annulled the Original). Annulled entries hold
  // nothing to show.
  const byCompetitor = new Map<string, Schema<'EntryView'>[]>()
  for (const entry of entries.data ?? []) {
    if (entry.annulment) continue
    const id = entry.competitorRef.value ?? ''
    byCompetitor.set(id, [...(byCompetitor.get(id) ?? []), entry])
  }
  const enteredOf = (id: string): Schema<'EntryView'> | undefined => {
    const list = byCompetitor.get(id)
    return list?.find((entry) => entry.role === 'Original') ?? list?.[0]
  }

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
        {entries.isError && !entries.data && (
          <Text size="sm" c="dimmed" role="status">
            {isApiError(entries.error, 'taskRoundEntries.inconsistent')
              ? 'SoarScore found a problem in the values entered so far and can’t show them. Tell an organiser.'
              : 'The values entered so far couldn’t be loaded. They’ll show when SoarScore answers.'}
          </Text>
        )}
      </Stack>

      <RoundNav at={at} previous={previous} next={next} />

      {!selfOnly && (
        <TextInput
          label="Find a pilot"
          placeholder="Name or number"
          value={search}
          onChange={(event) => setSearch(event.currentTarget.value)}
        />
      )}

      {isClosed(drawn.taskRound) && (
        <Alert color="gray" role="group" title={drawn.taskRound.state === 'Annulled' ? 'Annulled' : 'Complete'}>
          No new pilots can be entered until an organiser reopens it. Values missing from pilots already entered can
          still be added or corrected.
        </Alert>
      )}

      {groups.map((group) => (
        <Stack key={group.id.value} gap={0} component="nav" aria-label={`Group ${group.ordinal}`}>
          <Text size="sm" fw={600} mb={4}>
            Group {group.ordinal}
          </Text>
          {group.competitorRefs.map((competitorRef) => {
            const id = competitorRef.value ?? ''
            const entry = byId.get(id)
            const name = entry ? entry.name : 'Unknown competitor'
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
                description={describe(status, spot, task, enteredOf(id))}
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
      {groups.length === 0 && (
        <Text size="sm" c="dimmed">
          {search.trim() === '' ? 'No pilots in this task-round.' : `No pilots match “${search.trim()}”.`}
        </Text>
      )}
    </Stack>
  )
}

/**
 * Step between the draw's task-rounds without returning to the round list
 * (draw order; law 6). A side with no neighbour is disabled. The rounds are
 * every drawn task-round, as on the results task-round page.
 */
function RoundNav({
  at,
  previous,
  next,
}: {
  at: TaskRoundRef
  previous: DrawnTaskRound | undefined
  next: DrawnTaskRound | undefined
}) {
  const params = (ref: TaskRoundRef) => ({
    competitionId: at.competitionId,
    phase: String(ref.phaseOrdinal),
    round: String(ref.roundOrdinal),
    taskRound: String(ref.taskRoundOrdinal),
  })
  return (
    <Group grow gap="xs" wrap="nowrap" component="nav" aria-label="Rounds">
      {previous ? (
        <ButtonLink
          size="sm"
          px="xs"
          variant="light"
          to="/competitions/$competitionId/score/$phase/$round/$taskRound"
          params={params(previous.ref)}
        >
          ← Previous round
        </ButtonLink>
      ) : (
        <Button size="sm" px="xs" variant="light" disabled>
          ← Previous round
        </Button>
      )}
      {next ? (
        <ButtonLink
          size="sm"
          px="xs"
          variant="light"
          to="/competitions/$competitionId/score/$phase/$round/$taskRound"
          params={params(next.ref)}
        >
          Next round →
        </ButtonLink>
      ) : (
        <Button size="sm" px="xs" variant="light" disabled>
          Next round →
        </Button>
      )}
    </Group>
  )
}

function describe(
  status: PilotStatus,
  spot: number | undefined,
  task: TaskDefinition | undefined,
  entered: Schema<'EntryView'> | undefined,
): string | undefined {
  const parts: string[] = []
  if (spot !== undefined) parts.push(`Spot ${spot}`)
  if (entered) {
    // The values entered so far, flight by flight, in the task's own metric
    // order — the same figures the results drill-down shows once scored.
    const order = new Map((task?.metrics ?? []).map((m, i) => [m.name, i] as const))
    const byName = new Map((task?.metrics ?? []).map((m) => [m.name, m] as const))
    const flights = [...entered.flights].sort((a, b) => a.sequence - b.sequence)
    for (const flight of flights) {
      if (flight.measurements.length === 0) continue
      const shown = [...flight.measurements].sort(
        (a, b) =>
          (order.get(a.metric) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.metric) ?? Number.MAX_SAFE_INTEGER) ||
          a.metric.localeCompare(b.metric),
      )
      parts.push(
        `Flight ${flight.sequence}: ${shown.map((m) => `${metricName(m.metric).toLowerCase()} ${formatMeasurement(byName.get(m.metric), m.value)}`).join(', ')}`,
      )
    }
  }
  if (status.kind === 'missing') {
    for (const flight of status.flights) {
      parts.push(`Flight ${flight.sequence}: ${flight.metrics.map(metricName).join(', ').toLowerCase()}`)
    }
  }
  return parts.length > 0 ? parts.join(' · ') : undefined
}
