// The organiser's rulings on the entries of one task-round
// (organiser-day-board.md WI-3; moved to the task-round detail by
// director-shell-run-the-day.md WI-8): annul an entry, or record a penalty
// against it from the class's penalties. Each is one command with its own
// button (law 5). An annulled entry shows as annulled, with its reason, and
// takes no further ruling here.
//
// Task-round mode: it reads `/task-round-entries`, groups by competitor (names
// from the roster), and each entry's `groupId` comes from its own `groupRef`,
// never the page's group. Organisers only: the engine refuses both to anyone
// else. The mutations live in `src/organise/queries.ts`, matching the
// component's new home.

import { Alert, Button, Divider, Group, NativeSelect, Stack, Text, Textarea } from '@mantine/core'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { explainCommandFailure } from '../common/explainCommand'
import type { TaskRoundRef } from '../common/taskRounds'
import { penaltyChoices, penaltyName, scopeText, type PenaltyChoice } from '../common/penalties'
import { useAnnulEntry, useRecordEntryPenalty } from './queries'
import { useTaskRoundEntries } from '../common/queries'
import { usePerson } from '../session/person'
import { InlineConfirm } from '../shell/InlineConfirm'
import { LoadFailed } from '../shell/notices'
import { useRecordedBy } from '../shell/RecordedBy'
import { SectionTitle } from '../shell/headings'

type EntryView = Schema<'EntryView'>
type Roster = Schema<'CompetitionRosterView'>

const ENTRY_SCOPES = ['Flight', 'Entry'] as const

export function EntryRulings({
  at,
  roster,
  penalties,
}: {
  at: TaskRoundRef
  roster: Roster
  /** The adopted class definition's penalties (law 4). */
  penalties: readonly Schema<'PenaltyDefinition'>[]
}) {
  const entries = useTaskRoundEntries(at)
  if (entries.isError) return <LoadFailed error={entries.error} onRetry={() => void entries.refetch()} />
  const all = entries.data ?? []
  if (all.length === 0) return null

  const choices = penaltyChoices(penalties, ENTRY_SCOPES)
  const names = new Map(roster.entries.map((entry) => [entry.competitorRef.value ?? '', entry.name]))
  const order = roster.entries.map((entry) => entry.competitorRef.value ?? '')
  const byCompetitor = new Map<string, EntryView[]>()
  for (const entry of all) {
    const id = entry.competitorRef.value ?? ''
    byCompetitor.set(id, [...(byCompetitor.get(id) ?? []), entry])
  }
  const ids = [...byCompetitor.keys()].sort((a, b) => order.indexOf(a) - order.indexOf(b))

  return (
    <Stack gap="sm" component="section" aria-labelledby="entry-rulings">
      <Divider />
      <SectionTitle order={4} sub id="entry-rulings">
        Entry rulings
      </SectionTitle>
      {ids.map((competitorId) => {
        const mine = byCompetitor.get(competitorId) ?? []
        const several = mine.length > 1
        const name = names.get(competitorId) ?? 'Unknown competitor'
        return (
          <Stack key={competitorId} gap="xs" component="div" role="group" aria-label={name}>
            <Text size="sm" fw={600}>
              {name}
            </Text>
            {mine.map((entry) => (
              <Stack key={entry.id.value} gap="xs">
                {several && <Text size="xs">{`${roleWords(entry.role)} entry`}</Text>}
                {entry.annulment ? (
                  <Alert color="gray" title="Entry annulled" role="group">
                    <Text size="sm">{entry.annulment.reason}</Text>
                    <Text size="xs" c="dimmed">
                      {`By ${entry.annulment.by}, ${new Date(entry.annulment.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`}
                    </Text>
                  </Alert>
                ) : (
                  <LiveEntryRulings
                    target={{
                      ...at,
                      groupId: entry.groupRef.value ?? '',
                      competitorId,
                      entryId: entry.id.value ?? '',
                    }}
                    entry={entry}
                    choices={choices}
                  />
                )}
              </Stack>
            ))}
          </Stack>
        )
      })}
    </Stack>
  )
}

function LiveEntryRulings({
  target,
  entry,
  choices,
}: {
  target: TaskRoundRef & { groupId: string; competitorId: string; entryId: string }
  entry: EntryView
  choices: PenaltyChoice[]
}) {
  const [asking, setAsking] = useState<'annul' | 'penalty' | null>(null)
  // What the last penalty recorded, said back: the entry views carry no
  // penalties, so nothing else on the page changes (kanban/tech-debt.md).
  const [recorded, setRecorded] = useState<string | null>(null)
  if (asking === 'annul') return <AnnulEntry target={target} onDone={() => setAsking(null)} />
  if (asking === 'penalty') {
    return (
      <EntryPenalty
        target={target}
        choices={choices}
        onDone={(said) => {
          setRecorded(said ?? null)
          setAsking(null)
        }}
      />
    )
  }
  const label = entry.role === 'Original' ? 'this entry' : `this ${roleWords(entry.role).toLowerCase()} entry`
  return (
    <Stack gap="2xs">
      <Text size="sm" role="status">
        {recorded ?? ''}
      </Text>
      <Group gap="xs">
        {choices.length > 0 && (
          <Button
            size="xs"
            variant="light"
            onClick={() => setAsking('penalty')}
            aria-label={`Record a penalty on ${label}`}
          >
            Record a penalty…
          </Button>
        )}
        <Button size="xs" variant="light" color="red" onClick={() => setAsking('annul')} aria-label={`Annul ${label}`}>
          Annul entry…
        </Button>
      </Group>
    </Stack>
  )
}

