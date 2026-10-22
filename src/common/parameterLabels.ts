// How a class parameter is named to people, shared by Organise and Results
// (class-parameters-and-instruments.md WI-2; engineering-rigour.md WI-3).
// Display-only: binding still sends the parameter's name.

import type { Schema } from '../api/client'

// Label and Description on Parameter (ClassDefinition.cs) are display-only:
// Label names the control, Description explains it. Scoring, validation,
// hashing and BindParameter never interpret them.
export type ClassParameter = Schema<'Parameter'>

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
