// Class parameters the organiser must bind before flying
// (kanban/in-progress/class-parameters-and-instruments.md WI-2). Everything
// comes from the adopted class definition (law 4): the UI never names a class.

import type { Schema } from '../api/client'
import { isAccepted } from './draw'

type Competition = Schema<'Competition'>
// Label and Description on Parameter (ClassDefinition.cs) are display-only:
// Label names the control, Description explains it. Scoring, validation,
// hashing and BindParameter never interpret them.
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
 * The caption for a parameter at competition setup: the class author's
 * Label where it says something (whitespace-only counts as absent), else
 * the parameter name, which is never shown as the primary caption but stays
 * the stable id binding works against. Display-only: binding still sends
 * parameterName.
 */
export function parameterLabel(param: ClassParameter): string {
  const label = param.label?.trim()
  return label ? label : param.name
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

/**
 * Engine details name parameters by slug (`parameter 'groupSize' has no
 * value`). Swap in the class author's label where one is known, so
 * organiser-facing notices read the way the setup screen does. Unknown slugs
 * — and labels that would break the engine's quoting — pass through
 * untouched. Display-only; never branched on.
 */
export function withParameterLabels(
  text: string | undefined,
  params: readonly ClassParameter[] | undefined,
): string | undefined {
  if (!text || !params) return text
  const byName = new Map(params.map((p) => [p.name, parameterLabel(p)]))
  return text.replace(/parameter '([^']+)'/g, (match, slug: string) => {
    const label = byName.get(slug)
    return label && label !== slug && !label.includes("'") ? `parameter '${label}'` : match
  })
}
