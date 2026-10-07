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
