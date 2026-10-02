// Who may use which area (docs/architecture.md §4 and §6;
// kanban/in-progress/app-shell-and-navigation.md WI-1). These rules decide
// only what to show. The engine authorises every call, and its refusal is
// final.

import type { Schema } from '../api/client'
import type { Person } from '../session/useSession'

export type CompetitionSummary = Schema<'CompetitionSummary'>

export type Area = 'score' | 'results' | 'organise'

export const AREA_LABEL: Record<Area, string> = {
  score: 'Score',
  results: 'Results',
  organise: 'Organise',
}

export function isOrganiser(person: Person): boolean {
  return person.roles.includes('Organiser')
}

/**
 * Whether the competition's capture policy admits the person to enter scores.
 * It mirrors the engine's rule (D10,
 * SoarScore2/src/Soarscore.Application/Auth/Policies/CapturePolicyPolicy.cs),
 * step for step and in the engine's order.
 */
export function canScore(person: Person, competition: CompetitionSummary): boolean {
  if (isOrganiser(person)) return true
  const policy = competition.capturePolicy
  if (!policy || policy.mode === 'OrganisersOnly') return false
  const personId = person.personId?.value?.toLowerCase()
  if (!personId) return false
  if (policy.mode === 'AnyRegisteredPerson') return true
  return policy.capturers.some((capturer) => capturer.value?.toLowerCase() === personId)
}

/** Why the capture policy keeps the person from scoring, in a person's words. */
export function scoringRefusal(person: Person, competition: CompetitionSummary): string {
  const policy = competition.capturePolicy
  if (!policy || policy.mode === 'OrganisersOnly') {
    return 'Only organisers can enter scores for this competition.'
  }
  if (!person.personId) return "Your sign-in isn't linked to a person in SoarScore yet."
  return 'Only the people an organiser has listed can enter scores for this competition.'
}

/** The areas of a competition the person may use, in the order they are shown. */
export function areasFor(person: Person, competition: CompetitionSummary): Area[] {
  const areas: Area[] = []
  if (canScore(person, competition)) areas.push('score')
  areas.push('results')
  if (isOrganiser(person)) areas.push('organise')
  return areas
}
