// The dummy slots still to fly in a task-round (fill-open-dummy.md WI-2).
// No read says which slots are flown, so it is derived: a slot is flown when
// the group's score read has a `Valid` row with that label, as the engine's
// own `awaitingDummy` reckons it, so a dummy still missing values stays
// listed. Pure, no arithmetic on scores (law 3), and no gating on time or
// order (law 6).

import type { Schema } from '../api/client'

export interface DummyToFly {
  groupKey: string
  /** The group's ordinal, for "Group 2". */
  groupOrdinal: number
  label: string
  /** The drawn flyer; undefined for an Open dummy, whose flyer the CD names. */
  flyer: string | undefined
}

/** Each drawn group's unflown dummy slots, in draw order. */
export function dummiesToFly(groups: Schema<'Group'>[], scored: Schema<'GroupScoreView'>[]): DummyToFly[] {
  const flownIn = new Map(
    scored.map((s) => [
      s.groupRef.value ?? '',
      new Set(s.results.flatMap((r) => (r.label && r.state === 'Valid' ? [r.label] : []))),
    ]),
  )
  return groups.flatMap((g) => {
    const key = g.id.value ?? ''
    const flown = flownIn.get(key)
    return (g.dummies ?? [])
      .filter((d) => !flown?.has(d.label))
      .map((d) => ({ groupKey: key, groupOrdinal: g.ordinal, label: d.label, flyer: d.flyer?.value }))
  })
}
