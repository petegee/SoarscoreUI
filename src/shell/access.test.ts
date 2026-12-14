import { describe, expect, it } from 'vitest'
import type { Person } from '../session/useSession'
import {
  areasFor,
  canEnterOwnScores,
  canScore,
  canScoreOthers,
  canScoreRecord,
  competitorEntry,
  isLiveCompetitor,
  ownFirst,
  scoringRefusal,
  withdrawnRefusal,
  type CompetitionRecord,
  type CompetitionSummary,
} from './access'

const tama: Person = {
  isAuthenticated: true,
  personId: { value: 'p-tama' },
  roles: ['Competitor'],
  name: 'Tama',
}
const pete: Person = { ...tama, personId: { value: 'p-pete' }, roles: ['Organiser'], name: 'Pete' }
const unlinked: Person = { ...tama, personId: null }

function competition(capturePolicy: CompetitionSummary['capturePolicy']): CompetitionSummary {
  return {
    id: { value: 'c-1' },
    name: 'Taupō Cup',
    location: 'Taupō',
    startDate: '2026-10-03',
    endDate: '2026-10-04',
    className: 'F5J',
    classContentHash: 'hash',
    state: 'accepted',
    capturePolicy,
    organiserRef: null,
  }
}

const unset = competition(null)
const organisersOnly = competition({ mode: 'OrganisersOnly', capturers: [] })
/** The mode the engine removed: the gate falls through and admits no one but an organiser. */
const storedRemoved = competition({ mode: 'AnyRegisteredPerson' as never, capturers: [] })
const listsTama = competition({ mode: 'AllowList', capturers: [{ value: 'P-TAMA' }] })
const listsOthers = competition({ mode: 'AllowList', capturers: [{ value: 'p-aroha' }] })
const competitorsOnly = competition({ mode: 'CompetitorsOnly', capturers: [] })
const ownEntryOnly = competition({ mode: 'OwnEntryOnly', capturers: [] })

/** A full record with the given policy and competitor entries. */
function record(
  capturePolicy: CompetitionSummary['capturePolicy'],
  competitors: { personId: string; withdrawnAt?: string | null }[] = [],
): CompetitionRecord {
  return {
    capturePolicy,
    competitors: competitors.map((c, i) => ({
      id: { value: `k-${i}` },
      personRef: { value: c.personId },
      competitorNumber: i + 1,
      registeredAt: '2026-10-01T00:00:00Z',
      withdrawnAt: c.withdrawnAt ?? null,
    })),
  } as CompetitionRecord
}

describe('canScore, step by step as the engine decides (D10)', () => {
  it('lets an organiser score whatever the policy says', () => {
    for (const c of [unset, organisersOnly, competitorsOnly, listsOthers]) expect(canScore(pete, c)).toBe(true)
  })

  it('reserves scoring for organisers when no policy is set, or the policy says so', () => {
    expect(canScore(tama, unset)).toBe(false)
    expect(canScore(tama, organisersOnly)).toBe(false)
  })

  it('refuses an identity that is linked to no person', () => {
    expect(canScore(unlinked, competitorsOnly)).toBe(false)
  })

  it('refuses a competition stored with the removed mode, for anyone but an organiser', () => {
    expect(canScore(tama, storedRemoved)).toBe(false)
    expect(canScore(pete, storedRemoved)).toBe(true)
  })

  it('admits exactly the people an allow-list names, whatever the case of their id', () => {
    expect(canScore(tama, listsTama)).toBe(true)
    expect(canScore(tama, listsOthers)).toBe(false)
  })

  it('admits linked people optimistically under the competitor modes: the list carries no field', () => {
    for (const c of [competitorsOnly, ownEntryOnly]) {
      expect(canScore(tama, c)).toBe(true)
      expect(canScore(pete, c)).toBe(true)
      expect(canScore(unlinked, c)).toBe(false)
    }
  })
})

