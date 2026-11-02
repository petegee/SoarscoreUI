// The Contest Director's reflights, on the day board's task-round card
// (reflights.md WI-1 to WI-5). Each act is its own button and its own command
// (law 5): append a group, assign its spots, open each member's entry, and
// record a ruling. The engine's refusal is shown against the form that caused it.
//
// The engine doesn't mark a reflight group as one, so this panel knows the
// groups its CD appended in this visit. A reload shows them as the
// task-round's ordinary groups; see the tech-debt entry for the gap.

import { Button, Checkbox, Group, NativeSelect, NumberInput, Stack, Text, Textarea } from '@mantine/core'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { explainCommandFailure } from '../common/explainCommand'
import type { DrawnTaskRound } from '../common/taskRounds'
import { usePerson } from '../session/person'
import { InlineConfirm } from '../shell/InlineConfirm'
import { useRecordedBy } from '../shell/RecordedBy'
import {
  countsForRounds,
  rulingText,
  RULING_SELECTIONS,
  spotProblem,
  taskRoundPilots,
  type RulingSelection,
} from './reflights'
import { useAppendReflightGroup, useAssignGroupSpots, useOpenReflightEntry, useRecordReflightRuling } from './queries'

type Competition = Schema<'Competition'>
type Roster = Schema<'CompetitionRosterView'>

/** A reflight group this CD appended in this visit, with its members in the order they were named. */
interface AppendedGroup {
  groupId: string
  members: string[]
}

/** The reflights section of a task-round card: append, spots and entries for each group, then the ruling. */
export function ReflightSection({
  competition,
  roster,
  drawn,
  label,
}: {
  competition: Competition
  roster: Roster
  drawn: DrawnTaskRound
  label: string
}) {
  const [groups, setGroups] = useState<AppendedGroup[]>([])
  const names = new Map(roster.entries.map((entry) => [entry.competitorRef.value, entry.name]))
  const nameOf = (id: string) => names.get(id) ?? 'Unknown competitor'

  return (
    <Stack gap="xs" component="section" aria-label={`Reflights for ${label}`}>
      <Text size="sm" fw={600}>
        Reflights
      </Text>
      <AddReflightGroup
        drawn={drawn}
        label={label}
        nameOf={nameOf}
        onAdded={(group) => setGroups((current) => [...current, group])}
      />
      {groups.map((group, index) => (
        <ReflightGroupCard
          key={group.groupId}
          competition={competition}
          drawn={drawn}
          label={label}
          group={group}
          ordinal={index + 1}
          nameOf={nameOf}
        />
      ))}
      <RecordRuling drawn={drawn} label={label} nameOf={nameOf} />
    </Stack>
  )
}

/** Appends a reflight group: the members who re-fly, and why (`/append-reflight-group`). */
function AddReflightGroup({
  drawn,
  label,
  nameOf,
  onAdded,
}: {
  drawn: DrawnTaskRound
  label: string
  nameOf: (id: string) => string
  onAdded: (group: AppendedGroup) => void
}) {
  const [open, setOpen] = useState(false)
  const [members, setMembers] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState<string | null>(null)
  const append = useAppendReflightGroup()
  const pilots = taskRoundPilots(drawn)

  if (!open) {
    return (
      <Group>
        <Button
          size="xs"
          variant="light"
          aria-label={`Add reflight group to ${label}`}
          onClick={() => {
            append.reset()
            setMissing(null)
            setOpen(true)
          }}
        >
          Add reflight group…
        </Button>
      </Group>
    )
  }

  const confirm = () => {
    if (members.length === 0) return setMissing('Choose the pilots who re-fly.')
    if (!reason.trim()) return setMissing('Say why. The reason is kept with the group.')
    setMissing(null)
    append.mutate(
      { target: drawn.ref, members, reason: reason.trim() },
      {
        onSuccess: (outcome) => {
          const groupId = outcome.value.value ?? ''
          onAdded({ groupId, members })
          setOpen(false)
          setMembers([])
          setReason('')
        },
      },
    )
  }

  return (
    <InlineConfirm
      title={`Add a reflight group to ${label}`}
      errors={[missing, append.isError && explainCommandFailure(append.error)]}
      confirm={{ label: 'Add group' }}
      pending={append.isPending}
      onConfirm={confirm}
      onCancel={() => setOpen(false)}
    >
      <Text size="sm">Tick the pilots who re-fly. Each then gets spots and an entry.</Text>
      <Stack gap={4}>
        {pilots.map((id) => (
          <Checkbox
            key={id}
            label={nameOf(id)}
            checked={members.includes(id)}
            onChange={(event) => {
              const checked = event.currentTarget.checked
              setMembers((current) => (checked ? [...current, id] : current.filter((m) => m !== id)))
            }}
          />
        ))}
      </Stack>
      <Textarea
        label="Reason"
        description="Kept with the group, for example the collision or the launch failure"
        value={reason}
        onChange={(event) => setReason(event.currentTarget.value)}
        autosize
        minRows={2}
      />
    </InlineConfirm>
  )
}

