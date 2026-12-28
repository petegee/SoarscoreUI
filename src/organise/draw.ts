// What the draw screens read from the competition's record
// (draw-review.md). Everything that varies by class comes
// from the class definition the competition adopted (law 4).

import type { Schema } from '../api/client'
import { isApiError } from '../api/errors'
import { meetingLookup as pairMeetings, pairKey } from '../common/pairs'
import { isAccepted, livePhase } from '../common/drawState'

// The pairwise co-occurrence helpers are shared with the competitor's My draw
// (`src/common/pairs.ts`, competitor-draw-and-standings.md WI-2): `pairKey` is
// re-exported, and `meetingLookup` keeps its draw-matrix signature so its
// callers don't change.
export { pairKey }

type Competition = Schema<'Competition'>

// The live phase and draw-acceptance facts live in common/drawState.ts so the
// shell can read them without the Organise chunk (director-shell-run-the-day.md
// WI-2); re-exported here for the draw screens.
export { isAccepted, livePhase }

/** What a draw would schedule now: the class's phase at the next position. */
export interface DrawShape {
  /** Tasks to choose from, one per round, or a single task every round. */
  tasks: { code: string; name: string }[]
  /** Whether a task is chosen for each round (`ChooseFromCatalogue`). */
  chooseTasks: boolean
  distinctTasks: boolean
  maxRounds: number | undefined
  /** Tasks scheduled in every round (`RoundComposition.tasksPerRound`, default 1). */
  tasksPerRound: number
  /**
   * Why the engine would refuse this phase's draw (`drawPhase.unsupportedRoundComposition`):
   * a `FixedSequence` phase declaring a task count the round composition has no
   * rule for (catalogue choice with `tasksPerRound != 1`, or a task count that
   * does not match `tasksPerRound`).
   */
  unsupported: 'fixedChoice' | null
}

export function drawShape(competition: Competition): DrawShape | undefined {
  // The engine draws the class's phase at position `phases.length`, not by
  // the rulebook's own phase numbering.
  const definition = competition.adoptedRules.definition.phases[competition.phases.length]
  if (!definition) return undefined
  const chooseTasks = definition.rounds?.kind === 'ChooseFromCatalogue'
  const tasksPerRound = definition.rounds?.tasksPerRound ?? 1
  const unsupported =
    (chooseTasks && tasksPerRound !== 1) || (!chooseTasks && definition.tasks.length !== tasksPerRound)
      ? 'fixedChoice'
      : null
  return {
    tasks: definition.tasks.map((task) => ({ code: task.code, name: task.name })),
    chooseTasks,
    distinctTasks: definition.rounds?.requireDistinctTaskPerRound ?? false,
    maxRounds: definition.rounds?.maxRounds ?? undefined,
    tasksPerRound,
    unsupported,
  }
}

/** A task's name from the adopted class, by its code. */
export function taskName(competition: Competition, code: string): string {
  for (const phase of competition.adoptedRules.definition.phases) {
    const task = phase.tasks.find((t) => t.code === code)
    if (task) return task.name
  }
  return code
}

/**
 * What the group-size control needs: the eligible field, the class minimum
 * (law 4 — read from the adopted definition, never named per class) and how
 * hard that minimum is. `minimum` is null where no value can be resolved yet:
 * individual scoring (no constraint at all) or a parameterised minimum with
 * nothing bound. `paramName` names the parameter to bind in that case.
 */
export interface GroupTaskSize {
  /** Task code, e.g. 'A'. */
  code: string
  /** Task name from the adopted definition, e.g. 'Duration'. */
  name: string
  /** This task's minimum, from a literal or a bound parameter, or null. */
  minimum: number | null
  /** This task's minimum hardness; absent means Shall. */
  enforcement: 'Shall' | 'Should'
  /** The referenced parameter, where this task's minimum comes from one. */
  paramName: string | null
}

