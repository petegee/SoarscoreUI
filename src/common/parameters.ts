// Reading a competition's bound class parameters
// (class-parameters-and-instruments.md WI-2). Everything comes from the adopted
// class definition (law 4): the UI never names a class.
//
// The binding lookups are shared here so an area can read a binding without
// importing the lazy `organise/` chunk.

import type { Schema } from '../api/client'
import type { ClassParameter } from './parameterLabels'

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

/** The class's parameters this competition adopted. */
export function classParameters(competition: Competition): ClassParameter[] {
  return competition.adoptedRules.definition.parameters ?? []
}
