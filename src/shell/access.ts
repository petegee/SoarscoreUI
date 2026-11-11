// Who may use which area (docs/architecture.md §4 and §6;
// app-shell-and-navigation.md WI-1). These rules decide
// only what to show. The engine authorises every call, and its refusal is
// final.

import type { Schema } from '../api/client'
import type { Person } from '../session/useSession'

export type CompetitionSummary = Schema<'CompetitionSummary'>
export type CompetitionRecord = Schema<'Competition'>
export type CompetitorEntry = Schema<'Competitor'>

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
 *
 * The summary carries no competitor list, so the competitor modes
 * (`CompetitorsOnly`, `OwnEntryOnly`) admit optimistically here: anyone
 * linked to a person sees Score, and the area gate (`canScoreRecord`, with
 * the full record) plus the engine refuse honestly. See
 * capture-policy-modes.md WI-1.
 */
export function canScore(person: Person, competition: CompetitionSummary): boolean {
  if (isOrganiser(person)) return true
  const policy = competition.capturePolicy
  if (!policy || policy.mode === 'OrganisersOnly') return false
  const personId = person.personId?.value?.toLowerCase()
  if (!personId) return false
  if (policy.mode === 'AnyRegisteredPerson') return true
  if (policy.mode === 'CompetitorsOnly' || policy.mode === 'OwnEntryOnly') return true
  return policy.capturers.some((capturer) => capturer.value?.toLowerCase() === personId)
}

/**
 * The person's competitor entry in the competition, if they hold one. At
 * most one: a person registers once per competition, withdrawn or not
 * (engine Decision 3).
 */
export function competitorEntry(person: Person, competition: CompetitionRecord): CompetitorEntry | undefined {
  const personId = person.personId?.value?.toLowerCase()
  if (!personId) return undefined
  return (competition.competitors ?? []).find((entry) => entry.personRef.value?.toLowerCase() === personId)
}

/** Whether the person's competitor entry is live: held and not withdrawn. */
export function isLiveCompetitor(person: Person, competition: CompetitionRecord): boolean {
  const entry = competitorEntry(person, competition)
  return entry !== undefined && entry.withdrawnAt == null
}

/**
 * Whether the person may use the Score area, checked against the full
 * competition record. The competitor modes share one area gate — a live
 * competitor: `OwnEntryOnly`'s entry binding is per entry, enforced by the
 * engine on every command and by the score screens per page.
 */
export function canScoreRecord(person: Person, competition: CompetitionRecord): boolean {
  if (isOrganiser(person)) return true
  const policy = competition.capturePolicy
  if (!policy || policy.mode === 'OrganisersOnly') return false
  const personId = person.personId?.value?.toLowerCase()
  if (!personId) return false
  if (policy.mode === 'AnyRegisteredPerson') return true
  if (policy.mode === 'CompetitorsOnly' || policy.mode === 'OwnEntryOnly') {
    return isLiveCompetitor(person, competition)
  }
  return policy.capturers.some((capturer) => capturer.value?.toLowerCase() === personId)
}

/** Why the capture policy keeps the person from scoring, in a person's words. */
export function scoringRefusal(person: Person, competition: CompetitionSummary): string {
  const policy = competition.capturePolicy
  if (!policy || policy.mode === 'OrganisersOnly') {
    return 'Only organisers can enter scores for this competition.'
  }
  if (!person.personId) return "Your sign-in isn't linked to a person in SoarScore yet."
  if (policy.mode === 'CompetitorsOnly' || policy.mode === 'OwnEntryOnly') {
    return 'Only competitors entered in this competition can enter scores for it.'
  }
  return 'Only the people an organiser has listed can enter scores for this competition.'
}

/** Why a withdrawn competitor is kept from scoring, in a person's words. */
export function withdrawnRefusal(): string {
  return "You have withdrawn from this competition, so you can't enter scores for it."
}

/**
 * Whether the person may enter their **own** scores here: a live competitor the
 * policy admits. Organisers included, because an organiser who is also entered
 * scores their own entries like anyone else; a live competitor under a policy
 * that does not admit them (organisers only) is refused. Checked against the
 * full record, since it needs the competitor list.
 *
 * `ownFirst` is this minus the organiser: the competitor frame and the landing
 * key off `ownFirst`, so an organiser keeps the organiser frame
 * (`competitor-shell.md` WI-1).
 */
export function canEnterOwnScores(person: Person, competition: CompetitionRecord): boolean {
  return isLiveCompetitor(person, competition) && canScoreRecord(person, competition)
}

/** Whether the person gets the competitor frame and the landing goes to their own entries. */
export function ownFirst(person: Person, competition: CompetitionRecord): boolean {
  return !isOrganiser(person) && canEnterOwnScores(person, competition)
}

/**
 * Whether the person may score **another** pilot here: the policy admits others
 * (`AnyRegisteredPerson`, `CompetitorsOnly`, an allow-list naming them), or the
 * person is an organiser (who always passes). Under `OwnEntryOnly` a
 * non-organiser may not, so the entries list shows no "score another pilot"
 * link. Shows a link only; the engine still authorises every command
 * (`competitor-shell.md` WI-1).
 */
export function canScoreOthers(person: Person, competition: CompetitionRecord): boolean {
  if (isOrganiser(person)) return true
  const mode = competition.capturePolicy?.mode
  return (
    canScoreRecord(person, competition) &&
    (mode === 'AnyRegisteredPerson' || mode === 'CompetitorsOnly' || mode === 'AllowList')
  )
}

/** The areas of a competition the person may use, in the order they are shown. */
export function areasFor(person: Person, competition: CompetitionSummary): Area[] {
  const areas: Area[] = []
  if (canScore(person, competition)) areas.push('score')
  areas.push('results')
  if (isOrganiser(person)) areas.push('organise')
  return areas
}