export interface GroupSizeInfo {
  /** Registered competitors minus withdrawn: the field the draw would shape. */
  eligible: number
  /** The class minimum, from a literal or a bound parameter, or null. */
  minimum: number | null
  /** The minimum's hardness; absent means Shall (the engine's default). */
  enforcement: 'Shall' | 'Should'
  /** No task carries a group constraint: the class scores individually. */
  individualScoring: boolean
  /** The referenced parameter, where the minimum comes from one. */
  paramName: string | null
  /** What to prefill the input with: the minimum, if there is one. */
  prefill: number | null
  /**
   * One entry per grouped task, in definition order. A multi-task phase
   * (F3B) draws each task-round from its own minimum, so a single collapsed
   * figure misdescribes the draw — render this list where it has more than
   * one entry.
   */
  perTask: GroupTaskSize[]
}

export function groupSizeInfo(competition: Competition): GroupSizeInfo | undefined {
  const definition = competition.adoptedRules.definition.phases[competition.phases.length]
  if (!definition) return undefined
  const eligible = (competition.competitors ?? []).filter((c) => !c.withdrawnAt).length

  const grouped = definition.tasks.flatMap((task) => (task.group ? [{ task, group: task.group }] : []))
  if (grouped.length === 0) {
    return {
      eligible,
      minimum: null,
      enforcement: 'Shall',
      individualScoring: true,
      paramName: null,
      prefill: null,
      perTask: [],
    }
  }

  const perTask: GroupTaskSize[] = grouped.map(({ task, group }) => {
    const enforcement = group.minEnforcement === 'Should' ? 'Should' : 'Shall'
    const literal = asLiteral(group.minPerGroup)
    if (literal !== null) return { code: task.code, name: task.name, minimum: literal, enforcement, paramName: null }
    const name = asParam(group.minPerGroup)
    const bound = name ? boundNumber(competition, name) : null
    return { code: task.code, name: task.name, minimum: bound, enforcement, paramName: bound === null ? name : null }
  })

  let minimum: number | null = null
  let enforcement: 'Shall' | 'Should' = 'Shall'
  let paramName: string | null = null
  let allShould = true
  let unbound = false
  // Every task is visited, even after an unbound one, so the enforcement
  // reflects all of them (draw-group-size review, 2026-10-23).
  for (const { group } of grouped) {
    if (group.minEnforcement !== 'Should') allShould = false
    const literal = asLiteral(group.minPerGroup)
    if (literal !== null) {
      minimum = minimum === null ? literal : Math.max(minimum, literal)
      continue
    }
    const name = asParam(group.minPerGroup)
    paramName = paramName ?? name
    const bound = name ? boundNumber(competition, name) : null
    if (bound === null) {
      unbound = true
      continue
    }
    minimum = minimum === null ? bound : Math.max(minimum, bound)
  }
  if (unbound) minimum = null
  if (allShould) enforcement = 'Should'
  return { eligible, minimum, enforcement, individualScoring: false, paramName, prefill: minimum, perTask }
}

/** A `NumberOrParam` literal on the wire is a bare number. */
function asLiteral(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** A `NumberOrParam` reference on the wire is `{"param": name}`. */
function asParam(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || !('param' in value)) return null
  const name = value.param
  return typeof name === 'string' ? name : null
}

/** The latest unscoped binding for a parameter, or its class default. */
function boundNumber(competition: Competition, name: string): number | null {
  const binding = [...(competition.parameterBindings ?? [])]
    .reverse()
    .find((b) => b.parameterName === name && b.phaseOrdinal == null && b.roundOrdinal == null)
  if (binding) {
    return binding.boundValue.kind === 'Number' && binding.boundValue.number != null ? binding.boundValue.number : null
  }
  const declared = (competition.adoptedRules.definition.parameters ?? []).find((p) => p.name === name)
  const fallback = declared?.defaultValue
  return fallback?.kind === 'Number' && fallback.number != null ? fallback.number : null
}

/**
 * The shape a target size Y draws from N pilots: groupCount =
 * max(1, floor(N / Y)) with the remainder spread one-per-group across the
 * first groups (SoarScore2 PhaseDraw.GroupSizes). Pure preview; the engine
 * decides.
 */