describe('canScoreRecord, precisely against the full record', () => {
  const field = record({ mode: 'CompetitorsOnly', capturers: [] }, [{ personId: 'p-tama' }])
  const ownField = record({ mode: 'OwnEntryOnly', capturers: [] }, [{ personId: 'p-tama' }])
  const withdrawn = record({ mode: 'CompetitorsOnly', capturers: [] }, [
    { personId: 'p-tama', withdrawnAt: '2026-10-03T01:00:00Z' },
  ])

  it('lets an organiser score whatever the policy says', () => {
    for (const c of [field, ownField, withdrawn]) expect(canScoreRecord(pete, c)).toBe(true)
  })

  it('admits a live competitor under both competitor modes, whatever the case of their id', () => {
    const upper = record({ mode: 'OwnEntryOnly', capturers: [] }, [{ personId: 'P-TAMA' }])
    expect(canScoreRecord(tama, field)).toBe(true)
    expect(canScoreRecord(tama, ownField)).toBe(true)
    expect(canScoreRecord(tama, upper)).toBe(true)
  })

  it('keeps out non-competitors, withdrawn competitors and unlinked identities', () => {
    expect(canScoreRecord(tama, record({ mode: 'CompetitorsOnly', capturers: [] }, [{ personId: 'p-aroha' }]))).toBe(
      false,
    )
    expect(canScoreRecord(tama, withdrawn)).toBe(false)
    expect(canScoreRecord(tama, record({ mode: 'OwnEntryOnly', capturers: [] }, []))).toBe(false)
    expect(canScoreRecord(unlinked, field)).toBe(false)
  })

  it('still follows the old modes step for step', () => {
    expect(canScoreRecord(tama, record(null))).toBe(false)
    expect(canScoreRecord(tama, record({ mode: 'OrganisersOnly', capturers: [] }))).toBe(false)
    // A competition stored with the removed mode falls through to the
    // allow-list check, so it admits no one but an organiser.
    expect(canScoreRecord(tama, record({ mode: 'AnyRegisteredPerson' as never, capturers: [] }))).toBe(false)
    expect(canScoreRecord(tama, record({ mode: 'AllowList', capturers: [{ value: 'p-tama' }] }))).toBe(true)
    expect(canScoreRecord(tama, record({ mode: 'AllowList', capturers: [{ value: 'p-aroha' }] }))).toBe(false)
  })
})

describe('competitorEntry and isLiveCompetitor', () => {
  it('finds the holding, live or withdrawn, whatever the case of the id', () => {
    const c = record({ mode: 'CompetitorsOnly', capturers: [] }, [
      { personId: 'P-TAMA', withdrawnAt: '2026-10-03T01:00:00Z' },
    ])
    expect(competitorEntry(tama, c)?.id.value).toBe('k-0')
    expect(isLiveCompetitor(tama, c)).toBe(false)
    expect(competitorEntry(unlinked, c)).toBeUndefined()
  })

  it('reports a live holding as live', () => {
    const c = record({ mode: 'OwnEntryOnly', capturers: [] }, [{ personId: 'p-tama' }])
    expect(isLiveCompetitor(tama, c)).toBe(true)
    expect(isLiveCompetitor(pete, c)).toBe(false)
  })
})

describe('scoringRefusal', () => {
  it('names the competitors-only gate under both competitor modes', () => {
    expect(scoringRefusal(tama, competitorsOnly)).toBe(
      'Only competitors entered in this competition can enter scores for it.',
    )
    expect(scoringRefusal(tama, ownEntryOnly)).toBe(
      'Only competitors entered in this competition can enter scores for it.',
    )
  })

  it('keeps the old refusals, and names withdrawal on its own', () => {
    expect(scoringRefusal(tama, organisersOnly)).toBe('Only organisers can enter scores for this competition.')
    expect(scoringRefusal(tama, listsOthers)).toBe(
      'Only the people an organiser has listed can enter scores for this competition.',
    )
    expect(withdrawnRefusal()).toBe("You have withdrawn from this competition, so you can't enter scores for it.")
  })
})

