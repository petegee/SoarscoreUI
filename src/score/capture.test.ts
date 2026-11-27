// Property tests for the save composite and its journal (engineering-rigour.md
// WI-6), over the fake engine through the real client: recording sends each
// value once, a resumed save repeats nothing, and a replayed
// `captureMeasurement.alreadyCaptured` is adopted only when SoarScore holds
// the value sent or this device's journal shows it sent it.

import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { createEngineClient, type EngineClient } from '../api/client'
import { isApiError } from '../api/errors'
import type { MeasuredValue } from '../common/metricDisplay'
import { FakeEngine, type FakeCompetition, type FakeEntry, type FakePerson } from '../test/fakeEngine'
import {
  captureKey,
  emptyJournal,
  findOriginalEntry,
  saveFlights,
  valuesEqual,
  type Journal,
  type SaveTarget,
} from './capture'
import type { PlannedFlight } from './typed'
import { at } from '../test/must'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }

const target: SaveTarget = {
  competitionId: 'c-1',
  phaseOrdinal: 0,
  roundOrdinal: 1,
  taskRoundOrdinal: 1,
  groupId: 'g-1-1',
  competitorId: 'k-1',
}

function setUp(entries: FakeEntry[] = []): { fake: FakeEngine; engine: EngineClient } {
  const competition: FakeCompetition = {
    id: 'c-1',
    name: 'Club day',
    competitors: [
      { id: 'k-1', personId: 'p-pete', number: 1, withdrawnAt: null },
      { id: 'k-2', personId: 'p-2', number: 2, withdrawnAt: null },
    ],
    phase: { status: 'accepted', rounds: [{ taskRef: 'F5J', groups: [['k-1', 'k-2']] }] },
    entries,
  }
  const fake = new FakeEngine(pete, { competitions: [competition] })
  const engine = createEngineClient({
    baseUrl: 'https://engine.test',
    getToken: () => Promise.resolve('token-1'),
    fetch: async (input, init) => fake.respond(new Request(input, init)),
  })
  return { fake, engine }
}

const numberValue = fc.integer({ min: 0, max: 100_000 }).map((n): MeasuredValue => ({ kind: 'Number', number: n / 10 }))
const flagValue = fc.boolean().map((flag): MeasuredValue => ({ kind: 'Flag', flag }))

/** Values for the fixed task's metrics (DURATION_METRICS): three numbers and a flag, any subset. */
const flightValues = fc
  .record(
    {
      flightTime: numberValue,
      landingDistance: numberValue,
      overflySeconds: numberValue,
      touchedByCompetitor: flagValue,
    },
    { requiredKeys: [] },
  )
  .filter((values) => Object.keys(values).length > 0)

/** One to three new flights with distinct numbers, each with something typed. */
const plannedFlights = fc
  .uniqueArray(fc.integer({ min: 1, max: 9 }), { minLength: 1, maxLength: 3 })
  .chain((sequences) =>
    fc.tuple(...sequences.map(() => flightValues)).map((valuesPerFlight) =>
      sequences.map((sequence, i): PlannedFlight => ({
        sequence,
        existing: false,
        values: Object.entries(at(valuesPerFlight, i)).map(([metric, value]) => ({ metric, value, instrument: null })),
      })),
    ),
  )

const token = (value: MeasuredValue, instrument: string | null = null) => JSON.stringify({ value, instrument })

async function save(engine: EngineClient, flights: PlannedFlight[], start: Journal) {
  const journals: Journal[] = []
  const already = await saveFlights(engine, target, flights, start, (j) => journals.push(j))
  return { already, journal: journals.at(-1) ?? start, journals }
}