export function previewGroupSizes(fieldSize: number, target: number): number[] {
  const groupCount = Math.max(1, Math.floor(fieldSize / target))
  const base = Math.floor(fieldSize / groupCount)
  const remainder = fieldSize % groupCount
  return Array.from({ length: groupCount }, (_, i) => base + (i < remainder ? 1 : 0))
}

/**
 * The size the engine actually shapes with, for a requested size against a
 * grouped task's class minimum (SoarScore2 `Competition.ResolveSchedule`). A
 * request larger than the field under an advisory (SHOULD) minimum draws with
 * a `fieldTooSmall` warning but keeps the class minimum as the shaping size,
 * so 12 pilots asked for 20 with a minimum of 4 draw 3 groups of 4, not one
 * of 12. Every other request shapes as asked (a SHALL breach is refused, and
 * the form flags it before sending). Pure preview; the engine decides
 * (draw-group-size.md WI-1).
 */
export function shapingSize(
  requested: number,
  eligible: number,
  minimum: number | null,
  enforcement: 'Shall' | 'Should',
): { size: number; keepsClassMinimum: boolean } {
  if (minimum !== null && enforcement === 'Should' && requested > eligible && requested >= minimum) {
    return { size: minimum, keepsClassMinimum: true }
  }
  return { size: requested, keepsClassMinimum: false }
}

/** "2 groups: 5 + 4", or "1 group of 9" where the size covers the field. */
export function describeGroupSizes(sizes: number[]): string {
  if (sizes.length <= 1) return `1 group of ${sizes[0] ?? 0}`
  return `${sizes.length} groups: ${sizes.join(' + ')}`
}

/**
 * What a size draws with dummies on: full groups of the size, then one short
 * group made up with dummies to the size (draw-dummies.md WI-2). Preview
 * only; the engine decides.
 */
export function describeDummyGroupSizes(fieldSize: number, size: number): string {
  const full = Math.floor(fieldSize / size)
  const short = fieldSize % size
  const groups = (count: number) => `${count} ${count === 1 ? 'group' : 'groups'} of ${size}`
  if (short === 0) return `${groups(full)}, so no dummy is needed`
  const dummies = size - short
  const madeUp = `1 group of ${short} made up with ${dummies} ${dummies === 1 ? 'dummy' : 'dummies'}`
  return full === 0 ? madeUp : `${groups(full)}, then ${madeUp}`
}

/**
 * The nearest smaller size that splits the field into groups no bigger than
 * the requested one — or null where none exists above `minAllowed`. A request
 * is a shaping target, not a cap: 11 pilots at 4 draws 6 + 5, while 3 draws
 * 4 + 4 + 3. Pure preview companion; the engine decides.
 */
export function suggestEvenSize(fieldSize: number, target: number, minAllowed: number): number | null {
  if (Math.max(...previewGroupSizes(fieldSize, target)) <= target) return null
  for (let candidate = target - 1; candidate >= Math.max(2, minAllowed); candidate--) {
    if (Math.max(...previewGroupSizes(fieldSize, candidate)) <= target) return candidate
  }
  return null
}

/**
 * An operational note rather than a breach: an individually-scored class
 * split for flying order, or a size larger than the field drawing as one
 * group. The UI branches on the code's suffix (the draw commands share it),
 * never on the message.
 */
export function isOperationalNote(code: string): boolean {
  return /(^|\.)(operationalGroups|targetGroupSizeTooLarge)$/.test(code)
}

/**
 * Warnings of one code together, groups in the order each code first appears
 * (draw-warnings-grouped.md WI-1). Only the code is read, never the message.
 */
export function groupByCode<T extends { code: string }>(warnings: T[]): T[][] {
  const groups = new Map<string, T[]>()
  for (const warning of warnings) {
    const group = groups.get(warning.code)
    if (group) group.push(warning)
    else groups.set(warning.code, [warning])
  }
  return [...groups.values()]
}

/** Every unordered pair's meeting count, keyed by `pairKey`. Missing pairs never met. */
export function meetingLookup(matrix: Schema<'DrawMatrixView'>): Map<string, number> {
  return pairMeetings(matrix.entries)
}