describe('areasFor', () => {
  it('gives an organiser every area', () => {
    expect(areasFor(pete, organisersOnly)).toEqual(['score', 'results', 'organise'])
  })

  it('gives everyone Results, and a scorer Score as well', () => {
    expect(areasFor(tama, organisersOnly)).toEqual(['results'])
    expect(areasFor(tama, listsTama)).toEqual(['score', 'results'])
  })
})

describe('canEnterOwnScores, ownFirst and canScoreOthers (competitor-shell.md WI-1)', () => {
  const competitionRecord = record({ mode: 'CompetitorsOnly', capturers: [] }, [{ personId: 'p-tama' }])
  const ownRecord = record({ mode: 'OwnEntryOnly', capturers: [] }, [{ personId: 'p-tama' }])
  const allowTamaNoEntry = record({ mode: 'AllowList', capturers: [{ value: 'p-tama' }] })
  const allowTamaRecord = record({ mode: 'AllowList', capturers: [{ value: 'p-tama' }] }, [{ personId: 'p-tama' }])
  const allowOtherRecord = record({ mode: 'AllowList', capturers: [{ value: 'p-aroha' }] })
  const organisersOnlyRecord = record({ mode: 'OrganisersOnly', capturers: [] })
  const unsetRecord = record(null)
  const withdrawnRecord = record({ mode: 'CompetitorsOnly', capturers: [] }, [
    { personId: 'p-tama', withdrawnAt: '2026-10-03T01:00:00Z' },
  ])
  const peteCompetes = record({ mode: 'CompetitorsOnly', capturers: [] }, [
    { personId: 'p-tama' },
    { personId: 'p-pete' },
  ])

  it('admits a live competitor the policy admits, under each competitor mode', () => {
    for (const c of [competitionRecord, ownRecord, allowTamaRecord]) {
      expect(canEnterOwnScores(tama, c)).toBe(true)
    }
  })

  it('keeps out a non-entered person, a withdrawn competitor and a policy that refuses', () => {
    expect(canEnterOwnScores(tama, allowTamaNoEntry)).toBe(false) // no competitor entry
    expect(canEnterOwnScores(tama, allowOtherRecord)).toBe(false)
    expect(canEnterOwnScores(tama, withdrawnRecord)).toBe(false)
    expect(canEnterOwnScores(tama, organisersOnlyRecord)).toBe(false)
    expect(canEnterOwnScores(tama, unsetRecord)).toBe(false)
  })

  it('gives an organiser who also competes their own entries, but not own-first', () => {
    expect(canEnterOwnScores(pete, peteCompetes)).toBe(true)
    expect(ownFirst(pete, peteCompetes)).toBe(false)
    // The competitor in the same competition is own-first.
    expect(ownFirst(tama, peteCompetes)).toBe(true)
  })

  it('is own-first only for a non-organiser live competitor the policy admits', () => {
    expect(ownFirst(tama, competitionRecord)).toBe(true)
    expect(ownFirst(tama, ownRecord)).toBe(true)
    expect(ownFirst(tama, allowTamaNoEntry)).toBe(false)
    expect(ownFirst(pete, competitionRecord)).toBe(false) // an organiser never gets the competitor frame
  })

  it('shows "score another pilot" where the mode admits others, never under OwnEntryOnly', () => {
    for (const c of [competitionRecord, allowTamaNoEntry, allowTamaRecord]) expect(canScoreOthers(tama, c)).toBe(true)
    expect(canScoreOthers(tama, ownRecord)).toBe(false)
    expect(canScoreOthers(tama, allowOtherRecord)).toBe(false)
    expect(canScoreOthers(tama, organisersOnlyRecord)).toBe(false)
    // The removed mode is not in the set that admits others.
    expect(canScoreOthers(tama, record({ mode: 'AnyRegisteredPerson' as never, capturers: [] }))).toBe(false)
  })

  it('always lets an organiser score another pilot', () => {
    for (const c of [competitionRecord, ownRecord, allowTamaNoEntry, organisersOnlyRecord, unsetRecord]) {
      expect(canScoreOthers(pete, c)).toBe(true)
    }
  })
})
