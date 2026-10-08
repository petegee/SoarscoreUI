import type { Schema } from '../api/client'
import type { Area } from '../shell/access'

type CompetitionSummary = Schema<'CompetitionSummary'>
type ClassDefinitionSummary = Schema<'ClassDefinitionSummary'>

// The engine's `state` is a list-view label, not a lifecycle
// (CompetitionSummary.cs: "created" | "drawn" | "accepted" | "finalised").
// It is shown, never gated on. An unknown label shows as the engine wrote it.
const STATE_LABEL: Record<string, string> = {
  created: 'Being set up',
  drawn: 'Draw proposed',
  accepted: 'Draw accepted',
  finalised: 'Finalised',
}

export function stateLabel(state: string): string {
  return STATE_LABEL[state] ?? state
}

/** Each area's route under a competition. */
export const AREA_PATH = {
  score: '/competitions/$competitionId/score',
  results: '/competitions/$competitionId/results',
  organise: '/competitions/$competitionId/organise',
} as const satisfies Record<Area, string>

/**
 * The class as a competition heading shows it: the FAI designation first
 * (F5J and so on), then the class name — `F5J · RC Electric Powered Thermal
 * Duration Gliders`. The summary carries only the name and the content hash,
 * so the designation is looked up by hash in the class definitions. Without
 * a match (still loading, failed to load, retired) the name alone is shown;
 * display only, never branched on (law 4).
 */
export function competitionClassLabel(
  competition: Pick<CompetitionSummary, 'className' | 'classContentHash'>,
  definitions?: readonly Pick<ClassDefinitionSummary, 'contentHash' | 'faiDesignation'>[],
): string {
  const designation = definitions
    ?.find((definition) => definition.contentHash === competition.classContentHash)
    ?.faiDesignation?.trim()
  if (!designation) return competition.className
  if (competition.className === designation) return competition.className
  if (
    competition.className.startsWith(`${designation} · `) ||
    competition.className.startsWith(`${designation} `)
  ) {
    return competition.className
  }
  return `${designation} · ${competition.className}`
}

/**
 * The label for one class in the competitions filter: the designation first
 * where a definition with that name carries one. The filter value stays the
 * class name, so filtering is unchanged.
 */
export function classFilterLabel(
  className: string,
  definitions?: readonly Pick<ClassDefinitionSummary, 'name' | 'faiDesignation'>[],
): string {
  const designation = definitions?.find((definition) => definition.name === className)?.faiDesignation?.trim()
  if (!designation) return className
  if (className === designation) return className
  if (className.startsWith(`${designation} · `) || className.startsWith(`${designation} `)) return className
  return `${designation} · ${className}`
}
