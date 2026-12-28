// Class parameters the organiser must bind before flying
// (class-parameters-and-instruments.md WI-2). Everything
// comes from the adopted class definition (law 4): the UI never names a class.

import type { Schema } from '../api/client'
import type { ClassParameter } from '../common/parameterLabels'
import { isAccepted } from './draw'

type Competition = Schema<'Competition'>
export type MeasuredValue = Schema<'MeasuredValue'>

/** The latest binding for a parameter competition-wide, if any (bindings are append-only). */
export function bindingFor(competition: Competition, name: string): Schema<'ParameterBinding'> | undefined {
  return [...(competition.parameterBindings ?? [])]
    .reverse()
    .find((b) => b.parameterName === name && b.phaseOrdinal == null && b.roundOrdinal == null)
}

/** What the engine will use when nothing more specific is bound. */
export function defaultFor(param: ClassParameter): MeasuredValue | null {
  return param.defaultValue ?? null
}

/**
 * The latest binding made for one round (bindings are append-only), if any.
 * Competition-wide bindings carry no round, so they never match here.
 */
export function roundBindingFor(
  competition: Competition,
  name: string,
  phaseOrdinal: number,
  roundOrdinal: number,
): Schema<'ParameterBinding'> | undefined {
  return [...(competition.parameterBindings ?? [])]
    .reverse()
    .find((b) => b.parameterName === name && b.phaseOrdinal === phaseOrdinal && b.roundOrdinal === roundOrdinal)
}

/** Parameters bound on the setup screens: everything but PerRound. */
export function setupParameters(competition: Competition): ClassParameter[] {
  return (competition.adoptedRules.definition.parameters ?? []).filter(
    (p) => (p.boundAt ?? 'CompetitionSetup') !== 'PerRound',
  )
}

/** PerRound parameters, noted as the day's running rather than bound here. */
export function perRoundParameters(competition: Competition): ClassParameter[] {
  return (competition.adoptedRules.definition.parameters ?? []).filter((p) => p.boundAt === 'PerRound')
}

/** A parameter's value as typed in its input. */
export function toTypedInput(value: MeasuredValue): string {
  if (value.kind === 'Flag') return value.flag ? 'yes' : 'no'
  return value.number == null ? '' : String(value.number)
}

/** A typed input as the engine takes it: a value, empty, or invalid. */
export function toMeasuredInput(param: ClassParameter, typed: string): MeasuredValue | undefined | 'invalid' {
  const kind = param.kind ?? 'Number'
  typed = typed.trim()
  if (typed === '') return undefined
  if (kind === 'Flag') {
    if (typed === 'yes') return { kind: 'Flag', flag: true }
    if (typed === 'no') return { kind: 'Flag', flag: false }
    return 'invalid'
  }
  const number = Number(typed.replace(',', '.'))
  if (!Number.isFinite(number)) return 'invalid'
  return { kind: 'Number', number }
}

/** The input's starting value: its binding, else its default, else empty. */
export function initialInput(competition: Competition, param: ClassParameter): string {
  const binding = bindingFor(competition, param.name)
  const fallback = defaultFor(param)
  return binding ? toTypedInput(binding.boundValue) : fallback ? toTypedInput(fallback) : ''
}

/** Plain words for a typed value the engine would refuse. Null when it parses. */
export function inputProblem(param: ClassParameter, typed: string): string | null {
  if (toMeasuredInput(param, typed) !== 'invalid') return null
  return param.kind === 'Flag' ? 'Choose yes or no.' : 'Enter a number.'
}

/**
 * Unbound parameters with nothing even typed: no binding, no class default,
 * and no valid draft waiting for Save. The setup warnings name these — a
 * valid draft hides its row until Save binds it, and clearing the input
 * reshows it. Invalid input keeps its row listed.
 */
export function withoutValidDrafts(
  competition: Competition,
  params: ClassParameter[],
  drafts: Record<string, string> | undefined,
): ClassParameter[] {
  return params.filter((param) => {
    const typed = drafts?.[param.name] ?? initialInput(competition, param)
    const value = toMeasuredInput(param, typed)
    return value === undefined || value === 'invalid'
  })
}

/**
 * Setup parameters with no value: nothing bound and no class default.
 * Scoring and results wait until these are bound
 * (`scoreTaskRound.parameterUnbound` on the results pages).
 */
export function unboundParameters(competition: Competition): ClassParameter[] {
  return setupParameters(competition).filter((p) => !bindingFor(competition, p.name) && !defaultFor(p))
}

/**
 * Unbound parameters that freeze at draw acceptance: the draw cannot go
 * ahead until these are bound, so the draw form is blocked while any remain.
 */
export function unboundSetupParameters(competition: Competition): ClassParameter[] {
  return unboundParameters(competition).filter((p) => (p.boundAt ?? 'CompetitionSetup') === 'CompetitionSetup')
}

/**
 * Unbound parameters that stay bindable after the draw: the draw can go
 * ahead, but scoring and results wait until these are bound.
 */
