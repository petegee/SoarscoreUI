// Pairwise co-occurrence, shared by the organiser's draw matrix and the
// competitor's My draw (competitor-draw-and-standings.md WI-2). The engine
// sends this shape on two reads: `/draw-matrix` `entries` (a
// `DrawMatrixEntryView`) and `/competition` `pairwiseCoOccurrence` (a
// `PairwiseCoOccurrenceEntry`). Both are an unordered pair of competitor ids
// and a count, so one lookup serves either. Nothing here computes a count:
// the engine's numbers are shown as they arrive (law 3).

import type { Schema } from '../api/client'

/** An engine count of how often two competitors share a group (a generated wire type). */
export type PairCoOccurrence = Schema<'PairwiseCoOccurrenceEntry'>

/** An unordered pair's key: the same whichever order its two ids arrive in. */
export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

/** Every pair's meeting count, keyed by `pairKey`. Missing pairs never met. */
export function meetingLookup(entries: readonly PairCoOccurrence[]): Map<string, number> {
  const lookup = new Map<string, number>()
  for (const entry of entries) {
    const a = entry.competitorA.value
    const b = entry.competitorB.value
    if (a === undefined || b === undefined || a === b) continue
    lookup.set(pairKey(a, b), entry.count)
  }
  return lookup
}