/**
 * Which group-size input the engine's refusal is about, so the draw form can
 * name it in the alert and mark it with a red border. The engine names the
 * offending task-round by code in the human-readable `detail` (e.g.
 * `Round 1, task-round 1 ('A'): …`); the form resolves that code to the
 * input's label from the adopted definition. Single-size draws (including the
 * individually-scored split) have one `Group size` input. Anything that is
 * not a group-size refusal returns undefined: the alert stays generic and no
 * input is marked.
 */
export interface OffendingGroupField {
  /** The input's label, e.g. `Group size` or `Group size — Speed`. */
  label: string
  /** The per-task input's task code, or undefined for the single input. */
  taskCode: string | undefined
  /** Short per-input error text for the red border. */
  inputError: string
}

export function offendingGroupField(
  error: unknown,
  group: GroupSizeInfo | undefined,
  isMultiTaskSizes: boolean,
  current?: { singleValue?: number | ''; taskValues?: readonly (number | undefined)[] },
): OffendingGroupField | undefined {
  if (!isApiError(error)) return undefined
  switch (error.code) {
    case 'drawPhase.groupBelowClassMinimum':
    case 'drawPhase.fieldTooSmall':
    case 'drawPhase.targetGroupSizeInvalid':
    case 'drawPhase.targetGroupSizesEntryInvalid':
      break
    default:
      return undefined
  }
  if (isMultiTaskSizes && group && group.perTask.length > 0) {
    const code = taskCodeFromDetail(error.detail)
    const index = code ? group.perTask.findIndex((t) => t.code === code) : -1
    const task = index >= 0 ? group.perTask[index] : undefined
    if (!task) return undefined
    // The refusal describes the submitted size. Once the organiser types a
    // size that would pass, the red border clears without needing a resubmit.
    if (
      current &&
      groupValueBreach(current.taskValues?.[index], task.minimum, task.enforcement, group.eligible, true) === null
    ) {
      return undefined
    }
    return {
      label: `Group size — ${task.name}`,
      taskCode: task.code,
      inputError: inputErrorFor(error.code, task.minimum),
    }
  }
  if (!group) return undefined
  if (
    current &&
    groupValueBreach(
      current.singleValue,
      group.minimum,
      group.enforcement,
      group.eligible,
      !group.individualScoring,
    ) === null
  ) {
    return undefined
  }
  return { label: 'Group size', taskCode: undefined, inputError: inputErrorFor(error.code, group.minimum) }
}

/**
 * Proactive validation of the sizes now typed, mirroring what the engine
 * would refuse, so a dip below a SHALL minimum (or past the field, or below
 * 2) marks the control and updates the alert before Draw is pressed. Blank
 * inputs omit the knob and SHOULD minima only warn, so neither is flagged.
 * One entry per offending input at most, in input order.
 */
export function localGroupFieldErrors(
  group: GroupSizeInfo | undefined,
  isMultiTaskSizes: boolean,
  singleValue: number | '',
  taskValues: readonly (number | undefined)[],
): OffendingGroupField[] {
  if (!group) return []
  if (isMultiTaskSizes && !group.individualScoring && group.perTask.length > 0) {
    const errors: OffendingGroupField[] = []
    group.perTask.forEach((task, i) => {
      const breach = groupValueBreach(taskValues[i], task.minimum, task.enforcement, group.eligible, true)
      if (breach !== null) {
        errors.push({
          label: `Group size — ${task.name}`,
          taskCode: task.code,
          inputError: inputErrorFor(breachCode(breach), task.minimum),
        })
      }
    })
    return errors
  }
  const breach = groupValueBreach(
    singleValue,
    group.minimum,
    group.enforcement,
    group.eligible,
    !group.individualScoring,
  )
  if (breach === null) return []
  return [{ label: 'Group size', taskCode: undefined, inputError: inputErrorFor(breachCode(breach), group.minimum) }]
}

/** What a typed size breaches, if anything: too small to send, a SHALL minimum, or the field. */
type GroupBreach = 'invalid' | 'belowMinimum' | 'fieldTooSmall'