export function unboundBeforeFlyingParameters(competition: Competition): ClassParameter[] {
  return unboundParameters(competition).filter((p) => p.boundAt === 'BeforeFlying')
}

export function formatMeasured(value: MeasuredValue): string {
  if (value.kind === 'Flag') return value.flag ? 'Yes' : 'No'
  return value.number == null ? '' : String(value.number)
}

/**
 * Setup-bound parameters lock once any phase's draw is accepted, as the
 * engine's `HasAnAcceptedDraw` asks (SoarScore2 Competition.cs), not only
 * the latest phase's.
 */
export function isParameterFrozen(competition: Competition, param: ClassParameter): boolean {
  if ((param.boundAt ?? 'CompetitionSetup') !== 'CompetitionSetup') return false
  return competition.phases.some(isAccepted)
}

/** What a blank input leaves in force: the latest binding, else the class default. */
export function currentValue(competition: Competition, param: ClassParameter): MeasuredValue | null {
  return bindingFor(competition, param.name)?.boundValue ?? defaultFor(param)
}

/**
 * The help behind a parameter: the class author's Description where it says
 * something (whitespace-only counts as absent), else null for no help line.
 * Display-only; never sent back or branched on.
 */
export function parameterDescription(param: ClassParameter): string | null {
  const description = param.description?.trim()
  return description ? description : null
}

/** Where a per-round value comes from: its round's binding, the competition's, the class default, or nowhere. */
export type RoundValueSource = 'Round' | 'Competition' | 'Default' | 'Unset'

/** One PerRound parameter's value in one round, with the binding that gives it. */
export interface RoundParameterValue {
  parameter: ClassParameter
  phaseOrdinal: number
  roundOrdinal: number
  value: MeasuredValue | null
  source: RoundValueSource
}

/**
 * Each PerRound parameter in each round of each drawn phase, with the value
 * the engine will use there: the round's binding, else the competition's
 * unscoped binding, else the class default, else nothing.
 */
export function roundParameterValues(competition: Competition): RoundParameterValue[] {
  const params = perRoundParameters(competition)
  return competition.phases.flatMap((phase) =>
    phase.rounds.flatMap((round) =>
      params.map((parameter): RoundParameterValue => {
        const phaseOrdinal = phase.ordinal
        const roundOrdinal = round.ordinal
        const scoped = roundBindingFor(competition, parameter.name, phaseOrdinal, roundOrdinal)
        if (scoped) return { parameter, phaseOrdinal, roundOrdinal, value: scoped.boundValue, source: 'Round' }
        const unscoped = bindingFor(competition, parameter.name)
        if (unscoped)
          return { parameter, phaseOrdinal, roundOrdinal, value: unscoped.boundValue, source: 'Competition' }
        const fallback = defaultFor(parameter)
        if (fallback) return { parameter, phaseOrdinal, roundOrdinal, value: fallback, source: 'Default' }
        return { parameter, phaseOrdinal, roundOrdinal, value: null, source: 'Unset' }
      }),
    ),
  )
}

/** The draft key for one PerRound value: the parameter in one round. */
export function roundDraftKey(parameterName: string, phaseOrdinal: number, roundOrdinal: number): string {
  return `${phaseOrdinal}.${roundOrdinal}.${parameterName}`
}

/** A typed per-round draft that differs from the value the round uses now. */
export interface RoundChange {
  key: string
  param: ClassParameter
  phaseOrdinal: number
  roundOrdinal: number
  typed: string
}

/**
 * The per-round values the organiser has typed a different value for, keyed
 * by `roundDraftKey`. A round that shows no typed draft sends nothing, and
 * nor does a frozen one: its draft has no input left to show or clear it.
 */
export function changedRoundValues(competition: Competition, drafts: Record<string, string>): RoundChange[] {
  return roundParameterValues(competition).flatMap((row): RoundChange[] => {
    if (isRoundFrozen(competition, row.phaseOrdinal, row.roundOrdinal)) return []
    const key = roundDraftKey(row.parameter.name, row.phaseOrdinal, row.roundOrdinal)
    const current = row.value ? toTypedInput(row.value) : ''
    const typed = drafts[key] ?? current
    if (typed.trim() === '' || typed === current) return []
    return [{ key, param: row.parameter, phaseOrdinal: row.phaseOrdinal, roundOrdinal: row.roundOrdinal, typed }]
  })
}

/**
 * A round is frozen once any of its task-rounds has left `Drawn`: its
 * parameters are settled for every task that flies in it (the engine's
 * `roundFrozen` refusal). The page shows that round's value, with no input.
 */
export function isRoundFrozen(competition: Competition, phaseOrdinal: number, roundOrdinal: number): boolean {
  const round = competition.phases
    .find((phase) => phase.ordinal === phaseOrdinal)
    ?.rounds.find((round) => round.ordinal === roundOrdinal)
  return round ? round.taskRounds.some((taskRound) => taskRound.state !== 'Drawn') : false
}
