import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { resolveNumberOrParam } from './parameters'
import type { ClassParameter } from './parameterLabels'
import { taskSummary } from './taskSummary'
import type { TaskDefinition, TaskRoundRef } from './taskRounds'

type Competition = Schema<'Competition'>
type Binding = Schema<'ParameterBinding'>

const at: TaskRoundRef = { competitionId: 'c-1', phaseOrdinal: 0, roundOrdinal: 1, taskRoundOrdinal: 1 }

const metrics: Schema<'MetricDefinition'>[] = [
  { name: 'flightTime', kind: 'Number', unit: 's', declaredBeforeLaunch: false, whenNotRecorded: null },
  { name: 'landingDistance', kind: 'Number', unit: 'm', declaredBeforeLaunch: false, whenNotRecorded: null },
]

function task(timing: Schema<'TaskTiming'>, withMetrics = metrics): TaskDefinition {
  return { code: 'A', name: 'Duration', metrics: withMetrics, flights: { $kind: 'last' }, timing, score: [] }
}

function competition(parameters: ClassParameter[] = [], bindings: Binding[] = []): Competition {
  return { adoptedRules: { definition: { parameters } }, parameterBindings: bindings } as unknown as Competition
}

const workingTime: ClassParameter = {
  name: 'workingTime.A',
  kind: 'Number',
  label: 'Task A working time',
  unit: 's',
  defaultValue: { kind: 'Number', number: 600 },
  boundAt: 'PerRound',
}

function binding(number: number, phaseOrdinal: number | null, roundOrdinal: number | null): Binding {
  return {
    parameterName: 'workingTime.A',
    boundValue: { kind: 'Number', number },
    by: 'Pete',
    at: '2026-10-05T00:00:00Z',
    phaseOrdinal,
    roundOrdinal,
  }
}

describe('taskSummary (competitor-shell.md WI-8)', () => {
  it('reads a literal working time and launch limit, then what is measured', () => {
    const summary = taskSummary(task({ kind: 'Fixed', workingTime: 600, maxLaunches: 3 }), competition(), at)
    expect(summary).toBe('Working time 10 min · up to 3 launches · Flight time, Landing distance')
  })

  it('says a single launch as one launch', () => {
    const summary = taskSummary(task({ kind: 'Fixed', workingTime: 420, maxLaunches: 1 }), competition(), at)
    expect(summary).toBe('Working time 7 min · one launch · Flight time, Landing distance')
  })

  it('says a non-whole working time as minutes and seconds', () => {
    expect(taskSummary(task({ kind: 'Fixed', workingTime: 450, maxLaunches: null }), competition(), at)).toBe(
      'Working time 7 min 30 s · Flight time, Landing distance',
    )
  })

  it('names a parameter-bound value with the class’s own label', () => {
    const competition_ = competition([workingTime], [binding(420, null, null)])
    const summary = taskSummary(
      task({ kind: 'Fixed', workingTime: { param: 'workingTime.A' }, maxLaunches: null }),
      competition_,
      at,
    )
    expect(summary).toBe('Task A working time 7 min · Flight time, Landing distance')
  })

  it('lets a round-scoped binding win over the competition’s, and the class default fall back', () => {
    const competition_ = competition([workingTime], [binding(420, 0, 1), binding(600, null, null)])
    // Round 1 uses the round binding...
    expect(
      taskSummary(
        task({ kind: 'Fixed', workingTime: { param: 'workingTime.A' }, maxLaunches: null }),
        competition_,
        at,
      ),
    ).toBe('Task A working time 7 min · Flight time, Landing distance')
    // ...round 2 falls back to the competition-wide binding.
    const round2 = { ...at, roundOrdinal: 2 }
    expect(
      taskSummary(
        task({ kind: 'Fixed', workingTime: { param: 'workingTime.A' }, maxLaunches: null }),
        competition_,
        round2,
      ),
    ).toBe('Task A working time 10 min · Flight time, Landing distance')
    // With no binding at all, the class default (600 s) holds.
    const defaulted = competition([workingTime], [])
    expect(
      taskSummary(task({ kind: 'Fixed', workingTime: { param: 'workingTime.A' }, maxLaunches: null }), defaulted, at),
    ).toBe('Task A working time 10 min · Flight time, Landing distance')
  })

  it('describes an until-all-flights-complete task without a fixed working time', () => {
    const summary = taskSummary(
      task({ kind: 'UntilAllFlightsComplete', workingTime: null, maxLaunches: null }),
      competition(),
      at,
    )
    expect(summary).toBe('Working time ends when the last flight lands · Flight time, Landing distance')
  })
})

describe('resolveNumberOrParam', () => {
  it('reads a literal, a bound value and the class default', () => {
    expect(resolveNumberOrParam(competition(), at, 600)).toEqual({ number: 600 })
    expect(resolveNumberOrParam(competition(), at, { param: 'workingTime.A' })).toBeUndefined()
    const bound = competition([workingTime], [binding(420, null, null)])
    expect(resolveNumberOrParam(bound, at, { param: 'workingTime.A' })).toEqual({ number: 420, parameter: workingTime })
  })
})
