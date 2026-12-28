// The capture form and header for one pilot's entry in one task-round, shared
// by the Score route (`PilotPage`, score-capture.md) and the competitor's
// own-entry route (`OwnEntryPage`, competitor-shell.md WI-7). The reads live in
// `entryReads.ts`; this file exports components only (React Fast Refresh), so
// it is `EntryHeader` and `EntryCaptureForm` (the former `PilotWork`), with
// `initialRows`.
//
// The two routes differ only in what they do after a save; `PilotPage` keeps
// the score-route extras (own-nav, reflights, rulings) around it.

import { Badge, Divider, Group, Stack, Text, Title } from '@mantine/core'
import { useCallback, type ReactNode } from 'react'
import type { Schema } from '../api/client'
import { draftOwner } from '../drafts/store'
import { usePerson } from '../session/person'
import type { TaskDefinition } from '../common/taskRounds'
import { AmendForm } from './AmendForm'
import { CaptureForm } from './CaptureForm'
import { emptyJournal, type SaveTarget } from './capture'
import { clearDraft, draftKey, type Draft } from './draft'
import { EntryOutcome } from './EntryOutcome'
import { statusLabel, type PilotStatus } from './status'
import { initialFlightCount, rowKey, type FlightRow } from './typed'
import { useDraft } from './useDraft'

/** The header above the form: round, task, group, spot, and the status. */
export function EntryHeader({
  heading,
  group,
  pilotName,
  spot,
  status,
  back,
}: {
  /** The task-round's label, "Round 1 - Duration" (taskRoundLabelAt). */
  heading: string
  group: Schema<'Group'>
  pilotName?: string
  spot: number | undefined
  status: PilotStatus
  /** The `←` back link, which differs by route. */
  back: ReactNode
}) {
  const { text, color } = statusLabel(status)
  return (
    <Stack gap={4}>
      {back}
      {pilotName !== undefined && (
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Title order={2} size="h3">
            {pilotName}
          </Title>
          <Badge color={color} variant="light" style={{ flexShrink: 0 }}>
            {text}
          </Badge>
        </Group>
      )}
      {/* One line where it fits, so the form starts higher (score-form-save-reach.md WI-2). */}
      <Group gap={6}>
        <Text size="sm" c="dimmed">
          {heading}
        </Text>
        <Text size="sm" c="dimmed">
          {/* The dot stays with the group when the line wraps. */}
          <span aria-hidden>· </span>
          Group {group.ordinal}
          {spot !== undefined && ` · Spot ${spot}`}
        </Text>
      </Group>
      {pilotName === undefined && (
        <Badge color={color} variant="light" w="fit-content">
          {text}
        </Badge>
      )}
    </Stack>
  )
}

/** The form and corrections, sharing one draft. Remounted after each save, from fresh reads. */
export function EntryCaptureForm({
  target,
  task,
  instruments,
  entered,
  fresh = false,
  draftEntryId,
  gaps,
  knownSequences,
  entryView,
  onSaved,
}: {
  target: SaveTarget
  task: TaskDefinition
  instruments: Schema<'DeclaredInstrument'>[]
  /** Whether the engine already holds an entry for the pilot. */
  entered: boolean
  /**
   * The entry exists but holds no flights yet (a reflight the organiser
   * granted): the form is the job itself, as for a first entry
   * (reflight-entry-capture.md WI-2).
   */
  fresh?: boolean
  /** The entry this form is for, when it isn't the pilot's Original (its draft is its own). */
  draftEntryId?: string
  gaps: Schema<'EntryGapsView'>[]
  knownSequences: number[]
  entryView: Schema<'EntryView'> | undefined
  onSaved: () => void
}) {
  const person = usePerson()
  // Read once, when the draft is made: the form is remounted after each save.
  const initial = useCallback(
    (): Draft => ({ rows: initialRows(task, entered && !fresh, gaps), journal: emptyJournal() }),
    [task, entered, fresh, gaps],
  )
  const key = draftKey(target, target.competitorId, draftEntryId, target.dummyLabel)
  const { draft, restored, update, discard } = useDraft(key, draftOwner(person), initial)

  return (
    <Stack gap="lg">
      <EntryOutcome
        at={target}
        groupId={target.groupId}
        competitorId={target.competitorId}
        entryView={entryView}
        task={task}
        instruments={instruments}
      />
      {target.entryId && !fresh && (
        <>
          {/* Directly below the recorded values card and above the Add missing
              values box (entry-correction-placement.md WI-1); its own button
              opens the correction (entry-card-results-table.md). */}
          <AmendForm
            task={task}
            target={target}
            entryId={target.entryId}
            draft={draft}
            update={update}
            personName={person.name}
            instruments={instruments}
          />
          <Divider />
        </>
      )}
      <CaptureForm
        task={task}
        target={target}
        draft={draft}
        fresh={fresh}
        restored={restored}
        update={update}
        discard={discard}
        knownSequences={knownSequences}
        instruments={instruments}
        onSaved={() => {
          clearDraft(key)
          onSaved()
        }}
        onCorrect={(already, typed) =>
          update((d) => ({
            ...d,
            amend: { sequence: String(already.sequence), metric: already.metric, value: typed, reason: '', by: '' },
          }))
        }
      />
    </Stack>
  )
}

/**
 * The rows a form starts with. A new entry gets the task's usual number of
 * flights, numbered from 1 and editable. An entry already open gets its
 * flights that miss a value, showing only what is missing.
 */
function initialRows(task: TaskDefinition, entered: boolean, gaps: Schema<'EntryGapsView'>[]): FlightRow[] {
  const all = task.metrics.map((m) => m.name)
  if (entered) {
    return gaps
      .flatMap((g) => g.flights)
      .map((flight) => ({
        key: rowKey(),
        sequence: String(flight.sequence),
        existing: true,
        metrics: all.filter((name) => flight.missingMetrics.includes(name)),
        values: {},
      }))
  }
  return Array.from({ length: initialFlightCount(task) }, (_, i) => ({
    key: rowKey(),
    sequence: String(i + 1),
    existing: false,
    metrics: all,
    values: {},
  }))
}
