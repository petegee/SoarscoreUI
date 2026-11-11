// Reading a competition's bound class parameters (class-parameters-and-instruments.md
// WI-2; shared with the competitor's task summary, competitor-shell.md WI-8).
// Everything comes from the adopted class definition (law 4): the UI never
// names a class.
//
// The binding lookups live here rather than in `src/organise/parameters.ts`
// so the common task summary never imports the lazy `organise/` chunk.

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

/** A resolved `NumberOrParam`: the number, and the class parameter it was bound to, if any. */
export interface ResolvedNumber {
  number: number
  /** The class's own parameter, where the value was bound to one (for its label, law 4). */
  parameter?: ClassParameter
}

/** A `NumberOrParam` on the wire is a number or `{"param":"name"}` (ParameterReferenceConverters.cs). */
function paramName(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const param = (value as { param?: unknown }).param
  return typeof param === 'string' ? param : undefined
}

/**
 * A task's timing value resolved for one round: a literal as it stands; a
 * `{"param":"name"}` reference in the order the engine uses — a round-scoped
 * binding, else the competition's unscoped binding, else the class default
 * (`src/organise/parameters.ts` `roundParameterValues`).
 *
 * `undefined` when nothing gives it a number, which an unbound parameter
 * honestly does not. `ref` names the round (phase 0-based, round 1-based, as
 * `TaskRoundRef`). The value's unit is the class's own; working time is the
 * engine's seconds (Competition.cs `OpenEntry`).
 */
export function resolveNumberOrParam(
  competition: Competition,
  ref: { phaseOrdinal: number; roundOrdinal: number },
  value: unknown,
): ResolvedNumber | undefined {
  if (typeof value === 'number') return { number: value }
  const name = paramName(value)
  if (name === undefined) return undefined
  const parameter = classParameters(competition).find((p) => p.name === name)
  const binding =
    roundBindingFor(competition, name, ref.phaseOrdinal, ref.roundOrdinal) ?? bindingFor(competition, name)
  const bound = binding?.boundValue
  if (bound?.kind === 'Number' && bound.number != null) return { number: bound.number, parameter }
  const fallback = parameter ? defaultFor(parameter) : null
  if (fallback?.kind === 'Number' && fallback.number != null) return { number: fallback.number, parameter }
  return undefined
}
