import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { penaltyText, placePenalties } from './penalties'

// The read as the real engine writes it (checked 2026-12-15 against a local
// engine): a discretionary penalty has no infractionType, and a
// Competition-scoped one names no task-round.
const base = {
  competitor: 'Tama',
  competitorRef: { value: 'k-1' },
  scope: 'Competition',
  flightSequence: null,
  infractionType: null,
  effect: 'DeductPoints',
  amount: 25,
  reason: 'Flew over the pits',
  by: 'Pete',
  taskRound: null,
} as unknown as Schema<'CompetitionPenaltyView'>

describe('placePenalties', () => {
  it('places a discretionary penalty on its competitor with its effect and reason', () => {
    expect(placePenalties([base])).toEqual([
      expect.objectContaining({
        competitorId: 'k-1',
        atRound: false,
        infractionType: null,
        discretionary: { effect: 'DeductPoints', points: 25 },
        reason: 'Flew over the pits',
        by: 'Pete',
      }),
    ])
  })

  it('places a task-round penalty at its coordinate', () => {
    const [penalty] = placePenalties([
      {
        ...base,
        scope: 'Entry',
        infractionType: 'unsafe-flying',
        taskRound: { phaseOrdinal: 1, roundOrdinal: 2, taskRoundOrdinal: 3 },
      },
    ])
    expect(penalty).toMatchObject({
      atRound: true,
      phaseOrdinal: 1,
      roundOrdinal: 2,
      taskRoundOrdinal: 3,
      infractionType: 'unsafe-flying',
      discretionary: null,
    })
  })

  it('leaves out a penalty with no competitor id, and reads nothing as none', () => {
    expect(placePenalties([{ ...base, competitorRef: {} }])).toEqual([])
    expect(placePenalties(undefined)).toEqual([])
  })

  it('leaves out a penalty that names neither an infraction nor an effect', () => {
    expect(placePenalties([{ ...base, effect: null }])).toEqual([])
  })

  it('says a discretionary penalty is a conduct ruling, with the effect chosen', () => {
    const [penalty] = placePenalties([base])
    expect(penaltyText(penalty!, new Map())).toBe('Conduct ruling (−25)')
  })
})
