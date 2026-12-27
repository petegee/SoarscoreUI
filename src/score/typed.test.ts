// Property tests for reading what a scorer types (engineering-rigour.md
// WI-6): flight times as minutes and seconds, round-tripped through the
// display format, and malformed input refused.

import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { formatFlightTime } from '../common/metricDisplay'
import { joinDuration, splitDuration, toDuration } from './typed'

/** A flight time to the hundredth, as the display shows it: 0 to ten hours. */
const hundredths = fc.integer({ min: 0, max: 10 * 3600 * 100 }).map((n) => n / 100)

/** Plain decimals as a scorer types them: digits, one point or comma. */
const PLAIN_DECIMAL = /^\s*(\d+[.,]?\d*|[.,]\d+)\s*$/

/**
 * Text that isn't a plain decimal but that `Number` might read: any string,
 * every double as JavaScript prints it (signs, exponents, NaN, Infinity), and
 * hex, octal and binary literals.
 */
const notDecimal = fc
  .oneof(
    fc.string({ minLength: 1 }),
    fc.double().map(String),
    fc.nat().map((n) => `0x${n.toString(16)}`),
    fc.nat().map((n) => `0o${n.toString(8)}`),
    fc.nat().map((n) => `0b${n.toString(2)}`),
    fc.nat().map((n) => `${n}e${n % 5}`),
  )
  .filter((s) => /\S/.test(s) && !PLAIN_DECIMAL.test(s))

const seconds = (text: string) => {
  const parsed = toDuration(text)
  return parsed === 'invalid' ? 'invalid' : parsed.number
}

describe('flight time parsing', () => {
  it('reads back what the display wrote: parse(format(x)) === x', async () => {
    await fc.assert(
      fc.property(hundredths, (x) => {
        expect(seconds(formatFlightTime(x))).toBe(x)
      }),
    )
  })

  it('reads back the minutes and seconds boxes: split, join, parse', async () => {
    await fc.assert(
      fc.property(hundredths, (x) => {
        const { minutes, seconds: secs } = splitDuration(formatFlightTime(x))
        expect(seconds(joinDuration(minutes, secs))).toBe(x)
      }),
    )
  })

  it('reads an old plain-seconds draft as the same time once split into the boxes', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10 * 3600 * 1000 }).map((n) => n / 1000),
        (x) => {
          const { minutes, seconds: secs } = splitDuration(String(x))
          expect(seconds(joinDuration(minutes, secs))).toBe(x)
        },
      ),
    )
  })

  it('takes whole minutes and any seconds under 60', async () => {
    await fc.assert(
      fc.property(fc.nat({ max: 600 }), fc.integer({ min: 0, max: 5999 }), (m, centis) => {
        const secs = centis / 100
        expect(seconds(`${m}:${secs}`)).toBe((m * 6000 + centis) / 100)
      }),
    )
  })

  it('refuses seconds of 60 or more', async () => {
    await fc.assert(
      fc.property(fc.nat({ max: 600 }), fc.integer({ min: 6000, max: 100_000 }), (m, centis) => {
        expect(seconds(`${m}:${centis / 100}`)).toBe('invalid')
      }),
    )
  })

  it('refuses minutes that are not a whole number', async () => {
    const notDigits = fc.string({ minLength: 1 }).filter((s) => !/^\s*\d*\s*$/.test(s) && !s.includes(':'))
    await fc.assert(
      fc.property(notDigits, fc.integer({ min: 0, max: 5999 }), (m, centis) => {
        expect(seconds(`${m}:${centis / 100}`)).toBe('invalid')
      }),
    )
  })

  it('refuses seconds that are not a plain decimal', async () => {
    await fc.assert(
      fc.property(fc.nat({ max: 600 }), notDecimal, (m, s) => {
        expect(seconds(`${m}:${s}`)).toBe('invalid')
      }),
    )
  })

  it('refuses a plain-seconds figure that is not a plain decimal', async () => {
    await fc.assert(
      fc.property(
        notDecimal.filter((s) => !s.includes(':')),
        (s) => {
          expect(seconds(s)).toBe('invalid')
        },
      ),
    )
  })

  it('always displays M:SS with at most two decimals, seconds under 60', async () => {
    await fc.assert(
      fc.property(fc.double({ min: 0, max: 1e7, noNaN: true }), (x) => {
        expect(formatFlightTime(x)).toMatch(/^\d+:[0-5]\d(\.\d{1,2})?$/)
      }),
    )
  })

  it('handles the edges: zero, the seconds boundary, a comma, large values', () => {
    expect(seconds('0:00')).toBe(0)
    expect(seconds('0')).toBe(0)
    expect(seconds(':')).toBe(0)
    expect(seconds('0:59.99')).toBe(59.99)
    expect(seconds('0:60')).toBe('invalid')
    expect(seconds('1:00')).toBe(60)
    expect(seconds('7:')).toBe(420)
    expect(seconds(':30')).toBe(30)
    expect(seconds('1:30,5')).toBe(90.5)
    expect(seconds('600:00')).toBe(36000)
    // Found by the plain-seconds round trip: the float sum gave 71.16499999999999.
    expect(seconds('1:11.165')).toBe(71.165)
    expect(formatFlightTime(0)).toBe('0:00')
    expect(formatFlightTime(59.995)).toBe('1:00')
    expect(formatFlightTime(36000)).toBe('600:00')
  })

  it('refuses what only looks like a number: signs, exponents, hex, infinity', () => {
    for (const text of [
      '-1',
      '-0',
      '1e3',
      '0x10',
      'Infinity',
      '1:-5',
      '1:-0',
      '1:1e1',
      '1:0x10',
      '-1:30',
      '1:Infinity',
    ]) {
      expect(seconds(text), text).toBe('invalid')
    }
  })
})
