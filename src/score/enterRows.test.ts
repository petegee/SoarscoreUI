import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { enterRows, needsRecording, nextPendingAfter, ownDrawnTaskRounds } from './enterRows'
import { pilotStatus } from './status'

type Competition = Schema<'Competition'>
type Recording = Schema<'TaskRoundRecordingView'>

const competition = {
  id: { value: 'c-1' },
  phases: [
    {
      ordinal: 0,
      rounds: [
        {
          ordinal: 1,
          taskRounds: [
            {
              ordinal: 1,
              state: 'Drawn',
              taskRef: 'A',
              groups: [
                { id: { value: 'g-1-1' }, ordinal: 1, competitorRefs: [{ value: 'k-tama' }, { value: 'k-aroha' }] },
                { id: { value: 'g-1-2' }, ordinal: 2, competitorRefs: [{ value: 'k-kiri' }] },
              ],
            },
          ],
        },
        {
          ordinal: 2,
          taskRounds: [
            {
              ordinal: 1,
              state: 'Drawn',
              taskRef: 'A',
              groups: [
                { id: { value: 'g-2-1' }, ordinal: 1, competitorRefs: [{ value: 'k-aroha' }, { value: 'k-tama' }] },
              ],
            },
          ],
        },
      ],
    },
  ],
  adoptedRules: {
    definition: {
      phases: [
        {
          ordinal: 0,
          tasks: [
            {
              code: 'A',
              name: 'Duration',
              metrics: [{ name: 'flightTime', kind: 'Number' }],
              timing: { kind: 'Fixed', workingTime: 600 },
              score: [],
            },
          ],
        },
      ],
      parameters: [],
    },
  },
  parameterBindings: [],
} as unknown as Competition

function recording(roundOrdinal: number, groupId: string, notRecorded: string[], spot: number): Recording {
  return {
    competitionRef: { value: 'c-1' },
    phaseOrdinal: 0,
    roundOrdinal,
    taskRoundOrdinal: 1,
    taskRef: 'A',
    metrics: [{ name: 'flightTime', whenNotRecorded: null }],
    groups: [
      {
        groupRef: { value: groupId },
        ordinal: 1,
        kind: 'Draw',
        expectedCompetitorRefs: [{ value: 'k-tama' }, { value: 'k-aroha' }],
        notRecordedCompetitorRefs: notRecorded.map((value) => ({ value })),
        recordedWithoutFlightCompetitorRefs: [],
        metricGaps: [],
        spots: [{ spot, competitorRef: { value: 'k-tama' } }],
      },
    ],
  }
}

const round1 = recording(1, 'g-1-1', ['k-tama', 'k-aroha'], 1)
const round2 = recording(2, 'g-2-1', [], 2)

describe('the own entries list (competitor-shell.md WI-6)', () => {
  it('lists only the task-rounds the person is drawn in, in draw order', () => {
    const drawn = ownDrawnTaskRounds(competition, 'k-tama')
    expect(drawn.map((d) => d.drawn.ref.roundOrdinal)).toEqual([1, 2])
    expect(drawn.map((d) => d.group.id.value)).toEqual(['g-1-1', 'g-2-1'])
  })

  it('puts the unrecorded entries first, the recorded ones below', () => {
    const rows = enterRows(competition, 'k-tama', [round1, round2])

    expect(rows.pending.map((r) => r.ref.roundOrdinal)).toEqual([1])
    expect(rows.recorded.map((r) => r.ref.roundOrdinal)).toEqual([2])
    expect(rows.pending[0]?.status.kind).toBe('notRecorded')
    expect(rows.recorded[0]?.status.kind).toBe('recorded')
    expect(rows.pending[0]?.summary).toBe('Working time 10 min · Flight time')
    expect(rows.pending[0]?.spot).toBe(1)
    expect(rows.recorded[0]?.spot).toBe(2)
  })

  it('reads a missing recording as not recorded yet, so no entry is hidden', () => {
    const rows = enterRows(competition, 'k-tama', [undefined, round2])
    expect(rows.pending.map((r) => r.ref.roundOrdinal)).toEqual([1])
  })

  it('lists a person drawn in one group only, with a missing recording as not recorded', () => {
    const rows = enterRows(competition, 'k-kiri', [])
    expect(rows.pending.map((r) => r.group.id.value)).toEqual(['g-1-2'])
    expect(pilotStatus(round1, 'k-kiri').kind).toBe('notExpected')
  })

  it('counts no entry, no flights and missing values as needing recording', () => {
    expect(needsRecording({ kind: 'notRecorded' })).toBe(true)
    expect(needsRecording({ kind: 'noFlights' })).toBe(true)
    expect(needsRecording({ kind: 'missing', flights: [] })).toBe(true)
    expect(needsRecording({ kind: 'recorded' })).toBe(false)
    expect(needsRecording({ kind: 'notExpected' })).toBe(false)
  })
})

describe('nextPendingAfter (competitor-refinements.md WI-3)', () => {
  const pending = enterRows(competition, 'k-tama', [round1, recording(2, 'g-2-1', ['k-tama'], 2)]).pending

  it('returns the next pending task-round after the current one, in draw order', () => {
    expect(nextPendingAfter(pending, pending[0]!.ref)?.roundOrdinal).toBe(2)
  })

  it('returns the first pending when the current one is not pending (an amendment)', () => {
    const elsewhere = { ...pending[0]!.ref, roundOrdinal: 9 }
    expect(nextPendingAfter(pending, elsewhere)?.roundOrdinal).toBe(1)
  })

  it('returns nothing when the current pending entry is the last', () => {
    expect(nextPendingAfter(pending, pending[1]!.ref)).toBeUndefined()
  })
})
