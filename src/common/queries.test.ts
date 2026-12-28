// The one key factory (engineering-rigour.md WI-3): every key is what each
// area spelled inline before, and every command re-reads exactly what it did
// before, so invalidation (law 7) is unchanged.

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { EngineClient } from '../api/client'
import { EngineContext } from '../api/engine'
import {
  useCompleteTaskRound,
  useCreateCompetition,
  useDefineScoringTeam,
  useDrawPhase,
  useFinaliseCompetition,
  useRegisterCompetitor,
  useRegisterPerson,
  useWithdrawCompetitor,
} from '../organise/queries'
import { useAmendMeasurement, useSaveFlights } from '../score/queries'
import { queryKeys } from './queries'

const C = 'comp-1'
const R = { competitionId: C, phaseOrdinal: 0, roundOrdinal: 2, taskRoundOrdinal: 1 }

describe('queryKeys', () => {
  it('spells every key as the areas did inline', () => {
    expect(queryKeys.linkSignIn).toEqual(['session', 'link-sign-in'])
    expect(queryKeys.whoAmI).toEqual(['session', 'who-am-i'])
    expect(queryKeys.competitions).toEqual(['competitions'])
    expect(queryKeys.myCompetitions).toEqual(['my-competitions'])
    expect(queryKeys.competition(C)).toEqual(['competition', C])
    expect(queryKeys.roster(C)).toEqual(['competition-roster', C])
    expect(queryKeys.eventLog(C, true)).toEqual(['competition-event-log', C, true])
    expect(queryKeys.eventLog(C, false)).toEqual(['competition-event-log', C, false])
    expect(queryKeys.people).toEqual(['people'])
    expect(queryKeys.peopleSearch({ Name: 'Tama' })).toEqual(['people', { Name: 'Tama' }])
    expect(queryKeys.person('p-1')).toEqual(['person', 'p-1'])
    expect(queryKeys.classDefinitions).toEqual(['class-definitions'])
    expect(queryKeys.tapes).toEqual(['tapes'])
    expect(queryKeys.drawMatrix(C)).toEqual(['draw-matrix', C])
    expect(queryKeys.drawDiagnostics(C)).toEqual(['draw-diagnostics', C])
    expect(queryKeys.recording(R)).toEqual(['task-round-recording', C, 0, 2, 1])
    expect(queryKeys.entries(R)).toEqual(['entries', C, 0, 2, 1])
    expect(queryKeys.originalEntry(R, 'k-1')).toEqual(['entries', C, 0, 2, 1, 'k-1'])
    expect(queryKeys.entry('e-1')).toEqual(['entry', 'e-1'])
    expect(queryKeys.taskRoundEntries(R)).toEqual(['task-round-entries', C, 0, 2, 1])
    expect(queryKeys.taskRoundResult(R)).toEqual(['task-round-result', C, 0, 2, 1])
    expect(queryKeys.groupResult(R, 'g-1')).toEqual(['task-round-result', C, 0, 2, 1, 'g-1'])
    expect(queryKeys.standings(C)).toEqual(['competition-result', C])
    expect(queryKeys.pendingTieBreaks(C)).toEqual(['competition-pending-tie-breaks', C])
    expect(queryKeys.teamResult(C)).toEqual(['competition-team-result', C])
  })

  it('keeps the prefixes that make one invalidation cover another', () => {
    const prefixes = (prefix: readonly unknown[], key: readonly unknown[]) =>
      expect(key.slice(0, prefix.length)).toEqual(prefix)
    prefixes(queryKeys.taskRoundResult(R), queryKeys.groupResult(R, 'g-1'))
    prefixes(queryKeys.entries(R), queryKeys.originalEntry(R, 'k-1'))
    prefixes(queryKeys.people, queryKeys.peopleSearch({ Email: 'a@b.c' }))
    prefixes(queryKeys.taskRoundResults(C), queryKeys.taskRoundResult(R))
    prefixes(queryKeys.eventLogs(C), queryKeys.eventLog(C, true))
    prefixes(queryKeys.eventLogs(C), queryKeys.eventLog(C, false))
  })
})

/** Runs a command hook against an engine that accepts everything, and lists the keys it re-read. */
async function invalidatedBy<T>(useHook: () => { mutateAsync: (args: T) => Promise<unknown> }, args: T) {
  const engine = {
    command: vi.fn(() => Promise.resolve({ value: { value: 'new-id' }, warnings: [] })),
    query: vi.fn(() => Promise.resolve([])),
  } as unknown as EngineClient
  const queryClient = new QueryClient()
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(EngineContext, { value: engine }, children),
    )
  const { result } = renderHook(useHook, { wrapper })
  await act(() => result.current.mutateAsync(args))
  return invalidate.mock.calls.map(([filters]) => filters?.queryKey)
}

describe('every command re-reads what it did before', () => {
  it('finalising re-reads the competition, the list and the standings', async () => {
    expect(await invalidatedBy(() => useFinaliseCompetition(C), { by: 'Pete' })).toEqual([
      ['competition', C],
      ['competitions'],
      ['competition-result', C],
      ['competition-team-result', C],
    ])
  })

  it('completing a task-round re-reads the competition and the standings', async () => {
    expect(await invalidatedBy(() => useCompleteTaskRound(C), R)).toEqual([
      ['competition', C],
      ['competition-result', C],
      ['competition-team-result', C],
    ])
  })

  const target = { ...R, groupId: 'g-1', competitorId: 'k-1', entryId: 'e-1' }
  const capture = [
    ['task-round-recording', C, 0, 2, 1],
    ['entries', C, 0, 2, 1, 'k-1'],
    ['entry', 'e-1'],
    ['task-round-entries', C, 0, 2, 1],
    ['task-round-result', C, 0, 2, 1, 'g-1'],
  ]

  it('a capture re-reads the recording, the entry, its values, the task-round entries and the group result', async () => {
    const journal = { entryId: 'e-1', opened: [], captured: {}, sent: {} }
    expect(await invalidatedBy(useSaveFlights, { target, flights: [], journal, record: () => {} })).toEqual(capture)
  })

  it('a correction re-reads the same as a capture', async () => {
    const body = {
      entryRef: { value: 'e-1' },
      flightSequence: 1,
      metric: 'm',
      newValue: { kind: 'Number' as const, number: 1 },
      changeInstrument: false,
      reason: 'r',
      by: 'Pete',
    }
    expect(await invalidatedBy(useAmendMeasurement, { target, body })).toEqual(capture)
  })

  it('organising commands re-read the records they change', async () => {
    expect(await invalidatedBy(useCreateCompetition, {} as never)).toEqual([['competitions']])
    expect(await invalidatedBy(useRegisterPerson, {} as never)).toEqual([['people']])
    expect(await invalidatedBy(() => useRegisterCompetitor(C), { value: 'p-1' })).toEqual([
      ['competition', C],
      ['competition-roster', C],
      ['my-competitions'],
    ])
    expect(await invalidatedBy(() => useWithdrawCompetitor(C), { value: 'k-1' })).toEqual([
      ['competition', C],
      ['competition-roster', C],
      ['my-competitions'],
    ])
    expect(await invalidatedBy(() => useDrawPhase(C), { rounds: 3 })).toEqual([
      ['competition', C],
      ['competitions'],
      ['draw-matrix', C],
      ['draw-diagnostics', C],
    ])
    expect(await invalidatedBy(() => useDefineScoringTeam(C), 'Kiwis')).toEqual([['competition', C]])
  })
})
