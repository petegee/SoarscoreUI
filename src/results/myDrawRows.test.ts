import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { hideCompleted, myDrawRows } from './myDraw'

type Competition = Schema<'Competition'>
type RosterEntry = Schema<'CompetitionRosterEntry'>

const roster: RosterEntry[] = [
  { competitorRef: { value: 'k-tama' }, competitorNumber: 1, name: 'Tama', withdrawn: false },
  { competitorRef: { value: 'k-aroha' }, competitorNumber: 2, name: 'Aroha', withdrawn: false },
  { competitorRef: { value: 'k-kiri' }, competitorNumber: 3, name: 'Kiri', withdrawn: false },
]

/** The engine's pairwise counts for the draw the tests build. */
const pairwise: Schema<'PairwiseCoOccurrenceEntry'>[] = [
  { competitorA: { value: 'k-tama' }, competitorB: { value: 'k-aroha' }, count: 3 },
]

function group(
  id: string,
  ordinal: number,
  members: string[],
  spots?: { id: string; spot: number }[],
): Schema<'Group'> {
  return {
    id: { value: id },
    ordinal,
    competitorRefs: members.map((value) => ({ value })),
    spots: spots?.map((spot) => ({ competitorRef: { value: spot.id }, spot: spot.spot })),
  }
}

function taskRound(
  ordinal: number,
  state: Schema<'TaskRound'>['state'],
  groups: Schema<'Group'>[],
): Schema<'TaskRound'> {
  return { ordinal, state, taskRef: 'A', groups }
}

function round(ordinal: number, taskRounds: Schema<'TaskRound'>[]): Schema<'Round'> {
  return { ordinal, taskRounds }
}

/** A competition holding the given rounds, with one fixed task (the class's own). */
function competition(rounds: Schema<'Round'>[]): Competition {
  return {
    id: { value: 'c-1' },
    phases: [{ ordinal: 0, rounds }],
    adoptedRules: {
      definition: {
        phases: [
          {
            tasks: [
              {
                code: 'A',
                name: 'Duration',
                metrics: [
                  { name: 'flightTime', kind: 'Number', unit: 's', declaredBeforeLaunch: false, whenNotRecorded: null },
                ],
                flights: { $kind: 'last' },
                timing: { kind: 'Fixed', workingTime: 600, maxLaunches: 3 },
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
}

const twoRounds = competition([
  round(1, [taskRound(1, 'Drawn', [group('g-1-1', 1, ['k-tama', 'k-aroha'], [{ id: 'k-tama', spot: 2 }])])]),
  round(2, [taskRound(1, 'Complete', [group('g-2-1', 1, ['k-tama', 'k-kiri'])])]),
])

describe('myDrawRows (competitor-draw-and-standings.md WI-2)', () => {
  it('gives one row per drawn task-round holding the person, in draw order', () => {
    const rows = myDrawRows(twoRounds, pairwise, roster, 'k-tama')
    expect(rows.map((row) => row.ref.roundOrdinal)).toEqual([1, 2])
    expect(rows.map((row) => row.label)).toEqual(['Round 1 · Task A - Duration', 'Round 2 · Task A - Duration'])
    expect(rows.map((row) => row.closed)).toEqual([false, true])
  })

  it('labels a multi-task round with the task-round ordinal too', () => {
    const multi = competition([
      round(1, [
        taskRound(1, 'Drawn', [group('g-1-1-1', 1, ['k-tama', 'k-aroha'])]),
        taskRound(2, 'Drawn', [group('g-1-2-1', 1, ['k-tama', 'k-kiri'])]),
      ]),
    ])
    const rows = myDrawRows(multi, pairwise, roster, 'k-tama')
    expect(rows.map((row) => row.label)).toEqual([
      'Round 1, task 1 · Task A - Duration',
      'Round 1, task 2 · Task A - Duration',
    ])
  })

  it('names the group-mates and gives each the engine’s meeting count', () => {
    const rows = myDrawRows(twoRounds, pairwise, roster, 'k-tama')
    expect(rows[0]?.mates).toEqual([{ competitorId: 'k-aroha', name: 'Aroha', number: 2, meetings: 3 }])
    // A pair the engine didn't count never met: 0, not missing.
    expect(rows[1]?.mates).toEqual([{ competitorId: 'k-kiri', name: 'Kiri', number: 3, meetings: 0 }])
  })

  it('reads the person’s spot when one was set, and leaves it absent when not', () => {
    const rows = myDrawRows(twoRounds, pairwise, roster, 'k-tama')
    expect(rows[0]?.spot).toBe(2)
    expect(rows[0]?.groupOrdinal).toBe(1)
    expect(rows[1]?.spot).toBeUndefined()
  })

  it('carries the class’s one-line task summary', () => {
    const rows = myDrawRows(twoRounds, pairwise, roster, 'k-tama')
    expect(rows[0]?.summary).toBe('Working time 10 min · up to 3 launches · Flight time')
  })

  it('returns [] for a person with no entry', () => {
    expect(myDrawRows(twoRounds, pairwise, roster, 'k-nobody')).toEqual([])
  })
})

describe('hideCompleted', () => {
  it('drops the closed rows only when asked', () => {
    const rows = myDrawRows(twoRounds, pairwise, roster, 'k-tama')
    expect(hideCompleted(rows, false)).toHaveLength(2)
    expect(hideCompleted(rows, true).map((row) => row.ref.roundOrdinal)).toEqual([1])
  })
})