/** One group this visit appended: its spots, then each member's entry. */
function ReflightGroupCard({
  competition,
  drawn,
  label,
  group,
  ordinal,
  nameOf,
}: {
  competition: Competition
  drawn: DrawnTaskRound
  label: string
  group: AppendedGroup
  ordinal: number
  nameOf: (id: string) => string
}) {
  return (
    <Stack gap={4} role="group" aria-label={`Reflight group ${ordinal} for ${label}`}>
      <Text size="sm">{`Reflight group ${ordinal}: ${group.members.map(nameOf).join(', ')}`}</Text>
      <AssignSpots drawn={drawn} label={label} group={group} nameOf={nameOf} />
      <Stack gap={4}>
        {group.members.map((id) => (
          <OpenMemberEntry
            key={id}
            competition={competition}
            drawn={drawn}
            label={label}
            group={group}
            competitorId={id}
            name={nameOf(id)}
          />
        ))}
      </Stack>
    </Stack>
  )
}

/** Gives each member of the group a spot, in one command (`/assign-group-spots`). */
function AssignSpots({
  drawn,
  label,
  group,
  nameOf,
}: {
  drawn: DrawnTaskRound
  label: string
  group: AppendedGroup
  nameOf: (id: string) => string
}) {
  const [open, setOpen] = useState(false)
  const [spots, setSpots] = useState<(number | undefined)[]>(group.members.map(() => undefined))
  const [missing, setMissing] = useState<string | null>(null)
  const assign = useAssignGroupSpots()

  if (!open) {
    return (
      <Group>
        <Button
          size="xs"
          variant="light"
          aria-label={`Assign spots in reflight group for ${label}`}
          onClick={() => {
            assign.reset()
            setMissing(null)
            setOpen(true)
          }}
        >
          Assign spots…
        </Button>
      </Group>
    )
  }

  const confirm = () => {
    const problem = spotProblem(spots)
    if (problem) return setMissing(problem)
    setMissing(null)
    assign.mutate(
      {
        target: drawn.ref,
        groupId: group.groupId,
        spots: group.members.map((competitorId, i) => ({ competitorId, spot: spots[i] ?? 0 })),
      },
      { onSuccess: () => setOpen(false) },
    )
  }

  return (
    <InlineConfirm
      title="Assign spots"
      errors={[missing, assign.isError && explainCommandFailure(assign.error)]}
      confirm={{ label: 'Assign spots' }}
      pending={assign.isPending}
      onConfirm={confirm}
      onCancel={() => setOpen(false)}
    >
      {group.members.map((id, i) => (
        <NumberInput
          key={id}
          label={`Spot for ${nameOf(id)}`}
          min={1}
          max={group.members.length}
          allowDecimal={false}
          value={spots[i] ?? ''}
          onChange={(value) =>
            setSpots((current) =>
              current.map((spot, j) => (j === i ? (typeof value === 'number' ? value : undefined) : spot)),
            )
          }
          maw={200}
        />
      ))}
    </InlineConfirm>
  )
}

/**
 * One member's reflight entry: `Entitled` or `Filler`, and for a make-up flown
 * with a later round's group, the earlier round it counts for
 * (`/open-entry`). An entry with no counts-for round counts for its own.
 */
