// Reviewing the live draw (draw-review.md WI-4): its groups,
// how evenly pairs meet, and any protected pairs put together. Aggregate
// figures are the engine's; per-task matrices partition the engine's
// per-task-round groups, so they sum back to the aggregate.

import { Accordion, Alert, Loader, SimpleGrid, Stack, Text, Title } from '@mantine/core'
import type { Schema } from '../api/client'
import { explainLoadFailure } from '../shell/explainLoad'
import { matrixForTaskRound, matrixTaskRounds, taskName } from './draw'
import { roundLabel } from '../common/taskRounds'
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
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xl">
        <Fairness competitionId={competitionId} competition={competition} phase={phase} label={nameLabel} />
        <Protection competitionId={competitionId} competition={competition} phase={phase} label={label} />
      </SimpleGrid>
      <Groups competition={competition} phase={phase} label={label} />
    </Stack>
  )
}

/** "Tama", from the roster, by competitor id. */
function competitorLabel(roster: Roster): (id: string | undefined) => string {
  const byId = new Map(roster.entries.map((entry) => [entry.competitorRef.value, entry]))
  return (id) => {
    const entry = byId.get(id)
    return entry ? entry.name : 'Unknown competitor'
  }
}

/** "Tama", from the roster, by competitor id: the number-free name for the fairness grid. */
function competitorName(roster: Roster): (id: string | undefined) => string {
  const byId = new Map(roster.entries.map((entry) => [entry.competitorRef.value, entry]))
  return (id) => byId.get(id)?.name ?? 'Unknown competitor'
}

