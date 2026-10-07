// Reviewing the live draw (kanban/in-progress/draw-review.md WI-4): its groups,
// how evenly pairs meet, and any protected pairs put together. Every figure is
// the engine's; the screen only lays them out.

import { Accordion, Alert, Loader, Stack, Text, Title } from '@mantine/core'
import type { Schema } from '../api/client'
import { explainLoadFailure } from '../shell/explainLoad'
import { taskName } from './draw'
import { MeetingMatrix } from './DrawMatrix'
import { useDrawDiagnostics, useDrawMatrix } from './queries'

type Roster = Schema<'CompetitionRosterView'>

export function DrawReview({
  competitionId,
  competition,
  phase,
  roster,
}: {
  competitionId: string
  competition: Schema<'Competition'>
  phase: Schema<'Phase'>
  roster: Roster
}) {
  const label = competitorLabel(roster)
  const nameLabel = competitorName(roster)
  return (
    <Stack gap="xl">
      <Fairness competitionId={competitionId} label={nameLabel} />
      <Protection competitionId={competitionId} competition={competition} label={label} />
      <Groups competition={competition} phase={phase} label={label} />
    </Stack>
  )
}

/** "#3 Tama", from the roster, by competitor id. */
function competitorLabel(roster: Roster): (id: string | undefined) => string {
  const byId = new Map(roster.entries.map((entry) => [entry.competitorRef.value, entry]))
  return (id) => {
    const entry = byId.get(id)
    return entry ? `#${entry.competitorNumber} ${entry.name}` : 'Unknown competitor'
  }
}

/** "Tama", from the roster, by competitor id: the number-free name for the fairness grid. */
function competitorName(roster: Roster): (id: string | undefined) => string {
  const byId = new Map(roster.entries.map((entry) => [entry.competitorRef.value, entry]))
  return (id) => byId.get(id)?.name ?? 'Unknown competitor'
}

function Groups({
  competition,
  phase,
  label,
}: {
  competition: Schema<'Competition'>
  phase: Schema<'Phase'>
  label: (id: string | undefined) => string
}) {
  const taskRounds = phase.rounds.flatMap((round) =>
    round.taskRounds.map((taskRound) => ({ round: round.ordinal, taskRound })),
  )
  return (
    <Stack gap="sm">
      <Title order={3} size="h4">
        Groups
      </Title>
      <Accordion multiple defaultValue={taskRounds.slice(0, 1).map(({ round, taskRound }) => `${round}-${taskRound.ordinal}`)}>
        {taskRounds.map(({ round, taskRound }) => {
          const multiTask = phase.rounds.find((r) => r.ordinal === round)!.taskRounds.length > 1
          return (
            <Accordion.Item key={`${round}-${taskRound.ordinal}`} value={`${round}-${taskRound.ordinal}`}>
              <Accordion.Control>
                Round {round}
                {multiTask && `, task ${taskRound.ordinal}`} · {taskName(competition, taskRound.taskRef)}
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="sm">
                  {taskRound.groups.map((group) => (
                    <Stack key={group.id.value} gap={2} role="list" aria-label={`Round ${round}, group ${group.ordinal}`}>
                      <Text size="sm" fw={500}>
                        Group {group.ordinal}
                      </Text>
                      {group.competitorRefs.map((ref) => (
                        <Text key={ref.value} size="sm" role="listitem">
                          {label(ref.value)}
                        </Text>
                      ))}
                    </Stack>
                  ))}
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>
          )
        })}
      </Accordion>
    </Stack>
  )
}

function Fairness({ competitionId, label }: { competitionId: string; label: (id: string | undefined) => string }) {
  const matrix = useDrawMatrix(competitionId)
  return (
    <Stack gap="xs">
      <Title order={3} size="h4">
        Fairness
      </Title>
      {matrix.isPending ? (
        <Loader size="xs" />
      ) : matrix.isError ? (
        <Text size="sm" c="red">
          {explainLoadFailure(matrix.error)}
        </Text>
      ) : (
        <>
          <Text size="sm">
            Each pair of competitors meets {range(matrix.data.minMeetings, matrix.data.maxMeetings)} in the
            same group, {matrix.data.meanMeetings.toFixed(1)} on average.
          </Text>
          <MeetingMatrix matrix={matrix.data} label={label} />
        </>
      )}
    </Stack>
  )
}

function range(min: number, max: number): string {
  const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)
  return min === max ? times(max) : `between ${min} and ${max} times`
}

function Protection({
  competitionId,
  competition,
  label,
}: {
  competitionId: string
  competition: Schema<'Competition'>
  label: (id: string | undefined) => string
}) {
  const protecting = (competition.protectionGroups ?? []).length > 0
  const diagnostics = useDrawDiagnostics(competitionId, protecting)
  return (
    <Stack gap="xs">
      <Title order={3} size="h4">
        Kept apart
      </Title>
      {!protecting ? (
        <Text size="sm" c="dimmed">
          No protection groups are set up, so the draw had no one to keep apart.
        </Text>
      ) : diagnostics.isPending ? (
        <Loader size="xs" />
      ) : diagnostics.isError ? (
        <Text size="sm" c="red">
          {explainLoadFailure(diagnostics.error)}
        </Text>
      ) : diagnostics.data.violations.length === 0 ? (
        <Text size="sm">No protected pair shares a group.</Text>
      ) : (
        <Alert color="yellow" title="Protected pairs drawn together">
          <Stack gap={4}>
            {diagnostics.data.violations.map((v, index) => (
              <Text key={index} size="sm">
                Round {v.roundOrdinal}, group {v.groupOrdinal}: {label(v.competitorA.value)} and{' '}
                {label(v.competitorB.value)}
              </Text>
            ))}
          </Stack>
        </Alert>
      )}
    </Stack>
  )
}
