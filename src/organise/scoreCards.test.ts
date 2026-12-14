// The card model (score-cards-print.md WI-1): what a card holds comes from the
// class definition and the draw, never from a class code (law 4).

import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { buildCards, cardRowCount, cardTargets, paginate, resolveNumber, taskLines, OPEN_ROWS } from './scoreCards'

type Competition = Schema<'Competition'>
type Task = Schema<'TaskDefinition'>

const task = (code: string, over: Partial<Task> = {}): Task => ({
  code,
  name: `Task ${code}`,
  metrics: [
    { name: 'flightTime', kind: 'Number', unit: 's' },
    { name: 'landedWithinWindow', kind: 'Flag' },
    { name: 'targetTime', kind: 'Number', unit: 's', declaredBeforeLaunch: true },
  ],
  flights: { $kind: 'last' },
  timing: { kind: 'Fixed', workingTime: 600 },
  score: [],
  ...over,
})

const id = (value: string) => ({ value })

function competition(tasks: Task[], over: Record<string, unknown> = {}): Competition {
  const group = (ordinal: number, refs: string[]) => ({
    id: id(`g${ordinal}`),
    ordinal,
    competitorRefs: refs.map(id),
    spots: refs.map((ref, i) => ({ competitorRef: id(ref), spot: i + 1 })),
  })
  return {
    id: id('c-1'),
    name: 'Winter Open',
    location: 'Riverside',
    startDate: '2026-03-14',
    endDate: '2026-03-15',
    competitors: [
      { id: id('k-b'), personRef: id('p-b'), competitorNumber: 2, registeredAt: '2026-01-01T00:00:00Z' },
      { id: id('k-a'), personRef: id('p-a'), competitorNumber: 1, registeredAt: '2026-01-01T00:00:00Z' },
      {
        id: id('k-w'),
        personRef: id('p-w'),
        competitorNumber: 3,
        registeredAt: '2026-01-01T00:00:00Z',
        withdrawnAt: '2026-03-01T00:00:00Z',
      },
    ],
    phases: [
      {
        type: 'Preliminary',
        ordinal: 0,
        draw: { status: 'accepted' },
        rounds: [
          {
            ordinal: 1,
            taskRounds: [
              { ordinal: 1, state: 'Drawn', taskRef: tasks[0]!.code, groups: [group(1, ['k-a', 'k-b', 'k-w'])] },
            ],
          },
          {
            ordinal: 2,
            taskRounds: [
              { ordinal: 1, state: 'Drawn', taskRef: tasks[1]!.code, groups: [group(1, ['k-b']), group(2, ['k-a'])] },
              { ordinal: 2, state: 'Annulled', taskRef: tasks[0]!.code, groups: [group(1, ['k-a', 'k-b'])] },
            ],
          },
        ],
      },
    ],
    adoptedRules: { definition: { name: 'Class', phases: [{ ordinal: 0, tasks }], parameters: [] } },
    parameterBindings: [],
    ...over,
  } as unknown as Competition
}

describe('cardRowCount', () => {
  const c = competition([task('A'), task('B')])
  const rows = (t: Task) => cardRowCount(c, t, 0, 1)

  it('gives one row to a task that records the last flight', () => {
    expect(rows(task('A'))).toBe(1)
  })
  it('gives N rows to exactly N and ladder', () => {
    expect(rows(task('K', { flights: { $kind: 'exactlyN', count: 5 } }))).toBe(5)
    expect(rows(task('L', { flights: { $kind: 'ladder', startTarget: 60, step: 30, count: 4 } }))).toBe(4)
  })
  it('leaves room for every launch a best-N task allows', () => {
    const t = task('F', {
      flights: { $kind: 'bestN', count: 3 },
      timing: { kind: 'Fixed', workingTime: 600, maxLaunches: 6 },
    })
    expect(rows(t)).toBe(6)
    expect(rows(task('G', { flights: { $kind: 'bestN', count: 5 } }))).toBe(5)
  })
  it('uses the launch limit for all flights, else a few blank rows', () => {
    const limited = task('D', {
      flights: { $kind: 'all' },
      timing: { kind: 'Fixed', workingTime: 600, maxLaunches: 2 },
    })
    expect(rows(limited)).toBe(2)
    expect(rows(task('C', { flights: { $kind: 'all' } }))).toBe(OPEN_ROWS)
  })
  it('reads a launch limit bound to a parameter', () => {
    const t = task('C', {
      flights: { $kind: 'all' },
      timing: { kind: 'UntilAllFlightsComplete', maxLaunches: { param: 'launches.C' } },
    })
    const bound = competition([t, t], {
      parameterBindings: [
        {
          parameterName: 'launches.C',
          boundValue: { kind: 'Number', number: 7 },
          by: 'Pete',
          at: '2026-03-01T00:00:00Z',
        },
      ],
    })
    expect(cardRowCount(bound, t, 0, 1)).toBe(7)
  })
})

describe('cardTargets', () => {
  it('prints a ladder as its steps', () => {
    expect(cardTargets(task('L', { flights: { $kind: 'ladder', startTarget: 60, step: 30, count: 3 } }))).toEqual([
      '1:00',
      '1:30',
      '2:00',
    ])
  })
  it('prints declared target values, in order or any order', () => {
    const flights = (targets: 'InOrder' | 'AnyOrder') =>
      task('H', { flights: { $kind: 'bestN', count: 2, targets, targetValues: [60, 120] } })
    expect(cardTargets(flights('AnyOrder'))).toEqual(['1:00', '2:00'])
    expect(cardTargets(flights('InOrder'))).toEqual(['1:00', '2:00'])
  })
  it('prints none where the task declares none', () => {
    expect(
      cardTargets(task('G', { flights: { $kind: 'bestN', count: 5, targets: 'None', targetValues: [] } })),
    ).toEqual([])
    expect(cardTargets(task('A'))).toEqual([])
  })
})