function OpenMemberEntry({
  competition,
  drawn,
  label,
  group,
  competitorId,
  name,
}: {
  competition: Competition
  drawn: DrawnTaskRound
  label: string
  group: AppendedGroup
  competitorId: string
  name: string
}) {
  const [open, setOpen] = useState(false)
  const [role, setRole] = useState<'Entitled' | 'Filler'>('Entitled')
  const [makeUp, setMakeUp] = useState(false)
  const [countsFor, setCountsFor] = useState('')
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState<string | null>(null)
  const openEntry = useOpenReflightEntry()
  const rounds = countsForRounds(competition, drawn)

  if (!open) {
    return (
      <Group>
        <Button
          size="xs"
          variant="light"
          aria-label={`Open reflight entry for ${name} in ${label}`}
          onClick={() => {
            openEntry.reset()
            setMissing(null)
            setOpen(true)
          }}
        >
          {`Open entry for ${name}…`}
        </Button>
      </Group>
    )
  }

  const confirm = () => {
    const chosen = makeUp ? Number(countsFor) : null
    if (makeUp && !countsFor) return setMissing('Choose the round this flight counts for.')
    if (chosen !== null && !reason.trim()) return setMissing('Say why. A make-up flight keeps its reason.')
    setMissing(null)
    openEntry.mutate(
      {
        target: drawn.ref,
        groupId: group.groupId,
        competitorId,
        role,
        countsForRoundOrdinal: chosen,
        reason: reason.trim() || null,
      },
      { onSuccess: () => setOpen(false) },
    )
  }

  return (
    <InlineConfirm
      title={`Open a reflight entry for ${name}`}
      errors={[missing, openEntry.isError && explainCommandFailure(openEntry.error)]}
      confirm={{ label: 'Open entry' }}
      pending={openEntry.isPending}
      onConfirm={confirm}
      onCancel={() => setOpen(false)}
    >
      <NativeSelect
        label="Role"
        value={role}
        onChange={(event) => setRole(event.currentTarget.value === 'Filler' ? 'Filler' : 'Entitled')}
        data={[
          { value: 'Entitled', label: 'Entitled to re-fly' },
          { value: 'Filler', label: 'Filler' },
        ]}
        maw={320}
      />
      <Checkbox
        label="Flown with a later round's group"
        description="Tick it only if this flight counts for an earlier round"
        checked={makeUp}
        onChange={(event) => setMakeUp(event.currentTarget.checked)}
      />
      {makeUp &&
        (rounds.length === 0 ? (
          <Text size="sm" c="dimmed">
            No earlier round flies this task, so there is no round to count for.
          </Text>
        ) : (
          <NativeSelect
            label="Counts for round"
            value={countsFor}
            onChange={(event) => setCountsFor(event.currentTarget.value)}
            data={[
              { value: '', label: 'Choose a round' },
              ...rounds.map((r) => ({ value: String(r), label: `Round ${r}` })),
            ]}
            maw={320}
          />
        ))}
      <Textarea
        label="Reason"
        description="Optional, unless the flight counts for an earlier round"
        value={reason}
        onChange={(event) => setReason(event.currentTarget.value)}
        autosize
        minRows={2}
      />
    </InlineConfirm>
  )
}

/** The CD's ruling on which score counts for one pilot (`/record-reflight-ruling`). */
function RecordRuling({
  drawn,
  label,
  nameOf,
}: {
  drawn: DrawnTaskRound
  label: string
  nameOf: (id: string) => string
}) {
  const [open, setOpen] = useState(false)
  const [competitorId, setCompetitorId] = useState('')
  const [selection, setSelection] = useState<RulingSelection>('Replacement')
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState<string | null>(null)
  const person = usePerson()
  const recordedBy = useRecordedBy(person.name ?? null)
  const ruling = useRecordReflightRuling()
  const pilots = taskRoundPilots(drawn)

  if (!open) {
    return (
      <Group>
        <Button
          size="xs"
          variant="light"
          aria-label={`Record reflight ruling for ${label}`}
          onClick={() => {
            ruling.reset()
            setMissing(null)
            setOpen(true)
          }}
        >
          Record reflight ruling…
        </Button>
      </Group>
    )
  }

  const confirm = () => {
    if (!competitorId) return setMissing('Choose the pilot the ruling is for.')
    if (!reason.trim()) return setMissing('Say why. The reason is kept as the ruling.')
    if (!recordedBy.by) return setMissing('Give your name so the record shows who ruled.')
    setMissing(null)
    ruling.mutate(
      { target: drawn.ref, competitorId, selection, reason: reason.trim(), by: recordedBy.by },
      { onSuccess: () => setOpen(false) },
    )
  }

  return (
    <InlineConfirm
      title={`Record a reflight ruling for ${label}`}
      errors={[missing, ruling.isError && explainCommandFailure(ruling.error)]}
      confirm={{ label: 'Record ruling' }}
      pending={ruling.isPending}
      onConfirm={confirm}
      onCancel={() => setOpen(false)}
    >
      <NativeSelect
        label="Pilot"
        value={competitorId}
        onChange={(event) => setCompetitorId(event.currentTarget.value)}
        data={[{ value: '', label: 'Choose a pilot' }, ...pilots.map((id) => ({ value: id, label: nameOf(id) }))]}
        maw={320}
      />
      <NativeSelect
        label="Which score counts"
        description={rulingText(selection)}
        value={selection}
        onChange={(event) => setSelection(event.currentTarget.value === 'BetterOf' ? 'BetterOf' : 'Replacement')}
        data={RULING_SELECTIONS.map((s) => ({ value: s, label: s === 'Replacement' ? 'Replacement' : 'Better of' }))}
        maw={320}
      />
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
