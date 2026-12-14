import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { placePenalties, penaltyText } from './penalties'

const list: Schema<'CompetitionPenaltyView'>[] = [
  {
    competitorRef: { value: 'k-1' },
    competitor: 'Kiri (#1)',
    scope: 'Competition',
    flightSequence: null,
    infractionType: null,
    effect: 'DeductPoints',
    amount: 25,
    reason: 'Flew over the pits',
    by: 'Pete',
    taskRound: null,
  },
  {
    competitorRef: { value: 'k-2' },
    competitor: 'Tama (#2)',
    scope: 'Entry',
    flightSequence: null,
    infractionType: 'Unsafe flying',
    effect: null,
    amount: null,
    reason: null,
    by: null,
    taskRound: { phaseOrdinal: 0, roundOrdinal: 3, taskRoundOrdinal: 1 },
  },
]

describe('placePenalties', () => {
  it('places each penalty by competitor id and task-round, with a discretionary effect, points and reason', () => {
    expect(placePenalties(list)).toEqual([
      expect.objectContaining({
        competitorId: 'k-1',
        infractionType: null,
        discretionary: { effect: 'DeductPoints', points: 25 },
        reason: 'Flew over the pits',
        by: 'Pete',
        atRound: false,
      }),
      expect.objectContaining({
        competitorId: 'k-2',
        infractionType: 'Unsafe flying',
        atRound: true,
        roundOrdinal: 3,
        taskRoundOrdinal: 1,
      }),
    ])
  })

  it('lists nothing for no list, and skips a penalty that names no competitor', () => {
    expect(placePenalties(undefined)).toEqual([])
    expect(placePenalties([{ ...list[0]!, competitorRef: {} }])).toEqual([])
  })

  it('keeps a discretionary effect that carries no amount', () => {
    const [penalty] = placePenalties([{ ...list[0]!, effect: 'ZeroRound', amount: null }])
    expect(penalty?.discretionary).toEqual({ effect: 'ZeroRound', points: null })
  })

  it('says a discretionary penalty is a conduct ruling, with the effect chosen', () => {
    const [penalty] = placePenalties(list)
    expect(penaltyText(penalty!, new Map())).toBe('Conduct ruling (−25)')
  })
})