function groupValueBreach(
  value: number | '' | undefined,
  minimum: number | null,
  enforcement: 'Shall' | 'Should',
  eligible: number,
  hasGroup: boolean,
): GroupBreach | null {
  if (value === '' || value === undefined) return null
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 2) return 'invalid'
  if (enforcement !== 'Shall') return null
  if (minimum !== null && value < minimum) return 'belowMinimum'
  if (hasGroup && value > eligible) return 'fieldTooSmall'
  return null
}

function breachCode(breach: GroupBreach): string {
  if (breach === 'invalid') return 'drawPhase.targetGroupSizeInvalid'
  if (breach === 'fieldTooSmall') return 'drawPhase.fieldTooSmall'
  return 'drawPhase.groupBelowClassMinimum'
}

function inputErrorFor(code: string, minimum: number | null): string {
  if (code === 'drawPhase.targetGroupSizeInvalid' || code === 'drawPhase.targetGroupSizesEntryInvalid') {
    return 'Must be at least 2 — correct this size.'
  }
  if (code === 'drawPhase.fieldTooSmall') {
    return 'Bigger than the entered field — correct this size.'
  }
  return minimum !== null
    ? `Below the class minimum (${minimum}) — correct this size.`
    : 'Below the class minimum — correct this size.'
}

/** The task code the engine names in a refusal detail, e.g. `A` in `… ('A'): …`. */
function taskCodeFromDetail(detail: string | undefined): string | undefined {
  if (!detail) return undefined
  return detail.match(/\('([^']+)'\)/)?.[1]
}
/** Distinct task-round ordinals in a draw matrix's per-task-round groups, in order. */
export function matrixTaskRounds(matrix: Schema<'DrawMatrixView'>): number[] {
  return [...new Set(matrix.groups.map((group) => group.taskRoundOrdinal))].sort((a, b) => a - b)
}

/**
 * The fairness matrix for one task-round: the engine's per-task-round groups
 * for that ordinal, with pairwise counts and summary figures derived exactly
 * as the aggregate (one co-location per group shared, over the same pilot
 * universe). Summing every task-round's entries gives the aggregate entries
 * back, so this partitions the engine's figures rather than estimating them.
 */
export function matrixForTaskRound(
  matrix: Schema<'DrawMatrixView'>,
  taskRoundOrdinal: number,
): Schema<'DrawMatrixView'> {
  const ids = matrix.pilots.map((pilot) => pilot.competitorRef.value)
  const counts = new Map<string, number>()
  const taskGroups = matrix.groups.filter((group) => group.taskRoundOrdinal === taskRoundOrdinal)
  for (const group of taskGroups) {
    const members = group.competitorRefs.map((ref) => ref.value).filter((id): id is string => id !== undefined)
    for (const [i, a] of members.entries()) {
      for (const b of members.slice(i + 1)) {
        const k = pairKey(a, b)
        counts.set(k, (counts.get(k) ?? 0) + 1)
      }
    }
  }
  const pairCounts: number[] = []
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i]
      const b = ids[j]
      if (a === undefined || b === undefined) continue
      pairCounts.push(counts.get(pairKey(a, b)) ?? 0)
    }
  }
  const minMeetings = pairCounts.length > 0 ? Math.min(...pairCounts) : 0
  const maxMeetings = pairCounts.length > 0 ? Math.max(...pairCounts) : 0
  const meanMeetings = pairCounts.length > 0 ? pairCounts.reduce((a, b) => a + b, 0) / pairCounts.length : 0
  const meanAbsoluteDeviation =
    pairCounts.length > 0 ? pairCounts.reduce((sum, n) => sum + Math.abs(n - meanMeetings), 0) / pairCounts.length : 0
  return {
    ...matrix,
    groups: taskGroups,
    entries: [...counts.entries()].map(([pair, count]) => {
      const [a, b] = pair.split('|')
      return { competitorA: { value: a }, competitorB: { value: b }, count }
    }),
    distribution: Array.from({ length: maxMeetings + 1 }, (_, meetings) => ({
      meetings,
      count: pairCounts.filter((n) => n === meetings).length,
    })),
    minMeetings,
    maxMeetings,
    meanMeetings,
    meanAbsoluteDeviation,
  }
}
