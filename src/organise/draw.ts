// What the draw screens read from the competition's record
// (kanban/in-progress/draw-review.md). Everything that varies by class comes
// from the class definition the competition adopted (law 4).

import type { Schema } from '../api/client'

type Competition = Schema<'Competition'>
type Phase = Schema<'Phase'>

/**
 * The live phase, if one has been drawn. The engine holds at most one: a
 * rejected draw's phase is removed (SoarScore2 Competition.cs `ResolveSchedule`).
 */
export function livePhase(competition: Competition): Phase | undefined {
  return competition.phases.at(-1)
}

export function isAccepted(phase: Phase): boolean {
  return phase.draw.status === 'accepted'
}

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
   * Why the engine would refuse this phase's draw (`drawPhase.unsupportedRoundComposition`).
   * `multiTask` is F3B's `tasksPerRound: 3`; `fixedChoice` is a `FixedSequence`
   * phase declaring several tasks with no rule for choosing within it.
   */
  unsupported: 'multiTask' | 'fixedChoice' | null
}

export function drawShape(competition: Competition): DrawShape | undefined {
  // The engine draws the class's phase at position `phases.length`, not by
  // the rulebook's own phase numbering.
  const definition = competition.adoptedRules.definition.phases[competition.phases.length]
  if (!definition) return undefined
  const chooseTasks = definition.rounds?.kind === 'ChooseFromCatalogue'
  const tasksPerRound = definition.rounds?.tasksPerRound ?? 1
  const unsupported = tasksPerRound !== 1 ? 'multiTask' : !chooseTasks && definition.tasks.length !== 1 ? 'fixedChoice' : null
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
}

export function groupSizeInfo(competition: Competition): GroupSizeInfo | undefined {
  const definition = competition.adoptedRules.definition.phases[competition.phases.length]
  if (!definition) return undefined
  const eligible = (competition.competitors ?? []).filter((c) => !c.withdrawnAt).length

  const grouped = definition.tasks.filter((task) => task.group != null)
  if (grouped.length === 0) {
    return { eligible, minimum: null, enforcement: 'Shall', individualScoring: true, paramName: null, prefill: null }
  }

  let minimum: number | null = null
  let enforcement: 'Shall' | 'Should' = 'Shall'
  let paramName: string | null = null
  let allShould = true
  for (const task of grouped) {
    const group = task.group!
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
      minimum = null
      break
    }
    minimum = minimum === null ? bound : Math.max(minimum, bound)
  }
  if (allShould) enforcement = 'Should'
  return { eligible, minimum, enforcement, individualScoring: false, paramName, prefill: minimum }
}

/** A `NumberOrParam` literal on the wire is a bare number. */
function asLiteral(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** A `NumberOrParam` reference on the wire is `{"param": name}`. */
function asParam(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || !('param' in value)) return null
  const name = (value as { param: unknown }).param
  return typeof name === 'string' ? name : null
}

/** The latest unscoped binding for a parameter, or its class default. */
function boundNumber(competition: Competition, name: string): number | null {
  const bindings = competition.parameterBindings ?? []
  for (let i = bindings.length - 1; i >= 0; i--) {
    const binding = bindings[i]
    if (binding.parameterName !== name || binding.phaseOrdinal != null || binding.roundOrdinal != null) continue
    if (binding.boundValue.kind === 'Number' && binding.boundValue.number != null) return binding.boundValue.number
    return null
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

/** "2 groups: 5 + 4", or "1 group of 9" where the size covers the field. */
export function describeGroupSizes(sizes: number[]): string {
  if (sizes.length <= 1) return `1 group of ${sizes[0] ?? 0}`
  return `${sizes.length} groups: ${sizes.join(' + ')}`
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

/** An unordered pair's key: the same whichever order its two ids arrive in. */
export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

/** Every unordered pair's meeting count, keyed by `pairKey`. Missing pairs never met. */
export function meetingLookup(matrix: Schema<'DrawMatrixView'>): Map<string, number> {
  const lookup = new Map<string, number>()
  for (const entry of matrix.entries) {
    const a = entry.competitorA.value
    const b = entry.competitorB.value
    if (a === undefined || b === undefined || a === b) continue
    lookup.set(pairKey(a, b), entry.count)
  }
  return lookup
}
