import { describe, expect, it } from 'vitest'
import { formatPlace } from './formatPlace'

describe('formatPlace (competitor-draw-and-standings.md WI-7)', () => {
  it('adds the ordinal suffix to a plain place', () => {
    expect(formatPlace('1')).toBe('1st')
    expect(formatPlace('2')).toBe('2nd')
    expect(formatPlace('3')).toBe('3rd')
    expect(formatPlace('4')).toBe('4th')
    expect(formatPlace('7')).toBe('7th')
  })

  it('spells the teens and the tens-correctly with Intl.PluralRules', () => {
    expect(formatPlace('11')).toBe('11th')
    expect(formatPlace('12')).toBe('12th')
    expect(formatPlace('13')).toBe('13th')
    expect(formatPlace('21')).toBe('21st')
    expect(formatPlace('22')).toBe('22nd')
    expect(formatPlace('23')).toBe('23rd')
  })

  it('keeps the shared-places "=" and suffixes it', () => {
    expect(formatPlace('=2')).toBe('=2nd')
    expect(formatPlace('=11')).toBe('=11th')
  })

  it('leaves a non-numeric place as it is, and spells "no result"', () => {
    expect(formatPlace('DSQ')).toBe('DSQ')
    expect(formatPlace('')).toBe('No result yet')
  })
})
