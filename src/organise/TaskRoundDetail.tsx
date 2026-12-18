// The selected task-round's detail on Run the day
// (director-shell-run-the-day.md WI-7, WI-8): what it is still waiting on,
// its results, the lifecycle (complete / reopen / annul), the reflights and
// the entry rulings. The recording and result reads poll at 30 s, like the
// master list, so a D1 view rendered alone on a phone stays live.

import { Badge, Group, Loader, Stack, Text, Title } from '@mantine/core'
import type { Schema } from '../api/client'
import { metricLabel, metricName } from '../common/metricDisplay'
import { useRecording } from '../common/queries'
import { notRecordedCount } from '../common/recording'
import {
  drawAccepted,
  taskDefinition,
  taskRoundLabel,
  type DrawnTaskRound,
  type TaskRoundRef,
} from '../common/taskRounds'
import { orderedMetricRefs } from '../common/resultMetrics'
import { AnchorLink } from '../shell/links'
import { GroupResults } from '../common/GroupResults'
import { groupsInDrawOrder } from '../common/groupResults'
import { dummiesToFly, type DummyToFly } from '../common/dummies'
import { useTaskRoundResult } from '../common/queries'
import { CompleteTaskRound } from './CompleteTaskRound'
import { outstanding, stateText, type Outstanding } from './day'
import { EntryRulings } from './EntryRulings'
import { ReflightSection } from './ReflightsPanel'
import { TaskRoundRulings } from './TaskRoundRulings'

type Competition = Schema<'Competition'>
type Roster = Schema<'CompetitionRosterView'>
type Recording = Schema<'TaskRoundRecordingView'>

/** The detail's live reads poll like the master list; the detail is often alone on a phone (D1). */
const POLL_MS = 30_000

export function TaskRoundDetail({
  competition,
  roster,
  drawn,
}: {
  competition: Competition
  roster: Roster
  drawn: DrawnTaskRound
}) {
  const at = drawn.ref
  const label = taskRoundLabel(competition, drawn)
  const state = drawn.taskRound.state
  const accepted = drawAccepted(competition, at.phaseOrdinal)
  const recording = useRecording(at, POLL_MS, accepted)
  const result = useTaskRoundResult(at, POLL_MS, accepted)

  const task = taskDefinition(competition, drawn.taskRound.taskRef)
  const metrics = task?.metrics ?? []
  const byId = new Map(roster.entries.map((entry) => [entry.competitorRef.value ?? '', entry]))

  return (
    <Stack gap="lg">
      <Stack gap={4}>
        <Group justify="space-between" align="flex-start" wrap="nowrap">
          <Title order={2} size="h3">
            {label}
          </Title>
          <Badge
            color={state === 'Annulled' ? 'red' : state === 'Complete' ? 'gray' : 'blue'}
            variant="light"
            style={{ flexShrink: 0 }}
          >
            {stateText(state)}
          </Badge>
        </Group>
        <AnchorLink
          to="/competitions/$competitionId/organise/history"
          params={{ competitionId: at.competitionId }}
          size="sm"
        >
          History
        </AnchorLink>
      </Stack>

      {!accepted ? (
        <Text size="sm" c="dimmed">
          Draw waiting to be accepted, so nothing can be entered or scored yet.
        </Text>
      ) : (
        <>
          <Stack gap="sm" component="section" aria-labelledby="still-to-record">
            <Title order={3} size="h4" id="still-to-record">
              Still to record
            </Title>
            {recording.isError ? (
              <Text size="sm" c="dimmed">
                Couldn&apos;t load who&apos;s recorded. It tries again shortly.
              </Text>
            ) : !recording.data ? (
              <Loader size={16} aria-label="Loading who's recorded" />
            ) : (
              <OutstandingList competition={competition} roster={roster} drawn={drawn} recording={recording.data} />
            )}
          </Stack>

          {result.data && (
            <DummiesToFly at={at} roster={roster} dummies={dummiesToFly(drawn.taskRound.groups, result.data)} />
          )}

          <Stack gap="sm" component="section" aria-labelledby="task-round-results">
            <Title order={3} size="h4" id="task-round-results">
              Results
            </Title>
            {result.isError ? (
              <Text size="sm" c="dimmed">
                Couldn&apos;t load the results. It tries again shortly.
              </Text>
            ) : !result.data ? (
              <Loader size={16} aria-label="Loading the results" />
            ) : (
              (() => {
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
              })()
            )}
          </Stack>

          <Stack gap="sm" component="section" aria-label="Task-round actions">
            {state !== 'Complete' && state !== 'Annulled' && <CompleteTaskRound target={at} label={label} />}
            <TaskRoundRulings drawn={drawn} label={label} />
            <ReflightSection competition={competition} roster={roster} drawn={drawn} label={label} />
          </Stack>

          <EntryRulings at={at} roster={roster} penalties={competition.adoptedRules.definition.penalties ?? []} />
        </>
      )}
    </Stack>
  )
}

