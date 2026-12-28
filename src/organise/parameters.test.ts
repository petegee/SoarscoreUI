import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { parameterLabel, withParameterLabels, type ClassParameter } from '../common/parameterLabels'
import { changedRoundValues, isRoundFrozen, roundDraftKey, roundParameterValues } from './parameters'

const groupSize: ClassParameter = { name: 'groupSize', kind: 'Number', label: 'Pilots per group' }
const nlh: ClassParameter = { name: 'nlh', kind: 'Number' }

describe('parameterLabel', () => {
  it('prefers the label, falling back to the name when blank or absent', () => {
    expect(parameterLabel(groupSize)).toBe('Pilots per group')
    expect(parameterLabel(nlh)).toBe('nlh')
    expect(parameterLabel({ name: 'nlh', kind: 'Number', label: '   ' })).toBe('nlh')
  })
})

describe('withParameterLabels', () => {
  it('swaps a known slug for its label inside engine details', () => {
    expect(withParameterLabels("Round 1 ('F5J'): parameter 'groupSize' has no value.", [groupSize, nlh])).toBe(
      "Round 1 ('F5J'): parameter 'Pilots per group' has no value.",
    )
  })

  it('leaves unknown slugs and labels identical to the name alone', () => {
    expect(withParameterLabels("parameter 'groupSize' has no value.", [nlh])).toBe(
      "parameter 'groupSize' has no value.",
    )
    expect(withParameterLabels("parameter 'nlh' has no value.", [nlh])).toBe("parameter 'nlh' has no value.")
  })

  it('leaves text without parameter references, and missing inputs, untouched', () => {
    expect(withParameterLabels('No one is entered, so there is no one to draw.', [groupSize])).toBe(
      'No one is entered, so there is no one to draw.',
    )
    expect(withParameterLabels(undefined, [groupSize])).toBeUndefined()
    expect(withParameterLabels("parameter 'groupSize' has no value.", undefined)).toBe(
      "parameter 'groupSize' has no value.",
    )
  })

  it('keeps the engine quoting intact when a label carries an apostrophe', () => {
    const awkward: ClassParameter = { name: 'groupSize', kind: 'Number', label: "CD's call" }
    expect(withParameterLabels("parameter 'groupSize' has no value.", [awkward])).toBe(
      "parameter 'groupSize' has no value.",
    )
  })
})

describe('roundParameterValues', () => {
  const pace: ClassParameter = { name: 'workingTime', kind: 'Number', boundAt: 'PerRound' }
  const withDefault: ClassParameter = {
    name: 'nlh',
    kind: 'Number',
    boundAt: 'PerRound',
    defaultValue: { kind: 'Number', number: 60 },
  }
  const number = (n: number) => ({ kind: 'Number' as const, number: n })
  const binding = (
    parameterName: string,
    value: number,
    scope: { phaseOrdinal?: number; roundOrdinal?: number } = {},
  ) => ({
    parameterName,
    boundValue: number(value),
    by: 'Pete',
    at: '2026-11-03T00:00:00Z',
    ...scope,
  })
  const competition = (parameters: ClassParameter[], parameterBindings: ReturnType<typeof binding>[]) =>
    ({
      adoptedRules: { definition: { parameters } },
      parameterBindings,
      phases: [
        {
          ordinal: 1,
          rounds: [{ ordinal: 1 }, { ordinal: 2 }],
        },
      ],
    }) as unknown as Schema<'Competition'>

  it('takes the round binding first, then the competition binding, then the class default', () => {
    const rows = roundParameterValues(
      competition(
        [pace, withDefault],
        [
          binding('workingTime', 300),
          binding('workingTime', 240, { phaseOrdinal: 1, roundOrdinal: 2 }),
          binding('nlh', 45, { phaseOrdinal: 1, roundOrdinal: 1 }),
        ],
      ),
    )
    const sources = rows.map((r) => [r.parameter.name, r.roundOrdinal, r.source, r.value])
    expect(sources).toEqual([
      ['workingTime', 1, 'Competition', number(300)],
      ['nlh', 1, 'Round', number(45)],
      ['workingTime', 2, 'Round', number(240)],
      ['nlh', 2, 'Default', number(60)],
    ])
  })

  it('reports Unset when neither a binding nor a default exists', () => {
    const rows = roundParameterValues(competition([pace], []))
    expect(rows.map((r) => [r.roundOrdinal, r.source, r.value])).toEqual([
      [1, 'Unset', null],
      [2, 'Unset', null],
    ])
  })

  it('uses the latest round binding when bindings repeat', () => {
    const rows = roundParameterValues(
      competition(
        [pace],
        [
          binding('workingTime', 200, { phaseOrdinal: 1, roundOrdinal: 1 }),
          binding('workingTime', 210, { phaseOrdinal: 1, roundOrdinal: 1 }),
        ],
      ),
    )
    expect(rows[0]?.value).toEqual(number(210))
  })

  it('ignores parameters bound on the setup screens', () => {
    const setup: ClassParameter = { name: 'groupSize', kind: 'Number', boundAt: 'CompetitionSetup' }
    expect(roundParameterValues(competition([setup], []))).toEqual([])
  })
})

describe('changedRoundValues', () => {
  const pace: ClassParameter = { name: 'workingTime', kind: 'Number', boundAt: 'PerRound' }
  const competition = (parameterBindings: Schema<'ParameterBinding'>[]) =>
    ({
      adoptedRules: { definition: { parameters: [pace] } },
      parameterBindings,
      phases: [
        {
          ordinal: 1,
          rounds: [
            { ordinal: 1, taskRounds: [] },
            { ordinal: 2, taskRounds: [] },
          ],
        },
      ],
    }) as unknown as Schema<'Competition'>
  const inherited: Schema<'ParameterBinding'> = {
    parameterName: 'workingTime',
    boundValue: { kind: 'Number', number: 300 },
    by: 'Pete',
    at: '2026-11-03T00:00:00Z',
  }

  it('lists only rounds whose typed value differs from what the round uses', () => {
    const changes = changedRoundValues(competition([inherited]), {
      [roundDraftKey('workingTime', 1, 1)]: '240',
      [roundDraftKey('workingTime', 1, 2)]: '300',
    })
    expect(changes.map((c) => [c.roundOrdinal, c.typed])).toEqual([[1, '240']])
  })

  it('sends nothing for a cleared draft', () => {
    expect(changedRoundValues(competition([inherited]), { [roundDraftKey('workingTime', 1, 1)]: '  ' })).toEqual([])
  })
})

describe('isRoundFrozen', () => {
  const competition = (states: Array<'Drawn' | 'InProgress' | 'Complete' | 'Annulled'>) =>
    ({
      phases: [{ ordinal: 1, rounds: [{ ordinal: 1, taskRounds: states.map((state) => ({ state })) }] }],
    }) as unknown as Schema<'Competition'>

  it('freezes a round once any of its task-rounds has left Drawn', () => {
    expect(isRoundFrozen(competition(['Drawn', 'Drawn']), 1, 1)).toBe(false)
    expect(isRoundFrozen(competition(['Drawn', 'InProgress']), 1, 1)).toBe(true)
    expect(isRoundFrozen(competition(['Complete']), 1, 1)).toBe(true)
  })

  it('treats an undrawn round as not frozen', () => {
    expect(isRoundFrozen(competition(['Drawn']), 1, 2)).toBe(false)
  })
})
