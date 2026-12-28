// Run the day (director-shell-run-the-day.md WI-6, WI-7): the master list of
// drawn task-rounds with how many pilots each still waits on and who
// (outstanding-by-name.md WI-1), polled, beside the selected task-round's
// detail. The selection is the URL
// (`organise/day/$phase/$round/$taskRound`), so a task-round is bookmarkable.
// On a phone the master is the page and the detail opens full screen; at `md`
// and up they sit side by side.
//
// Competition penalties stay on this page, not the detail: they are scoped to
// the competition, not one task-round.

import { Grid, Loader, Stack, Text } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { useParams } from '@tanstack/react-router'
import type { Schema } from '../api/client'
import { useCompetitionRecord, useRecordings, useRoster } from '../common/queries'
import { notRecordedCount } from '../common/recording'
import {
  drawAccepted,
  drawnTaskRounds,
  findTaskRound,
  ordinal,
  taskRoundLabel,
  type DrawnTaskRound,
  type TaskRoundRef,
} from '../common/taskRounds'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { AnchorLink, NavLinkLink } from '../shell/links'
import { LoadFailed, OrganisersOnly, PageLoader } from '../shell/notices'
import { NotFound } from '../shell/NotFound'
import { usePageTitle } from '../shell/pageTitle'
import { CompetitionPenalties } from './CompetitionPenalties'
import { outstanding } from './day'
import { TaskRoundDetail } from './TaskRoundDetail'
import { PageHeader } from '../shell/headings'
import { StatusBadge } from '../common/StatusBadge'

const POLL_MS = 30_000

/** How many pilots a task-round's row names before it counts the rest; the same at every width. */
const NAMED = 4

export function RunDayPage() {
  const params = useParams({ strict: false })
  const competitionId = params.competitionId ?? ''
  const person = usePerson()
  const record = useCompetitionRecord(competitionId)
  const roster = useRoster(competitionId)
  const competition = record.data?.competition
  const drawn = competition ? drawnTaskRounds(competition) : []
  const open = competition ? drawn.filter((d) => drawAccepted(competition, d.ref.phaseOrdinal)) : []
  const recordings = useRecordings(
    open.map((d) => d.ref),
    POLL_MS,
  )

  const wantsDetail = params.phase !== undefined
  const at = wantsDetail ? refFromParams(competitionId, params.phase, params.round, params.taskRound) : undefined
  const selected = at && competition ? findTaskRound(competition, at) : undefined
  const wide = useMediaQuery('(min-width: 48em)')

  usePageTitle(selected && competition ? taskRoundLabel(competition, selected) : 'Run the day')

  if (!isOrganiser(person)) return <OrganisersOnly />
  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (!competition || !roster.data) return <PageLoader label="Loading the day…" />

  // A detail route naming a task-round the draw doesn't have is not found.
  if (wantsDetail && (at === undefined || selected === undefined)) return <NotFound what="task-round" />

  const showMaster = !selected || wide

  return (
    <Stack gap="lg">
      <PageHeader title="Run the day">
        <Text size="sm" c="dimmed">
          Who each task-round is still waiting on, in any order. Open a task-round to record its results, complete it,
          or rule on an entry. Updates as scores come in.
        </Text>
      </PageHeader>

      <Grid gap="lg">
        {showMaster && (
          <Grid.Col span={{ base: 12, md: 4 }}>
            <TaskRoundList
              competitionId={competitionId}
              competition={competition}
              roster={roster.data}
              drawn={drawn}
              open={open}
              recordings={recordings}
              selected={selected}
            />
          </Grid.Col>
        )}
        {selected && (
          <Grid.Col span={{ base: 12, md: 8 }}>
            {!wide && (
              <AnchorLink to="/competitions/$competitionId/organise/day" params={{ competitionId }} size="sm">
                ← Run the day
              </AnchorLink>
            )}
            <TaskRoundDetail competition={competition} roster={roster.data} drawn={selected} />
          </Grid.Col>
        )}
      </Grid>

      <CompetitionPenalties competitionId={competitionId} competition={competition} roster={roster.data} />
    </Stack>
  )
}