/** "Round 1 - Duration". */
function taskRoundHeading(
  competition: Schema<'Competition'>,
  round: number,
  taskRound: Schema<'TaskRound'>,
  siblings: Schema<'TaskRound'>[],
): string {
  return roundLabel(competition, round, taskRound, siblings)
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
    round.taskRounds.map((taskRound) => ({
      round: round.ordinal,
      taskRound,
      siblings: round.taskRounds,
    })),
  )
  return (
    <Stack gap="sm">
      <Title order={2} size="h3">
        Groups
      </Title>
      <Accordion
        multiple
        defaultValue={taskRounds.slice(0, 1).map(({ round, taskRound }) => `${round}-${taskRound.ordinal}`)}
      >
        {taskRounds.map(({ round, taskRound, siblings }) => {
          return (
            <Accordion.Item key={`${round}-${taskRound.ordinal}`} value={`${round}-${taskRound.ordinal}`}>
              <Accordion.Control>{taskRoundHeading(competition, round, taskRound, siblings)}</Accordion.Control>
              <Accordion.Panel>
                <Stack gap="sm">
                  {taskRound.groups.map((group) => (
                    <Stack
                      key={group.id.value}
                      gap={2}
                      role="list"
                      aria-label={`Round ${round}, group ${group.ordinal}`}
                    >
                      <Text size="sm" fw={500}>
                        Group{' '}
                        <Text component="span" inherit fw={700}>
                          {group.ordinal}
                        </Text>
                      </Text>
                      {group.competitorRefs.map((ref) => (
                        <Text key={ref.value} size="sm" role="listitem">
                          {label(ref.value)}
                        </Text>
                      ))}
                      {(group.dummies ?? []).map((dummy) => (
                        <Text key={dummy.label} size="sm" c="dimmed" role="listitem">
                          {dummy.label}
                          {dummy.flyer?.value
                            ? `, flown by ${label(dummy.flyer.value)}`
                            : ', to be filled by the Contest Director on the day'}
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

function Fairness({
  competitionId,
  competition,
  phase,
  label,
}: {
  competitionId: string
  competition: Schema<'Competition'>
  phase: Schema<'Phase'>
  label: (id: string | undefined) => string
}) {
  const matrix = useDrawMatrix(competitionId)
  return (
    <Stack gap="xs">
      <Title order={2} size="h3">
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
          <TaskFairnessAggregate matrix={matrix.data} label={label} />
          <TaskFairness competition={competition} phase={phase} matrix={matrix.data} label={label} />
        </>
      )}
    </Stack>
  )
}

/**
 * The aggregate matrix plus, on multi-task phases, one matrix per task. Every
 * grid is labelled with what it covers: the aggregate combines all tasks,
 * and each task grid counts only that task's task-rounds.
 */
function TaskFairnessAggregate({
  matrix,
  label,
}: {
  matrix: Schema<'DrawMatrixView'>
  label: (id: string | undefined) => string
}) {
  const ordinals = matrixTaskRounds(matrix)
  if (ordinals.length <= 1) {
    return (
      <>
        <Text size="sm">
          Each pair of competitors meets {range(matrix.minMeetings, matrix.maxMeetings)} in the same group,{' '}
          {matrix.meanMeetings.toFixed(1)} on average.
        </Text>
        <MeetingMatrix matrix={matrix} label={label} />
      </>
    )
  }
  return (
    <>
      <Title order={3} size="h4">
        All tasks combined
      </Title>
      <Text size="sm">
        Across every task, each pair of competitors meets {range(matrix.minMeetings, matrix.maxMeetings)} in the same
        group, {matrix.meanMeetings.toFixed(1)} on average.
      </Text>
      <MeetingMatrix matrix={matrix} label={label} tableLabel="All tasks meetings per pair" />
    </>
  )
}

/**
 * One fairness matrix per task-round, for phases whose rounds fly several
 * tasks. Each task-round has its own grouping, so the aggregate above mixes
 * one draw per task; these show each task's draw on its own. The counts come
 * from the engine's per-task-round groups and sum back to the aggregate.
 * Single-task phases (one task-round) render nothing extra.
 */
function TaskFairness({
  competition,
  phase,
  matrix,
  label,
}: {
  competition: Schema<'Competition'>
  phase: Schema<'Phase'>
  matrix: Schema<'DrawMatrixView'>
  label: (id: string | undefined) => string
}) {
  const ordinals = matrixTaskRounds(matrix)
  if (ordinals.length <= 1) return null
  return (
    <>
      {ordinals.map((ordinal) => {
        const taskRef = phase.rounds
          .flatMap((round) => round.taskRounds)
          .find((taskRound) => taskRound.ordinal === ordinal)?.taskRef
        const task = taskRef ? taskName(competition, taskRef) : `Task ${ordinal}`
        const perTask = matrixForTaskRound(matrix, ordinal)
        return (
          <Stack gap="xs" mt="md" key={ordinal}>
            <Title order={3} size="h4">
              {task} only
            </Title>
            <Text size="sm" c="dimmed">
              In {task}, each pair meets {range(perTask.minMeetings, perTask.maxMeetings)} in the same group,{' '}
              {perTask.meanMeetings.toFixed(1)} on average.
            </Text>
            <MeetingMatrix matrix={perTask} label={label} tableLabel={`${task} meetings per pair`} />
          </Stack>
        )
      })}
    </>
  )
}

function range(min: number, max: number): string {
  const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)
  return min === max ? times(max) : `between ${min} and ${max} times`
}

/**
 * Where a violation sits: "Round 1", or on a round of this phase that flies several
 * task-rounds, its task-round in the Groups heading's words
 * (draw-diagnostics-task-round.md WI-1).
 */
function violationPlace(
  competition: Schema<'Competition'>,
  phase: Schema<'Phase'>,
  v: Schema<'DrawProtectionViolationView'>,
): string {
  // The engine reports every phase's violations; only the reviewed phase's rounds can name a task.
  if (v.phaseOrdinal !== phase.ordinal) return `Round ${v.roundOrdinal}`
  const round = phase.rounds.find((r) => r.ordinal === v.roundOrdinal)
  const taskRound = round?.taskRounds.find((t) => t.ordinal === v.taskRoundOrdinal)
  if (!round || !taskRound || round.taskRounds.length <= 1) return `Round ${v.roundOrdinal}`
  return taskRoundHeading(competition, round.ordinal, taskRound, round.taskRounds)
}

function Protection({
  competitionId,
  competition,
  phase,
  label,
}: {
  competitionId: string
  competition: Schema<'Competition'>
  phase: Schema<'Phase'>
  label: (id: string | undefined) => string
}) {
  const protecting = (competition.protectionGroups ?? []).length > 0
  const diagnostics = useDrawDiagnostics(competitionId, protecting)
  return (
    <Stack gap="xs">
      <Title order={2} size="h3">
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
            {diagnostics.data.violations.map((v) => (
              <Text
                key={`${v.phaseOrdinal}-${v.roundOrdinal}-${v.taskRoundOrdinal}-${v.groupOrdinal}-${v.competitorA.value}-${v.competitorB.value}`}
                size="sm"
              >
                {violationPlace(competition, phase, v)}, group {v.groupOrdinal}: {label(v.competitorA.value)} and{' '}
                {label(v.competitorB.value)}
              </Text>
            ))}
          </Stack>
        </Alert>
      )}
    </Stack>
  )
}
