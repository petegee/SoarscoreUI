// Grouping a task-round's results for the screen, as pure functions
// (director-shell-run-the-day.md WI-10). Kept out of GroupResults.tsx so that
// file exports only components (React Fast Refresh). Never sorted by score:
// that would be a placing the engine didn't give (law 3).

import type { Schema } from '../api/client'

type GroupScore = Schema<'GroupScoreView'>

export interface GroupToShow {
  key: string
  title: string
  /** The drawn pilots, in draw order. */
  members: string[]
  scores: GroupScore | undefined
}

/** The drawn groups in order, each with its scores, then any group the engine scored that the draw doesn't list. */
export function groupsInDrawOrder(groups: Schema<'Group'>[], scored: GroupScore[]): GroupToShow[] {
  const scoresOf = new Map(scored.map((g) => [g.groupRef.value ?? '', g]))
  const drawnIds = new Set(groups.map((g) => g.id.value ?? ''))
  return [
    ...groups.map((g) => ({
      key: g.id.value ?? '',
      title: `Group ${g.ordinal}`,
      members: g.competitorRefs.map((ref) => ref.value ?? ''),
      scores: scoresOf.get(g.id.value ?? ''),
    })),
    ...scored
      .filter((g) => !drawnIds.has(g.groupRef.value ?? ''))
      .map((g) => ({ key: g.groupRef.value ?? '', title: 'Another group', members: [], scores: g })),
  ]
}
