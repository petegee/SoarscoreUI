// The competitor's own-entry form (competitor-shell.md WI-7). The capture form
// and its reads are shared with the Score route (`EntryCapture.tsx`); this page
// differs in its header — round, task, group, spot and the one-line task
// summary — and in returning to the entries list after a save
// ("enter, next, enter, next"). No reflights, rulings or own-nav here: those
// stay on the score route.

import { Alert, Stack, Text } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useState } from 'react'
import { useCompetitionRecord, useTaskRoundLabel } from '../common/queries'
import { taskSummary } from '../common/taskSummary'
import { ordinal, type TaskRoundRef } from '../common/taskRounds'
import { usePerson } from '../session/person'
import { competitorEntry } from '../shell/access'
import { AnchorLink, ButtonLink } from '../shell/links'
import { NotFound } from '../shell/NotFound'
import { LoadFailed, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { EntryCaptureForm, EntryHeader } from './EntryCapture'
import { EntryResult } from './EntryResult'
import { useEntryReads } from './entryReads'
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
      {at === undefined ? <NotFound what="task-round" /> : <OwnEntry at={at} />}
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
  const [generation, setGeneration] = useState(0)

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
        summary={taskSummary(data.task, data.competition, at)}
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
            <ButtonLink
              size="xs"
              variant="light"
              to="/competitions/$competitionId/enter"
              params={{ competitionId: at.competitionId }}
            >
              Back to your entries
            </ButtonLink>
          </Stack>
        </Alert>
      )}

      {data.entry.isError && <LoadFailed error={data.entry.error} onRetry={() => void data.entry.refetch()} />}
      {data.entryId && <EntryResult at={at} groupId={data.target.groupId} competitorId={competitorId} />}

      {data.refusal ? (
        <Alert color="gray" role="group" title="Scores can't be entered here">
          {data.refusal}
        </Alert>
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
            setSaved(true)
            setGeneration((g) => g + 1)
          }}
        />
      )}
    </Stack>
  )
}