/** The groups' dummy slots nobody has flown yet; a Drawn dummy names its flyer, an Open one waits for the Contest Director to choose (fill-open-dummy.md WI-3). */
function DummiesToFly({ at, roster, dummies }: { at: TaskRoundRef; roster: Roster; dummies: DummyToFly[] }) {
  if (dummies.length === 0) return null
  const names = new Map(roster.entries.map((entry) => [entry.competitorRef.value, entry.name]))
  return (
    <Stack gap="sm" component="section" aria-labelledby="dummies-to-fly">
      <Title order={3} size="h4" id="dummies-to-fly">
        Dummies to fly
      </Title>
      <Stack gap={4} component="ul" aria-label="Dummies to fly" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {dummies.map((dummy) => (
          <li key={`${dummy.groupKey}/${dummy.label}`}>
            <Group gap={6} wrap="wrap">
              <AnchorLink
                to="/competitions/$competitionId/score/$phase/$round/$taskRound/dummy/$groupId/$label"
                params={{
                  competitionId: at.competitionId,
                  phase: String(at.phaseOrdinal),
                  round: String(at.roundOrdinal),
                  taskRound: String(at.taskRoundOrdinal),
                  groupId: dummy.groupKey,
                  label: dummy.label,
                }}
                size="sm"
              >
                {`Group ${dummy.groupOrdinal} · ${dummy.label}`}
              </AnchorLink>
              <Text size="sm" c="dimmed">
                {dummy.flyer === undefined
                  ? 'Open: anyone free can fly it'
                  : `${names.get(dummy.flyer) ?? 'Unknown competitor'} to fly`}
              </Text>
            </Group>
          </li>
        ))}
      </Stack>
    </Stack>
  )
}

/** Who the task-round is still waiting on, each pilot a link to enter or correct their score. */
function OutstandingList({
  competition,
  roster,
  drawn,
  recording,
}: {
  competition: Competition
  roster: Roster
  drawn: DrawnTaskRound
  recording: Recording
}) {
  const waiting = outstanding(recording)
  if (waiting.length === 0) {
    return <Text size="sm">Every pilot drawn here has an entry, and no flight is waiting for a value.</Text>
  }
  const task = taskDefinition(competition, drawn.taskRound.taskRef)
  const label = (name: string) => {
    const metric = task?.metrics.find((m) => m.name === name)
    return metric ? metricLabel(metric) : metricName(name)
  }
  const names = new Map(roster.entries.map((entry) => [entry.competitorRef.value, entry.name]))
  const { notRecorded, expected } = notRecordedCount(recording)
  return (
    <Stack gap={4}>
      <Text size="sm">
        {notRecorded === 0 ? `All ${expected} have an entry.` : `${notRecorded} of ${expected} not recorded.`}
      </Text>
      <Stack gap={4} component="ul" aria-label="Waiting on" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {waiting.map((pilot) => (
          <li key={pilot.competitorId}>
            <Group gap={6} wrap="wrap">
              <AnchorLink
                to="/competitions/$competitionId/score/$phase/$round/$taskRound/$competitorId"
                params={{
                  competitionId: drawn.ref.competitionId,
                  phase: String(drawn.ref.phaseOrdinal),
                  round: String(drawn.ref.roundOrdinal),
                  taskRound: String(drawn.ref.taskRoundOrdinal),
                  competitorId: pilot.competitorId,
                }}
                size="sm"
              >
                {names.get(pilot.competitorId) ?? 'Unknown competitor'}
              </AnchorLink>
              <Text size="sm" c="dimmed">
                {`Group ${pilot.groupOrdinal} · ${factText(pilot.fact, label)}`}
              </Text>
            </Group>
          </li>
        ))}
      </Stack>
    </Stack>
  )
}

function factText(fact: Outstanding['fact'], label: (metric: string) => string): string {
  switch (fact.kind) {
    case 'notRecorded':
      return 'Not recorded'
    case 'noFlights':
      return 'No flights'
    case 'awaiting':
      return fact.flights
        .map((flight) => `Flight ${flight.sequence} awaits ${flight.metrics.map(label).join(', ')}`)
        .join('; ')
  }
}
