import { describe, expect, it } from 'vitest'
import { formatScore } from './formatScore'

describe('formatScore', () => {
  it('shows at most 2 decimals, never padded, with no thousands separator', () => {
    expect(formatScore(1979.1873141724479)).toBe('1979.19')
    expect(formatScore(909.8116947472745)).toBe('909.81')
    expect(formatScore(1000)).toBe('1000')
    expect(formatScore(987.3)).toBe('987.3')
    expect(formatScore(1234567.891)).toBe('1234567.89')
  })

  it('keeps the sign of a negative term, and reads a value that rounds to nothing as 0', () => {
    expect(formatScore(-37.5)).toBe('-37.5')
    expect(formatScore(-0.001)).toBe('0')
    expect(formatScore(0)).toBe('0')
  })
})
