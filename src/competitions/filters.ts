// The competitions list's filters, applied in the client to the list
// GET /competitions already returned (the query takes no criteria; pure
// client, law 2). All comparisons use the engine's YYYY-MM-DD strings, which
// compare as calendar dates (src/competitions/dates.ts).

import type { CompetitionSummary } from '../shell/access'

/** What the list is filtered on; `''` means "don't care". */
export interface CompetitionFilters {
  /** Part of the location's name, ignoring case. */
  location: string
  /** The range's first day, or `''` when open. */
  from: string
  /** The range's last day, or `''` when open. */
  to: string
  /** The class exactly, or `''` for any. */
  className: string
}

export const NO_FILTERS: CompetitionFilters = {
  location: '',
  from: '',
  to: '',
  className: '',
}

export function filtersActive(filters: CompetitionFilters): boolean {
  return filters.location !== '' || filters.from !== '' || filters.to !== '' || filters.className !== ''
}

/**
 * The competitions matching the filters. The location matches part of the
 * name, ignoring case; the class matches exactly; the date range keeps a
 * competition whose days overlap the days asked for — it ran, runs or will
 * run sometime between From and To, so a competition spanning the whole range
 * is kept too.
 */
export function filterCompetitions(
  competitions: readonly CompetitionSummary[],
  filters: CompetitionFilters,
): CompetitionSummary[] {
  const location = filters.location.trim().toLowerCase()
  return competitions.filter((competition) => {
    if (location && !competition.location.toLowerCase().includes(location)) return false
    if (filters.className && competition.className !== filters.className) return false
    if (filters.from && competition.endDate < filters.from) return false
    if (filters.to && competition.startDate > filters.to) return false
    return true
  })
}

/**
 * Whether the competition is still open: not finalised. The engine's `state`
 * is a list label that stays `finalised` once a result is declared, even if a
 * task-round is reopened afterwards (CompetitionSummary.cs), so this narrows
 * the list and gates nothing.
 */
export function isOpen(competition: CompetitionSummary): boolean {
  return competition.state !== 'finalised'
}

/** The classes present in the list, alphabetically — no class is invented (law 4). */
export function classOptions(competitions: readonly CompetitionSummary[]): string[] {
  return [...new Set(competitions.map((competition) => competition.className))].sort((a, b) => a.localeCompare(b))
}