/** The optional detail-route params as a task-round ref, or undefined when any ordinal isn't a whole number. */
function refFromParams(
  competitionId: string,
  phase: string | undefined,
  round: string | undefined,
  taskRound: string | undefined,
): TaskRoundRef | undefined {
  const phaseOrdinal = ordinal(phase ?? '', 0)
  const roundOrdinal = ordinal(round ?? '', 1)
  const taskRoundOrdinal = ordinal(taskRound ?? '', 1)
  if (phaseOrdinal === undefined || roundOrdinal === undefined || taskRoundOrdinal === undefined) return undefined
  return { competitionId, phaseOrdinal, roundOrdinal, taskRoundOrdinal }
}

/** The master list: every drawn task-round, its state, and how many it waits on and who. */
function TaskRoundList({
  competitionId,
  competition,
  roster,
  drawn,
  open,
  recordings,
  selected,
}: {
  competitionId: string
  competition: Schema<'Competition'>
  roster: Schema<'CompetitionRosterView'>
  drawn: DrawnTaskRound[]
  open: DrawnTaskRound[]
  recordings: ReturnType<typeof useRecordings>
  selected: DrawnTaskRound | undefined
}) {
  if (drawn.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        No draw yet. Task-rounds show here once the draw is made.
      </Text>
    )
  }
  const names = new Map(roster.entries.map((entry) => [entry.competitorRef.value, entry.name]))
  const same = (a: DrawnTaskRound, b: DrawnTaskRound) =>
    a.ref.phaseOrdinal === b.ref.phaseOrdinal &&
    a.ref.roundOrdinal === b.ref.roundOrdinal &&
    a.ref.taskRoundOrdinal === b.ref.taskRoundOrdinal
  return (
    <Stack gap={0} component="nav" aria-label="Task-rounds">
      {drawn.map((d) => {
        const accepted = drawAccepted(competition, d.ref.phaseOrdinal)
        const recording = accepted ? recordings[open.indexOf(d)] : undefined
        const data = recording?.data
        const counts = data ? notRecordedCount(data) : undefined
        return (
          <NavLinkLink
            key={`${d.ref.phaseOrdinal}.${d.ref.roundOrdinal}.${d.ref.taskRoundOrdinal}`}
            to="/competitions/$competitionId/organise/day/$phase/$round/$taskRound"
            params={{
              competitionId,
              phase: String(d.ref.phaseOrdinal),
              round: String(d.ref.roundOrdinal),
              taskRound: String(d.ref.taskRoundOrdinal),
            }}
            active={selected !== undefined && same(d, selected)}
            label={taskRoundLabel(competition, d)}
            description={
              !accepted ? (
                'Draw waiting to be accepted'
              ) : data && counts ? (
                counts.notRecorded === 0 ? (
                  `All ${counts.expected} recorded`
                ) : (
                  <>
                    {`${counts.notRecorded} of ${counts.expected} still to record`}
                    <Text component="span" inherit display="block">
                      {notRecordedNames(data, names)}
                    </Text>
                  </>
                )
              ) : recording?.isError ? (
                "Couldn't load what's recorded"
              ) : (
                <Loader size={12} />
              )
            }
            rightSection={<StatusBadge status={d.taskRound.state} />}
          />
        )
      })}
    </Stack>
  )
}

/** The pilots with no entry yet, in draw order, cut short with a count of the rest (outstanding-by-name.md WI-1). */
function notRecordedNames(recording: Schema<'TaskRoundRecordingView'>, names: Map<string | undefined, string>): string {
  const waiting = outstanding(recording).filter((pilot) => pilot.fact.kind === 'notRecorded')
  const named = waiting
    .slice(0, NAMED)
    .map((pilot) => names.get(pilot.competitorId) ?? 'Unknown competitor')
    .join(', ')
  return waiting.length > NAMED ? `${named} and ${waiting.length - NAMED} more` : named
}