describe('saving flights', () => {
  it('opens the entry and each flight, captures every value once, and journals each step', async () => {
    await fc.assert(
      fc.asyncProperty(plannedFlights, async (flights) => {
        const { fake, engine } = setUp()
        const { already, journal } = await save(engine, flights, emptyJournal())

        expect(already).toEqual([])
        const values = flights.flatMap((f) => f.values.map((v) => ({ ...v, sequence: f.sequence })))
        expect(fake.commands).toEqual([
          'POST /open-entry',
          ...flights.flatMap((f) => ['POST /open-flight', ...f.values.map(() => 'POST /capture-measurement')]),
        ])
        for (const { sequence, metric, value } of values) {
          expect(fake.measurement(journal.entryId!, sequence, metric)).toEqual(value)
          expect(journal.captured[captureKey(sequence, metric)]).toBe(token(value))
        }
        expect(journal.sent).toEqual(journal.captured)
        expect([...journal.opened].sort()).toEqual(flights.map((f) => f.sequence).sort())
      }),
      { numRuns: 30 },
    )
  })

  it('journals each send before it goes, so a save cut off anywhere resumes without repeating', async () => {
    await fc.assert(
      fc.asyncProperty(plannedFlights, fc.nat(), async (flights, cut) => {
        const { fake, engine } = setUp()
        const captures = flights.reduce((n, f) => n + f.values.length, 0)
        const lostAt = cut % captures
        // The engine applies the nth capture but its answer never arrives.
        let n = 0
        const respond = fake.respond
        fake.respond = async (request) => {
          const response = await respond(request)
          if (new URL(request.url).pathname === '/capture-measurement' && n++ === lostAt) {
            throw new TypeError('Failed to fetch')
          }
          return response
        }
        const journals: Journal[] = []
        const first = await saveFlights(engine, target, flights, emptyJournal(), (j) => journals.push(j)).catch(
          (error: unknown) => error,
        )
        expect(isApiError(first, 'network.unreachable')).toBe(true)

        fake.respond = respond
        const sentBefore = fake.commands.length
        const { already, journal } = await save(engine, flights, journals.at(-1)!)

        expect(already).toEqual([])
        // Only the lost capture is sent again (and adopted); nothing before it repeats.
        const resent = fake.commands.slice(sentBefore)
        expect(resent.filter((c) => c === 'POST /capture-measurement')).toHaveLength(captures - lostAt)
        expect(resent).not.toContain('POST /open-entry')
        for (const f of flights) {
          for (const { metric, value } of f.values) {
            expect(journal.captured[captureKey(f.sequence, metric)]).toBe(token(value))
          }
        }
      }),
      { numRuns: 30 },
    )
  })

  it('repeats nothing when the journal already has every capture', async () => {
    await fc.assert(
      fc.asyncProperty(plannedFlights, async (flights) => {
        const { fake, engine } = setUp()
        const { journal } = await save(engine, flights, emptyJournal())
        const before = fake.commands.length
        const again = await save(engine, flights, journal)
        expect(again.already).toEqual([])
        expect(fake.commands.slice(before)).toEqual([])
      }),
      { numRuns: 20 },
    )
  })
})

