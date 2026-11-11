import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { logPenalties, penaltyText } from './penalties'

// The payload as the real engine wrote it (checked 2026-11-11 against a local
// engine): a discretionary penalty has no infractionType, and its points are a
// decimal string (discretionary-penalties.md WI-4).
const log = {
  streams: [
    {
      streamId: 'c-1',
      kind: 'competition',
      label: null,
      events: [
        {
          version: 1,
          name: 'penaltyRecorded',
          summary: '',
          actor: null,
          recordedAt: '2026-11-11T00:00:00Z',
          payload: {
            $kind: 'penaltyRecorded',
            penalty: {
              scope: 'Competition',
              discretionary: { effect: 'DeductPoints', points: '25' },
              reason: 'Flew over the pits',
              by: 'Pete',
              competitorRef: { value: 'k-1' },
            },
          },
        },
      ],
    },
  ],
} as unknown as Schema<'CompetitionEventLogView'>

describe('logPenalties', () => {
  it('reads a discretionary penalty with its effect, decimal-string points and reason', () => {
    expect(logPenalties(log)).toEqual([
      expect.objectContaining({
        competitorId: 'k-1',
        infractionType: null,
        discretionary: { effect: 'DeductPoints', points: 25 },
        reason: 'Flew over the pits',
        by: 'Pete',
      }),
    ])
  })

  it('says a discretionary penalty is a conduct ruling, with the effect chosen', () => {
    const [penalty] = logPenalties(log)
    expect(penaltyText(penalty!, new Map())).toBe('Conduct ruling (−25)')
  })
})
