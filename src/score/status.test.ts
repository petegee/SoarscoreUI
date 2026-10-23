// captureRefusal: why a new entry can't be opened for a pilot (law 6: only
// structural refusals), pulled out of PilotPage (engineering-rigour.md WI-3).

import { describe, expect, it } from 'vitest'
import { captureRefusal, type CaptureFacts, type PilotStatus } from './status'

const OPEN: CaptureFacts = {
  hasEntry: false,
  ambiguous: false,
  withdrawn: false,
  drawAccepted: true,
  closed: false,
  status: { kind: 'notRecorded' },
}
const refusal = (facts: Partial<CaptureFacts>) => captureRefusal({ ...OPEN, ...facts })

describe('captureRefusal', () => {
  it('offers capture on an accepted draw with the task-round open', () => {
    expect(refusal({})).toBeUndefined()
  })

  it('never refuses a pilot whose entry the engine holds, whatever else holds', () => {
    expect(
      refusal({ hasEntry: true, ambiguous: true, withdrawn: true, drawAccepted: false, closed: true }),
    ).toBeUndefined()
  })

  it('refuses when the engine holds more than one entry and none is known live', () => {
    expect(refusal({ ambiguous: true, withdrawn: true, drawAccepted: false })).toMatch(/more than one entry/)
  })

  it('refuses a new entry for a withdrawn pilot', () => {
    expect(refusal({ withdrawn: true, drawAccepted: false })).toMatch(/withdrawn/)
  })

  it('refuses before the draw is accepted', () => {
    expect(refusal({ drawAccepted: false, closed: true })).toMatch(/draw hasn't been accepted/)
  })

  it('refuses a pilot not yet recorded once the task-round is closed', () => {
    expect(refusal({ closed: true })).toMatch(/completed or annulled/)
  })

  it.each<PilotStatus>([
    { kind: 'noFlights' },
    { kind: 'missing', flights: [] },
    { kind: 'recorded' },
    { kind: 'notExpected' },
  ])('leaves a closed task-round open to a pilot whose status is $kind', (status) => {
    expect(refusal({ closed: true, status })).toBeUndefined()
  })
})
