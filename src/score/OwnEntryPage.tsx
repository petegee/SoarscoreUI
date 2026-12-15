// The competitor's own-entry form (competitor-shell.md WI-7). The capture form
// and its reads are shared with the Score route (`EntryCapture.tsx`); this page
// differs in returning to the next entry after a save ("enter, next, enter,
// next") and in stepping between the pilot's own rounds in draw order
// (entry-round-nav.md). No reflights or rulings here: those stay on the score
// route.

import { Alert, Button, Group, Stack } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useState } from 'react'
import { useCompetitionRecord, useTaskRoundLabel } from '../common/queries'
import { nextOwnTaskRound, ordinal, prevOwnTaskRound, taskRoundLabelAt, type TaskRoundRef } from '../common/taskRounds'
import { usePerson } from '../session/person'
import { competitorEntry } from '../shell/access'
import { AnchorLink, ButtonLink } from '../shell/links'
import { NotFound } from '../shell/NotFound'
import { LoadFailed, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { EntryCaptureForm, EntryHeader } from './EntryCapture'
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
      {at === undefined ? (
        <NotFound what="task-round" />
      ) : (
        // Keyed by the task-round so stepping to another round (the round nav)
        // remounts the form and its saved state, rather than reusing the
        // previous entry's draft and alert.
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
  const [generation, setGeneration] = useState(0)

  if (reads.state === 'failed') return <LoadFailed error={reads.error} onRetry={reads.refetch} />
  if (reads.state === 'loading') return <PageLoader label="Loading your entry…" />
  if (reads.state === 'missing' || competitorId === undefined) return <NotFound what="entry" />
  const data = reads.data
  // The pilot's own rounds in draw order, so they can step through them
  // without going back to the entries list (entry-round-nav.md).
  const prev = competition ? prevOwnTaskRound(competition, at, competitorId) : undefined
  const next = competition ? nextOwnTaskRound(competition, at, competitorId) : undefined

  return (
    <Stack gap="md">
      <EntryHeader
        heading={competition ? (taskRoundLabelAt(competition, at) ?? '') : ''}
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

      {(prev || next) && <OwnRoundNav at={at} prev={prev} next={next} />}

      {saved && (
        <Alert color="green" role="status" title="Saved">
          SoarScore has it. Its result is below.
        </Alert>
      )}

      {data.entry.isError && <LoadFailed error={data.entry.error} onRetry={() => void data.entry.refetch()} />}

      {data.entryView.isError && (
        <LoadFailed error={data.entryView.error} onRetry={() => void data.entryView.refetch()} />
      )}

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

/**
 * The pilot's previous and next own task-rounds, in draw order
 * (entry-round-nav.md): the next or previous round they are drawn in, never a
 * guess at what is flying (law 6). A side with no neighbour is disabled.
 */
function OwnRoundNav({
  at,
  prev,
  next,
}: {
  at: TaskRoundRef
  prev: TaskRoundRef | undefined
  next: TaskRoundRef | undefined
}) {
  const params = (ref: TaskRoundRef) => ({
    competitionId: at.competitionId,
    phase: String(ref.phaseOrdinal),
    round: String(ref.roundOrdinal),
    taskRound: String(ref.taskRoundOrdinal),
  })
  return (
    <Group grow gap="xs" wrap="nowrap" component="nav" aria-label="Your rounds">
      {prev ? (
        <ButtonLink
          size="sm"
          px="xs"
          variant="light"
          to="/competitions/$competitionId/enter/$phase/$round/$taskRound"
          params={params(prev)}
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
          to="/competitions/$competitionId/enter/$phase/$round/$taskRound"
          params={params(next)}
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
