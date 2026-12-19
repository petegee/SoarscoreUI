import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { dummiesToFly } from './dummies'

const group = (id: string, ordinal: number, dummies?: Schema<'DummySlot'>[]): Schema<'Group'> => ({
  id: { value: id },
  ordinal,
  competitorRefs: [],
  dummies,
})

const result = (label?: string, state: Schema<'TaskResultState'> = 'Valid'): Schema<'CompetitorTaskResultView'> => ({
  competitorRef: { value: 'c1' },
  role: 'Original',
  state,
  rawScore: 0,
  preNormalisationScore: 0,
  awaitingCapture: [],
  flights: [],
  warnings: [],
  label,
  referenceOnly: false,
})

const scores = (id: string, ...results: Schema<'CompetitorTaskResultView'>[]): Schema<'GroupScoreView'> => ({
  groupRef: { value: id },
  results,
  winnerRef: null,
  validCount: 0,
  isAnnulled: false,
  awaitingDummy: false,
})

describe('dummiesToFly', () => {
  it('lists an Open dummy with no flyer and a Drawn dummy with its flyer', () => {
    const groups = [
      group('g1', 1, [{ label: 'Dummy 1' }]),
      group('g2', 2, [{ label: 'Dummy 2', flyer: { value: 'c9' } }]),
    ]
    expect(dummiesToFly(groups, [])).toEqual([
      { groupKey: 'g1', groupOrdinal: 1, label: 'Dummy 1', flyer: undefined },
      { groupKey: 'g2', groupOrdinal: 2, label: 'Dummy 2', flyer: 'c9' },
    ])
  })

  it('drops a slot once the group has a score row with its label', () => {
    const groups = [group('g1', 1, [{ label: 'Dummy 1' }, { label: 'Dummy 2' }])]
    expect(dummiesToFly(groups, [scores('g1', result(), result('Dummy 1'))]).map((d) => d.label)).toEqual(['Dummy 2'])
  })

  it('keeps a dummy listed while its flight is still missing values', () => {
    const groups = [group('g1', 1, [{ label: 'Dummy 1' }])]
    expect(dummiesToFly(groups, [scores('g1', result('Dummy 1', 'NoResult'))]).map((d) => d.label)).toEqual(['Dummy 1'])
  })

  it("does not take another group's flown label for this group's", () => {
    const groups = [group('g1', 1, [{ label: 'Dummy 1' }]), group('g2', 2, [{ label: 'Dummy 1' }])]
    expect(dummiesToFly(groups, [scores('g1', result('Dummy 1'))]).map((d) => d.groupKey)).toEqual(['g2'])
  })

  it('lists nothing for groups without dummies', () => {
    expect(dummiesToFly([group('g1', 1), group('g2', 2, [])], [])).toEqual([])
  })
})
