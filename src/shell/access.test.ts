import { describe, expect, it } from 'vitest'
import type { Person } from '../session/useSession'
import { areasFor, canScore, type CompetitionSummary } from './access'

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
const anyone = competition({ mode: 'AnyRegisteredPerson', capturers: [] })
const listsTama = competition({ mode: 'AllowList', capturers: [{ value: 'P-TAMA' }] })
const listsOthers = competition({ mode: 'AllowList', capturers: [{ value: 'p-aroha' }] })

describe('canScore, step by step as the engine decides (D10)', () => {
  it('lets an organiser score whatever the policy says', () => {
    for (const c of [unset, organisersOnly, anyone, listsOthers]) expect(canScore(pete, c)).toBe(true)
  })

  it('reserves scoring for organisers when no policy is set, or the policy says so', () => {
    expect(canScore(tama, unset)).toBe(false)
    expect(canScore(tama, organisersOnly)).toBe(false)
  })

  it('refuses an identity that is linked to no person', () => {
    expect(canScore(unlinked, anyone)).toBe(false)
  })

  it('admits any registered person under AnyRegisteredPerson', () => {
    expect(canScore(tama, anyone)).toBe(true)
  })

  it('admits exactly the people an allow-list names, whatever the case of their id', () => {
    expect(canScore(tama, listsTama)).toBe(true)
    expect(canScore(tama, listsOthers)).toBe(false)
  })
})

describe('areasFor', () => {
  it('gives an organiser every area', () => {
    expect(areasFor(pete, organisersOnly)).toEqual(['score', 'results', 'organise'])
  })

  it('gives everyone Results, and a scorer Score as well', () => {
    expect(areasFor(tama, organisersOnly)).toEqual(['results'])
    expect(areasFor(tama, anyone)).toEqual(['score', 'results'])
  })
})
