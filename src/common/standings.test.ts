// Eligibility to declare the final results again (close-re-finalise.md WI-1):
// the UI mirrors the engine's newer-tie-break-outcome rule from the timestamps
// on /competition. It decides only whether to offer the control (law 3).

import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { canReFinalise } from './standings'

const finalised = (at: string, scope: Schema<'FinalisationScope'> = 'Competition'): Schema<'Finalisation'> => ({
  scope,
  revision: 1,
  by: 'Pete',
  at,
  declaredResults: [],
})

const outcome = (at: string): Schema<'TieBreakOutcome'> => ({
  phaseOrdinal: 0,
  directive: { $kind: 'tiebreakFlyoff' },
  placings: [],
  reason: 'Aroha won the fly-off',
  by: 'Pete',
  at,
})

const record = (
  finalisations: readonly Schema<'Finalisation'>[],
  tieBreakOutcomes: readonly Schema<'TieBreakOutcome'>[],
) => ({ finalisations, tieBreakOutcomes })

describe('canReFinalise', () => {
  it('is false while the competition is still provisional', () => {
    expect(canReFinalise(record([], [outcome('2026-11-17T10:00:00Z')]))).toBe(false)
  })

  it('is false with no record at all', () => {
    expect(canReFinalise(undefined)).toBe(false)
  })

  it('is false once finalised with no tie-break outcome', () => {
    expect(canReFinalise(record([finalised('2026-11-17T10:00:00Z')], []))).toBe(false)
  })

  it('is false for an outcome recorded before the declaration', () => {
    expect(canReFinalise(record([finalised('2026-11-17T10:00:00Z')], [outcome('2026-11-17T09:59:59Z')]))).toBe(false)
  })

  it('is false when the timestamps are equal, as the engine compares strictly', () => {
    expect(canReFinalise(record([finalised('2026-11-17T10:00:00Z')], [outcome('2026-11-17T10:00:00Z')]))).toBe(false)
  })

  it('is true for an outcome recorded after the declaration', () => {
    expect(canReFinalise(record([finalised('2026-11-17T10:00:00Z')], [outcome('2026-11-17T10:00:01Z')]))).toBe(true)
  })

  it('is true when any of several outcomes is newer', () => {
    expect(
      canReFinalise(
        record([finalised('2026-11-17T10:00:00Z')], [outcome('2026-11-17T09:00:00Z'), outcome('2026-11-17T10:00:01Z')]),
      ),
    ).toBe(true)
  })

  it('ignores phase-scope finalisations', () => {
    expect(canReFinalise(record([finalised('2026-11-17T10:00:00Z', 'Phase')], [outcome('2026-11-17T11:00:00Z')]))).toBe(
      false,
    )
  })
})
