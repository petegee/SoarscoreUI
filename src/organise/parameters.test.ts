import { describe, expect, it } from 'vitest'
import { parameterLabel, withParameterLabels, type ClassParameter } from '../common/parameterLabels'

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
