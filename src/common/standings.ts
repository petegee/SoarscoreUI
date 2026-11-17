// The standings as rows (results-and-standings.md WI-4,
// WI-7, WI-9). Every place and score is the engine's: rows are ordered by the
// engine's placing (D3), a shared place is equal placings, and a declared
// result is set beside the derived one, never reconciled with it (D4).
// Nothing here computes a score (law 3; the lint rule in eslint.config.js
// holds this folder to it).

import type { Schema } from '../api/client'
import { formatScore } from '../shell/formatScore'
import { pickResult } from './resultMetrics'
import { groupOf } from './taskRounds'

type Score = Schema<'CompetitorFinalScoreView'>
type GroupScore = Schema<'GroupScoreView'>
type TaskRound = Schema<'TaskRound'>
type RosterEntry = Schema<'CompetitionRosterEntry'>
type Tie = Schema<'PendingTieBreakView'>
type Finalisation = Schema<'Finalisation'>
type TieBreakDirective = Schema<'TieBreakDirective'>

export interface StandingRow {
  competitorId: string
  pilot: string
  withdrawn: boolean
  /** "1", "=2" when shared, "DSQ", or "" with no result. */
  place: string
  /** Absent when the competitor has no result yet: no result is not zero. */
  score?: number
  disqualified: boolean
  /** The place the pilot shares while a tie waits to be settled. */
  tie?: Tie
  /** What was declared at finalisation, when it differs from now (or no declaration names the pilot). */
  declared?: { place: string; score?: number }
}

/** "Tama", from the roster. */
export function pilotName(entry: RosterEntry | undefined): string {
  return entry ? entry.name : 'Unknown competitor'
}

/** The latest competition-scope finalisation, if the competition has been finalised. */
export function latestFinalisation(finalisations: readonly Finalisation[] | undefined): Finalisation | undefined {
  // The engine takes MaxBy(At) (Competition.cs:2748), not the last array entry.
  let latest: Finalisation | undefined
  for (const f of finalisations ?? []) {
    if (f.scope === 'Competition' && (!latest || Date.parse(f.at) > Date.parse(latest.at))) latest = f
  }
  return latest
}

/**
 * Whether the engine would accept another declaration (close-re-finalise.md WI-1).
 * Its rule: a tie-break outcome strictly newer than the last competition-scope
 * finalisation. Both timestamps come from `/competition`; this is not score
 * arithmetic (law 3), and the engine still decides the declaration itself.
 */
export function canReFinalise(
  competition:
    | {
        finalisations?: readonly Finalisation[]
        tieBreakOutcomes?: readonly Schema<'TieBreakOutcome'>[]
      }
    | undefined,
): boolean {
  const last = latestFinalisation(competition?.finalisations)
  if (!last) return false
  const finalisedAt = Date.parse(last.at)
  return (competition?.tieBreakOutcomes ?? []).some((outcome) => Date.parse(outcome.at) > finalisedAt)
}

function order(a: number, b: number): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}

/** A place as people read it: "=2" when someone else has it too. */
function placeLabel(placing: number | null | undefined, everyPlacing: readonly (number | null)[]): string {
  if (placing === null || placing === undefined) return ''
  const shared = everyPlacing.filter((p) => p === placing).length > 1
  return shared ? `=${placing}` : String(placing)
}

/**
 * Every competitor on the roster, placed ones first in the engine's order,
 * then the disqualified, then those with no result yet; each group by
 * competitor number.
 */
export function standingRows(
  scores: readonly Score[],
  roster: readonly RosterEntry[],
  ties: readonly Tie[],
  finalisation: Finalisation | undefined,
): StandingRow[] {
  const byId = new Map(roster.map((entry) => [entry.competitorRef.value ?? '', entry]))
  const scoreOf = new Map(scores.map((s) => [s.competitorRef.value ?? '', s]))
  const tieOf = new Map(ties.flatMap((tie) => tie.competitorRefs.map((ref) => [ref.value ?? '', tie] as const)))
  const placings = scores.map((s) => (s.disqualified ? null : s.placing))
  const declaredOf = new Map((finalisation?.declaredResults ?? []).map((d) => [d.competitorRef.value ?? '', d]))
  // A disqualified competitor's declared placing reads 0 (integrators guide §7.4).
  const declaredPlacings = (finalisation?.declaredResults ?? []).map((d) => (d.placing === 0 ? null : d.placing))

  const ids = [...new Set([...roster.map((e) => e.competitorRef.value ?? ''), ...scoreOf.keys()])]
  const keyed = ids.map((id) => {
    const entry = byId.get(id)
    const score = scoreOf.get(id)
    const disqualified = score?.disqualified ?? false
    const place = disqualified ? 'DSQ' : placeLabel(score?.placing, placings)
    const row: StandingRow = {
      competitorId: id,
      pilot: pilotName(entry),
      withdrawn: entry?.withdrawn ?? false,
      place,
      score: score?.score,
      disqualified,
      tie: tieOf.get(id),
    }
    if (finalisation) {
      const declared = declaredOf.get(id)
      const declaredPlace = declared
        ? declared.placing === 0
          ? 'DSQ'
          : placeLabel(declared.placing, declaredPlacings)
        : ''
      if (declaredPlace !== place || declared?.aggregate !== score?.score) {
        row.declared = { place: declaredPlace, score: declared?.aggregate }
      }
    }
    // Section (placed, disqualified, no result yet), then the engine's placing, then competitor number.
    const section = score === undefined ? 2 : disqualified ? 1 : 0
    return { row, section, placing: score?.placing ?? 0, number: entry?.competitorNumber ?? 0 }
  })

  return keyed
    .sort((a, b) => order(a.section, b.section) || order(a.placing, b.placing) || order(a.number, b.number))
    .map(({ row }) => row)
}