describe('adopting a replayed capture', () => {
  const metric = fc.constantFrom('flightTime', 'touchedByCompetitor')
  const instrument = fc.constantFrom<string | null>(null, 'NZ F3J side')

  // What this device's journal shows for the key: nothing, this very value, or another value.
  const earlier = fc.constantFrom('none', 'same', 'other')

  it('adopts only when SoarScore holds what was sent, or this device sent it before', async () => {
    await fc.assert(
      fc.asyncProperty(
        metric,
        numberValue,
        numberValue,
        flagValue,
        flagValue,
        instrument,
        instrument,
        earlier,
        async (name, storedNumber, sentNumber, storedFlag, sentFlag, storedInstrument, sentInstrument, journalled) => {
          const flag = name === 'touchedByCompetitor'
          const stored = flag ? storedFlag : storedNumber
          const sent = flag ? sentFlag : sentNumber
          const { fake, engine } = setUp([
            {
              id: 'e-1',
              round: 1,
              groupId: 'g-1-1',
              competitorId: 'k-1',
              role: 'Original',
              flights: [
                {
                  sequence: 1,
                  measurements: { [name]: stored },
                  instruments: { [name]: storedInstrument },
                },
              ],
            },
          ])
          const key = captureKey(1, name)
          const other = token(sent, `${sentInstrument ?? ''} (another)`)
          const before = { none: undefined, same: token(sent, sentInstrument), other }[journalled]
          const start: Journal = { ...emptyJournal(), entryId: 'e-1', sent: before ? { [key]: before } : {} }
          const flights: PlannedFlight[] = [
            { sequence: 1, existing: true, values: [{ metric: name, value: sent, instrument: sentInstrument }] },
          ]

          const { already, journal } = await save(engine, flights, start)

          const matches = valuesEqual(sent, stored, sentInstrument, storedInstrument)
          if (matches || journalled === 'same') {
            expect(already).toEqual([])
            expect(journal.captured[key]).toBe(token(sent, sentInstrument))
          } else {
            // Never adopted: SoarScore's value is shown as SoarScore's, and
            // the journal forgets this send (keeping any earlier one) so a
            // retry isn't taken for a replay.
            expect(journal.captured[key]).toBeUndefined()
            expect(journal.sent[key]).toBe(before)
            expect(already).toEqual([
              expect.objectContaining({
                sequence: 1,
                metric: name,
                value: stored,
                instrument: storedInstrument,
                sentValue: sent,
              }),
            ])
          }
          // Whatever happened, the stored value is untouched.
          expect(fake.measurement('e-1', 1, name)).toEqual(stored)
        },
      ),
      { numRuns: 100 },
    )
  })

  it('keeps an earlier send in the journal when a different value meets someone else’s', async () => {
    const { engine } = setUp([
      {
        id: 'e-1',
        round: 1,
        groupId: 'g-1-1',
        competitorId: 'k-1',
        role: 'Original',
        flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 300 } } }],
      },
    ])
    const earlier = token({ kind: 'Number', number: 400 })
    const start: Journal = { ...emptyJournal(), entryId: 'e-1', sent: { '1:flightTime': earlier } }
    const { already, journal } = await save(
      engine,
      [
        {
          sequence: 1,
          existing: true,
          values: [{ metric: 'flightTime', value: { kind: 'Number', number: 420 }, instrument: null }],
        },
      ],
      start,
    )
    expect(already).toHaveLength(1)
    expect(journal.sent['1:flightTime']).toBe(earlier)
    expect(journal.captured['1:flightTime']).toBeUndefined()
  })
})

describe('finding the pilot’s own entry', () => {
  const own: FakeEntry = { id: 'e-own', round: 1, groupId: 'g-1-1', competitorId: 'k-1', role: 'Original', flights: [] }
  // k-1 also flew a dummy in another group of the same task-round: a second `Original` entry.
  const dummy: FakeEntry = {
    id: 'e-dummy',
    round: 1,
    groupId: 'g-1-2',
    competitorId: 'k-1',
    role: 'Original',
    flights: [],
  }

  it('is ambiguous across groups, so a pilot who also flew a dummy has no single entry', async () => {
    const { engine } = setUp([own, dummy])
    const anyGroup = { ...target, groupId: undefined }
    expect(await findOriginalEntry(engine, anyGroup)).toBeUndefined()
  })

  it('takes only the entry in the pilot’s own group when told the group', async () => {
    const { engine } = setUp([own, dummy])
    expect(await findOriginalEntry(engine, { ...target, groupId: 'g-1-1' })).toBe('e-own')
    expect(await findOriginalEntry(engine, { ...target, groupId: 'g-1-2' })).toBe('e-dummy')
  })
})

describe('valuesEqual', () => {
  const value = fc.oneof(numberValue, flagValue)
  const instrument = fc.constantFrom<string | null>(null, 'NZ F3J side', 'Tape measure')

  it('is reflexive and symmetric, and never equates a number with a flag', () => {
    fc.assert(
      fc.property(value, value, instrument, instrument, (a, b, i, j) => {
        expect(valuesEqual(a, a, i, i)).toBe(true)
        expect(valuesEqual(a, b, i, j)).toBe(valuesEqual(b, a, j, i))
        if (a.kind !== b.kind) expect(valuesEqual(a, b, i, j)).toBe(false)
        if (i !== j) expect(valuesEqual(a, a, i, j)).toBe(false)
      }),
    )
  })
})
