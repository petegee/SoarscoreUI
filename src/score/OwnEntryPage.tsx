// The competitor's own-entry form (competitor-shell.md WI-7). The capture form
// and its reads are shared with the Score route (`EntryCapture.tsx`); this page
// differs in returning to the next entry after a save ("enter, next, enter,
// next"). No reflights, rulings or own-nav here: those stay on the score route.

import { Alert, Group, Stack, Text } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useState } from 'react'
import { useCompetitionRecord, useRecordings, useTaskRoundLabel } from '../common/queries'
import { ordinal, type TaskRoundRef } from '../common/taskRounds'
import { usePerson } from '../session/person'
import { competitorEntry } from '../shell/access'
import { AnchorLink, ButtonLink } from '../shell/links'
import { NotFound } from '../shell/NotFound'
import { LoadFailed, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { EntryCaptureForm, EntryHeader } from './EntryCapture'
import { EntryOutcome } from './EntryOutcome'
import { useEntryReads } from './entryReads'
import { enterRows, nextPendingAfter, ownDrawnTaskRounds } from './enterRows'
import { EnterGate } from './EnterGate'

export function OwnEntryPage() {
  const params = useParams({ from: '/competitions/$competitionId/enter/$phase/$round/$taskRound' })
  const phaseOrdinal = ordinal(params.phase, 0)
  const roundOrdinal = ordinal(params.round, 1)
  const taskRoundOrdinal = ordinal(params.taskRound, 1)
  const at =
    phaseOrdinal === undefined || roundOrdinal === undefined || taskRoundOrdinal === undefined
      ? undefined
      : { competitionId: params.competitionId, phaseOrdinal, roundOrdinal, taskRoundOrdinal }
  usePageTitle(useTaskRoundLabel(params.competitionId, at), 'Your entries')
  return (
    <EnterGate competitionId={params.competitionId}>
      {at === undefined ? (
        <NotFound what="task-round" />
      ) : (
        // Keyed by the task-round so following "Next entry" remounts the form
        // and its saved/next state, rather than reusing the previous entry's
        // draft and alert (competitor-refinements.md WI-3).
        <OwnEntry key={`${at.phaseOrdinal}.${at.roundOrdinal}.${at.taskRoundOrdinal}`} at={at} />
      )}
    </EnterGate>
  )
}

function OwnEntry({ at }: { at: TaskRoundRef }) {
  const person = usePerson()
  const record = useCompetitionRecord(at.competitionId)
  const competition = record.data?.competition
  const competitorId = competition ? competitorEntry(person, competition)?.id.value : undefined
  const reads = useEntryReads(at, competitorId ?? '')
  const [saved, setSaved] = useState(false)
  const [nextAt, setNextAt] = useState<TaskRoundRef | undefined>(undefined)
  const [generation, setGeneration] = useState(0)

  // The next unrecorded task-round after this one, for the "Next entry" action
  // (competitor-refinements.md WI-3). The same reads the entries list makes, so
  // the query cache usually carries them; draw order, never "flying next"
  // (law 6).
  const drawnRefs =
    competition && competitorId ? ownDrawnTaskRounds(competition, competitorId).map((d) => d.drawn.ref) : []
  const recordings = useRecordings(drawnRefs)
  // A recording read still in flight, or failed, must not read as "not
  // recorded": it would aim "Next entry" at a task-round the engine already has
  // (R5). Offer it only once every read has settled cleanly.
  const recordingsSettled = recordings.every((r) => !r.isPending && !r.isError)

  if (reads.state === 'failed') return <LoadFailed error={reads.error} onRetry={reads.refetch} />
  if (reads.state === 'loading') return <PageLoader label="Loading your entry…" />
  if (reads.state === 'missing' || competitorId === undefined) return <NotFound what="entry" />
  const data = reads.data

  return (
    <Stack gap="md">
      <EntryHeader
        at={at}
        task={data.task}
        group={data.group}
        pilotName={data.pilot.name}
        spot={data.spot}
        status={data.status}
        back={
          <AnchorLink to="/competitions/$competitionId/enter" params={{ competitionId: at.competitionId }} size="sm">
            ← Your entries
          </AnchorLink>
        }
      />

      {saved && (
        <Alert color="green" role="status" title="Saved">
          <Stack gap="xs" align="flex-start">
            <Text size="sm">SoarScore has it. Its result is below.</Text>
            <Group gap="xs">
              {nextAt && (
                <ButtonLink
                  size="xs"
                  to="/competitions/$competitionId/enter/$phase/$round/$taskRound"
                  params={{
                    competitionId: at.competitionId,
                    phase: String(nextAt.phaseOrdinal),
                    round: String(nextAt.roundOrdinal),
                    taskRound: String(nextAt.taskRoundOrdinal),
                  }}
                >
                  Next entry
                </ButtonLink>
              )}
              <ButtonLink
                size="xs"
                variant="light"
                to="/competitions/$competitionId/enter"
                params={{ competitionId: at.competitionId }}
              >
                Back to your entries
              </ButtonLink>
            </Group>
          </Stack>
        </Alert>
      )}

      {data.entry.isError && <LoadFailed error={data.entry.error} onRetry={() => void data.entry.refetch()} />}

      {data.refusal ? (
        <>
          {data.entryView.data && (
            <EntryOutcome
              at={at}
              groupId={data.target.groupId}
              competitorId={competitorId}
              entryView={data.entryView.data}
              task={data.task}
              instruments={data.instruments}
            />
          )}
          <Alert color="gray" role="group" title="Scores can't be entered here">
            {data.refusal}
          </Alert>
        </>
      ) : (
        <EntryCaptureForm
          key={generation}
          target={data.target}
          task={data.task}
          instruments={data.instruments}
          entered={data.mayHaveEntry}
          gaps={data.gaps}
          knownSequences={data.knownSequences}
          entryView={data.entryView.data}
          onSaved={() => {
            const pending =
              recordingsSettled && competition && competitorId
                ? enterRows(
                    competition,
                    competitorId,
                    recordings.map((r) => r.data),
                  ).pending
                : []
            setNextAt(nextPendingAfter(pending, at))
            setSaved(true)
            setGeneration((g) => g + 1)
          }}
        />
      )}
    </Stack>
  )
}