/** One pilot's place in one task-round, as the standings' round columns show it. */
export type RoundScore =
  { state: 'score'; score: number } | { state: 'pending' } | { state: 'undrawn' } | { state: 'annulled' }

/**
 * A pilot's normalised score in one task-round: the engine's `rawScore` for
 * their counted result, which is after normalising within the group (the
 * detailed view's "Norm"). Read, never computed (law 3).
 */
export function roundScoreOf(
  taskRound: TaskRound,
  groupScores: readonly GroupScore[] | undefined,
  competitorId: string,
): RoundScore {
  const group = groupOf(taskRound, competitorId)
  if (!group) return { state: 'undrawn' }
  if (taskRound.state === 'Annulled') return { state: 'annulled' }
  const scored = groupScores?.find((g) => g.groupRef.value === group.id.value)
  const result = pickResult(scored?.results.filter((r) => r.competitorRef.value === competitorId))
  return result?.state === 'Valid' ? { state: 'score', score: result.rawScore } : { state: 'pending' }
}

/** Teams as the standings show them, with the declared result where it differs. */
export interface TeamRow {
  teamId: string
  name: string
  place: string
  total?: number
  /** Names of the members whose scores count, in the engine's order. */
  counting: string[]
  declared?: { place: string; score?: number }
}

type TeamStandings = Schema<'TeamStandingsView'>

/**
 * The derived team standings in the engine's placing order, or, when team
 * classification is off now but was declared, the declaration alone.
 */
export function teamRows(view: TeamStandings, roster: readonly RosterEntry[]): TeamRow[] {
  const byId = new Map(roster.map((entry) => [entry.competitorRef.value ?? '', entry]))
  const names = (refs: { competitorRef: Schema<'CompetitorId'> }[]) =>
    refs.map((c) => pilotName(byId.get(c.competitorRef.value ?? '')))
  const declared = view.declared ?? undefined
  const declaredPlacings = (declared ?? []).map((d) => d.placing)
  const declaredOf = new Map((declared ?? []).map((d) => [d.teamRef.value ?? '', d]))

  if (!view.derived) {
    return [...(declared ?? [])]
      .sort((a, b) => order(a.placing, b.placing))
      .map((d) => ({
        teamId: d.teamRef.value ?? '',
        name: d.name,
        place: placeLabel(d.placing, declaredPlacings),
        total: d.total,
        counting: names(d.contributors),
      }))
  }

  const placings = view.derived.standings.map((s) => s.placing)
  return [...view.derived.standings]
    .sort((a, b) => order(a.placing, b.placing))
    .map((standing) => {
      const id = standing.teamRef.value ?? ''
      const place = placeLabel(standing.placing, placings)
      const row: TeamRow = {
        teamId: id,
        name: standing.name,
        place,
        total: standing.total,
        counting: names(standing.contributors),
      }
      if (declared) {
        const d = declaredOf.get(id)
        const declaredPlace = d ? placeLabel(d.placing, declaredPlacings) : ''
        if (declaredPlace !== place || d?.total !== standing.total) {
          row.declared = { place: declaredPlace, score: d?.total }
        }
      }
      return row
    })
}

/** What settles a pending tie, in words: "a fly-off". */
export function settledBy(directive: TieBreakDirective): string {
  switch (directive.$kind) {
    case 'tiebreakFlyoff':
      return 'a fly-off'
    case 'additionalFullRound':
      return 'an extra round'
    case 'classificationRounds':
      return 'classification rounds'
    case 'undefinedRequiresRuling':
      return "the organiser's ruling"
    case 'qualifyingPosition':
      return 'the qualifying places'
    case 'bestDroppedScore':
      return 'the best dropped score'
    // Equal places leave nothing pending to settle; the generated schema
    // leaves $kind optional.
    case 'equalPlaces':
    case undefined:
    default:
      return 'the organiser'
  }
}

/** A declared result in words: "Declared =2 with 1979.19", or that none was declared. */
export function declaredText(declared: { place: string; score?: number }): string {
  if (declared.score === undefined) return 'Not in the declared results'
  return declared.place
    ? `Declared ${declared.place} with ${formatScore(declared.score)}`
    : `Declared with ${formatScore(declared.score)}`
}