/** An entry's reflight role in words. */
function roleWords(role: EntryView['role']): string {
  switch (role) {
    case 'Original':
      return 'Original'
    case 'Entitled':
      return 'Reflight'
    case 'Filler':
      return 'Filler'
  }
}

function AnnulEntry({
  target,
  onDone,
}: {
  target: TaskRoundRef & { groupId: string; competitorId: string; entryId: string }
  onDone: () => void
}) {
  const person = usePerson()
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState<string | null>(null)
  const recordedBy = useRecordedBy(person.name)
  const annul = useAnnulEntry()

  const confirm = () => {
    if (!reason.trim()) return setMissing('Say why. The reason is kept as the ruling.')
    if (!recordedBy.by) return setMissing('Give your name so the record shows who did this.')
    setMissing(null)
    annul.mutate(
      { target, body: { entryRef: { value: target.entryId }, reason: reason.trim(), by: recordedBy.by } },
      { onSuccess: onDone },
    )
  }

  return (
    <InlineConfirm
      title="Annul this entry?"
      color="red"
      errors={[missing, annul.isError && explainCommandFailure(annul.error)]}
      confirm={{ label: 'Yes, annul', color: 'red' }}
      pending={annul.isPending}
      onConfirm={confirm}
      onCancel={onDone}
    >
      <Text size="sm">
        It then counts for nothing, and the pilot shows as not recorded here. What was entered stays on the record.
      </Text>
      <Textarea
        label="Reason"
        description="Kept with the ruling"
        value={reason}
        onChange={(event) => setReason(event.currentTarget.value)}
        autosize
        minRows={2}
      />
      {recordedBy.field}
    </InlineConfirm>
  )
}

function EntryPenalty({
  target,
  choices,
  onDone,
}: {
  target: TaskRoundRef & { entryId: string }
  choices: PenaltyChoice[]
  /** Called with what was recorded, in words, or with nothing on cancel. */
  onDone: (recorded?: string) => void
}) {
  const person = usePerson()
  const [infractionType, setInfractionType] = useState(choices[0]?.infractionType ?? '')
  const [scope, setScope] = useState('')
  const [missing, setMissing] = useState<string | null>(null)
  const recordedBy = useRecordedBy(person.name)
  const record = useRecordEntryPenalty()
  const choice = choices.find((c) => c.infractionType === infractionType) ?? choices[0]
  const scopes = choice?.scopes ?? []
  const chosenScope = scopes.find((s) => s === scope) ?? scopes[0]

  const confirm = () => {
    if (!recordedBy.by) return setMissing('Give your name so the record shows who did this.')
    if (!choice || !chosenScope) return
    setMissing(null)
    record.mutate(
      {
        competitionId: target.competitionId,
        body: {
          entryRef: { value: target.entryId },
          infractionType: choice.infractionType,
          scope: chosenScope,
          flightSequence: null,
          by: recordedBy.by,
        },
      },
      {
        onSuccess: () =>
          onDone(`Recorded: ${penaltyName(choice.infractionType)}, ${scopeText(chosenScope)}, as ${recordedBy.by}.`),
      },
    )
  }

  return (
    <InlineConfirm
      title="Record a penalty"
      errors={[missing, record.isError && explainCommandFailure(record.error)]}
      confirm={{ label: 'Record penalty' }}
      pending={record.isPending}
      onConfirm={confirm}
      onCancel={() => onDone()}
    >
      <NativeSelect
        label="Penalty"
        value={choice?.infractionType ?? ''}
        onChange={(event) => setInfractionType(event.currentTarget.value)}
        data={choices.map((c) => ({ value: c.infractionType, label: penaltyName(c.infractionType) }))}
        maw={320}
      />
      {scopes.length === 1 && chosenScope && <Text size="sm">{`Applies to: ${scopeText(chosenScope)}`}</Text>}
      {scopes.length > 1 && (
        <NativeSelect
          label="Applies to"
          value={chosenScope ?? ''}
          onChange={(event) => setScope(event.currentTarget.value)}
          data={scopes.map((s) => ({ value: s, label: scopeText(s) }))}
          maw={320}
        />
      )}
      {recordedBy.field}
    </InlineConfirm>
  )
}