describe('taskLines and resolveNumber', () => {
  it('states a fixed working time', () => {
    expect(taskLines(competition([task('A'), task('B')]), task('A'), 0, 1)).toEqual(['Working time 10:00'])
  })
  it('resolves a working time bound to a parameter: the round, then the competition, then the default', () => {
    const t = task('E', { timing: { kind: 'Fixed', workingTime: { param: 'workingTime.E' } } })
    const binding = (value: number, round?: number) => ({
      parameterName: 'workingTime.E',
      boundValue: { kind: 'Number', number: value },
      by: 'Pete',
      at: '2026-03-01T00:00:00Z',
      ...(round === undefined ? {} : { phaseOrdinal: 0, roundOrdinal: round }),
    })
    const definition = {
      name: 'C',
      phases: [{ ordinal: 0, tasks: [t] }],
      parameters: [{ name: 'workingTime.E', defaultValue: { kind: 'Number', number: 420 } }],
    }
    const base = competition([t, t])
    const withRules = (bindings: unknown[]) =>
      ({ ...base, adoptedRules: { definition }, parameterBindings: bindings }) as unknown as Competition

    expect(taskLines(withRules([]), t, 0, 1)).toEqual(['Working time 7:00'])
    expect(taskLines(withRules([binding(480)]), t, 0, 1)).toEqual(['Working time 8:00'])
    expect(taskLines(withRules([binding(480), binding(300, 1)]), t, 0, 1)).toEqual(['Working time 5:00'])
    expect(taskLines(withRules([binding(480), binding(300, 1)]), t, 0, 2)).toEqual(['Working time 8:00'])
  })
  it('says so when the value is bound to nothing, rather than guessing', () => {
    const t = task('E', { timing: { kind: 'Fixed', workingTime: { param: 'workingTime.E' } } })
    expect(taskLines(competition([t, t]), t, 0, 1)).toEqual(['Working time set per competition'])
    expect(resolveNumber(competition([t, t]), { param: 'x' }, 0, 1)).toBeUndefined()
  })
  it('states launches and an open-ended working time', () => {
    const t = task('C', {
      timing: { kind: 'UntilAllFlightsComplete', preparationTime: 60, maxLaunches: 3 },
    })
    expect(taskLines(competition([t, t]), t, 0, 1)).toEqual([
      'Until all flights are complete',
      'Preparation time 1:00',
      'Up to 3 launches',
    ])
  })
})

describe('buildCards', () => {
  const roster = [
    { competitorRef: id('k-a'), competitorNumber: 1, name: 'Aroha Ngata', withdrawn: false },
    { competitorRef: id('k-b'), competitorNumber: 2, name: 'Ben Tane', withdrawn: false },
  ]
  const set = buildCards(competition([task('A'), task('B', { name: 'Distance' })]), roster)

  it('makes a card per competitor per task-round, by competitor number then draw order', () => {
    expect(set.cards.map((c) => `${c.competitorNumber} r${c.roundOrdinal}/${c.taskRoundOrdinal}`)).toEqual([
      '1 r1/1',
      '1 r2/1',
      '2 r1/1',
      '2 r2/1',
    ])
  })
  it('leaves out withdrawn competitors and annulled task-rounds', () => {
    expect(set.cards.some((c) => c.competitorNumber === 3)).toBe(false)
    expect(set.cards.some((c) => c.roundOrdinal === 2 && c.taskRoundOrdinal === 2)).toBe(false)
  })
  it("holds the draw's group and spot and the roster's name", () => {
    const card = set.cards[1]!
    expect(card).toMatchObject({ name: 'Aroha Ngata', groupOrdinal: 2, spot: 1, taskName: 'Distance', multiTask: true })
    expect(set.cards[0]).toMatchObject({ multiTask: false, groupOrdinal: 1, spot: 1 })
  })
  it('has a column per metric, with flags circled and before-launch values marked', () => {
    expect(set.cards[0]!.columns).toEqual([
      { name: 'flightTime', label: 'Flight time (s)', input: 'write', beforeLaunch: false },
      { name: 'landedWithinWindow', label: 'Landed within window', input: 'yesNo', beforeLaunch: false },
      { name: 'targetTime', label: 'Target time (s)', input: 'write', beforeLaunch: true },
    ])
  })
  it('points at the pilot’s capture screen for the task-round', () => {
    expect(set.cards[1]!.place).toEqual({
      competitionId: 'c-1',
      phase: '0',
      round: '2',
      taskRound: '1',
      competitorId: 'k-a',
    })
  })
  it('carries the class designation for the header, where the class has one', () => {
    expect(set.classDesignation).toBeUndefined()
    const c = competition([task('A'), task('B')])
    c.adoptedRules.definition.faiDesignation = ' F3K '
    expect(buildCards(c, roster).classDesignation).toBe('F3K')
  })
  it('makes no cards before the draw is accepted', () => {
    const c = competition([task('A'), task('B')])
    c.phases[0]!.draw = { status: 'drawn' } as Schema<'Draw'>
    expect(buildCards(c, roster).cards).toEqual([])
  })
})

describe('paginate', () => {
  it('splits into sheets in order', () => {
    expect(paginate([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
    expect(paginate([], 4)).toEqual([])
  })
})
