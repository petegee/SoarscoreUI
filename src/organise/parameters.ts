// Class parameters the organiser must bind before flying
// (kanban/in-progress/class-parameters-and-instruments.md WI-2). Everything
// comes from the adopted class definition (law 4): the UI never names a class.

import type { Schema } from '../api/client'
import { isAccepted, livePhase } from './draw'

type Competition = Schema<'Competition'>
export type ClassParameter = Schema<'Parameter'>
export type MeasuredValue = Schema<'MeasuredValue'>

/** Parameters bound on the setup screens: everything but PerRound. */
export function setupParameters(competition: Competition): ClassParameter[] {
  return (competition.adoptedRules.definition.parameters ?? []).filter((p) => (p.boundAt ?? 'CompetitionSetup') !== 'PerRound')
}

/** PerRound parameters, noted as the day's running rather than bound here. */
export function perRoundParameters(competition: Competition): ClassParameter[] {
  return (competition.adoptedRules.definition.parameters ?? []).filter((p) => p.boundAt === 'PerRound')
}

/** The latest binding for a parameter, if any (bindings are append-only). */
export function bindingFor(competition: Competition, name: string): Schema<'ParameterBinding'> | undefined {
  const bindings = competition.parameterBindings ?? []
  for (let i = bindings.length - 1; i >= 0; i--) {
    if (bindings[i].parameterName === name && bindings[i].phaseOrdinal == null && bindings[i].roundOrdinal == null) {
      return bindings[i]
    }
  }
  return undefined
}

/** What the engine will use when nothing more specific is bound. */
export function defaultFor(param: ClassParameter): MeasuredValue | null {
  return param.defaultValue ?? null
}

/** A parameter's value as typed in its input. */
export function toTypedInput(value: MeasuredValue): string {
  if (value.kind === 'Flag') return value.flag ? 'yes' : 'no'
  return value.number == null ? '' : String(value.number)
}

/** A typed input as the engine takes it: a value, empty, or invalid. */
export function toMeasuredInput(param: ClassParameter, typed: string): MeasuredValue | undefined | 'invalid' {
  const kind = param.kind ?? 'Number'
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

export function formatDefault(value: MeasuredValue | null): string {
  if (!value) return ''
  return formatMeasured(value)
}

/** Setup-bound parameters lock once any draw is accepted. */
export function isParameterFrozen(competition: Competition, param: ClassParameter): boolean {
  if ((param.boundAt ?? 'CompetitionSetup') !== 'CompetitionSetup') return false
  const phase = livePhase(competition)
  return phase !== undefined && isAccepted(phase)
}

export function parameterLabel(param: ClassParameter): string {
  return param.unit ? `${param.name} (${param.unit})` : param.name
}
