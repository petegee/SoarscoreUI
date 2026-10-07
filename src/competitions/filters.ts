// The competitions list's filters, applied in the client to the list
// GET /competitions already returned (the query takes no criteria; pure
// client, law 2). All comparisons use the engine's YYYY-MM-DD strings, which
// compare as calendar dates (src/competitions/dates.ts).

import type { CompetitionSummary } from '../shell/access'

/** What the list is filtered on; `''` (and `false`) means "don't care". */
export interface CompetitionFilters {
  /** Part of the location's name, ignoring case. */
  location: string
  /** The range's first day, or `''` when open. */
  from: string
  /** The range's last day, or `''` when open. */
  to: string
  /** The class exactly, or `''` for any. */
  className: string
  /** Only the competitions this person organised. */
  organisedByMe: boolean
}

export const NO_FILTERS: CompetitionFilters = {
  location: '',
  from: '',
  to: '',
  className: '',
  organisedByMe: false,
}

export function filtersActive(filters: CompetitionFilters): boolean {
  return (
    filters.location !== '' ||
    filters.from !== '' ||
    filters.to !== '' ||
    filters.className !== '' ||
    filters.organisedByMe
  )
}

/**
 * The competitions matching the filters. The location matches part of the
 * name, ignoring case; the class matches exactly; the date range keeps a
 * competition whose days overlap the days asked for — it ran, runs or will
 * run sometime between From and To, so a competition spanning the whole range
 * is kept too. `organisedByMe` keeps only the competitions the engine says
 * this person organised (`organiserRef`); it needs the person's id, and keeps
 * nothing when the id isn't known.
 */
export function filterCompetitions(
  competitions: readonly CompetitionSummary[],
  filters: CompetitionFilters,
  organiserId?: string,
): CompetitionSummary[] {
  const location = filters.location.trim().toLowerCase()
  return competitions.filter((competition) => {
    if (location && !competition.location.toLowerCase().includes(location)) return false
    if (filters.className && competition.className !== filters.className) return false
    if (filters.from && competition.endDate < filters.from) return false
    if (filters.to && competition.startDate > filters.to) return false
    if (filters.organisedByMe) {
      // An unknown person keeps nothing: "mine" is a claim the id must meet.
      const id = organiserId?.toLowerCase()
      if (id === undefined || competition.organiserRef?.value?.toLowerCase() !== id) return false
    }
    return true
  })
}

/** The classes present in the list, alphabetically — no class is invented (law 4). */
export function classOptions(competitions: readonly CompetitionSummary[]): string[] {
  return [...new Set(competitions.map((competition) => competition.className))].sort((a, b) =>
    a.localeCompare(b),
  )
}
