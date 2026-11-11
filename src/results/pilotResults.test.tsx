import { cleanup, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/app'
import { FakeEngine, type FakeCompetition, type FakePerson, type FakePhase } from '../test/fakeEngine'

const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
const aroha: FakePerson = { id: 'p-aroha', name: 'Aroha', email: 'aroha@example.org', roles: [] }
const kiri: FakePerson = { id: 'p-kiri', name: 'Kiri', email: 'kiri@example.org', roles: [] }

const field = () =>
  [tama, aroha, kiri].map((person, i) => ({
    id: `k-${person.name.toLowerCase()}`,
    personId: person.id,
    number: i + 1,
    withdrawnAt: null as string | null,
  }))

const accepted = (): FakePhase => ({
  status: 'accepted',
  rounds: [
    { taskRef: 'F5J', groups: [['k-tama', 'k-aroha']] },
    { taskRef: 'F5J', groups: [['k-tama', 'k-kiri']] },
  ],
})

/** Round 1 is scored; round 2 is not. */
const entries = () => [
  {
    id: 'e-1',
    round: 1,
    groupId: 'g-1-1',
    competitorId: 'k-tama',
    role: 'Original' as const,
    flights: [
      {
        sequence: 1,
        measurements: {
          flightTime: { kind: 'Number' as const, number: 512 },
          landingDistance: { kind: 'Number' as const, number: 2 },
        },
      },
    ],
  },
]

const standings: FakeCompetition['standings'] = [
  { competitorId: 'k-kiri', score: 1979.1873141724479, placing: 1 },
  { competitorId: 'k-tama', score: 1000, placing: 2 },
  { competitorId: 'k-aroha', score: 1000, placing: 2 },
]

function engine(competition: Partial<FakeCompetition> = {}, me: FakePerson = tama) {
  return new FakeEngine(me, {
    people: [tama, aroha, kiri].filter((person) => person.id !== me.id),
    competitions: [
      {
        id: 'c-1',
        name: 'Club day',
        competitors: field(),
        phase: accepted(),
        capturePolicy: { mode: 'CompetitorsOnly', capturers: [] },
        standings,
        entries: entries(),
        ...competition,
      },
    ],
  })
}

const pilot = '/competitions/c-1/results/pilot/k-tama'

function roundRow(name: RegExp) {
  const table = screen.getByRole('table', { name: 'Pilot results' })
  return within(table)
    .getAllByRole('row')
    .find((row) => within(row).queryByText(name) !== null)!
}

describe('the pilot’s breakdown (competitor-draw-and-standings.md WI-6)', () => {
  it('shows the pilot’s name, place and the engine’s total', async () => {
    renderApp({ respond: engine().respond, path: pilot })

    expect(await screen.findByRole('heading', { name: 'Tama' })).toBeInTheDocument()
    expect(screen.getByText('=2nd · 1000')).toBeInTheDocument()
  })

  it('shows the engine’s raw and normalised score per round, and no per-round total', async () => {
    renderApp({ respond: engine().respond, path: pilot })

    expect(await screen.findByRole('table', { name: 'Pilot results' })).toBeInTheDocument()
    expect(within(roundRow(/Round 1/)).getByText('Raw 514 · Score 1000')).toBeInTheDocument()
    // Nothing adds the rounds together: no combined figure anywhere.
    expect(screen.queryByText('1514')).not.toBeInTheDocument()
    expect(screen.queryByText('2000')).not.toBeInTheDocument()
  })

  it('says a round with no result, and a withdrawn pilot, in the engine’s words', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: pilot })
    expect(await screen.findByRole('table', { name: 'Pilot results' })).toBeInTheDocument()
    expect(within(roundRow(/Round 2/)).getByText('Not recorded')).toBeInTheDocument()

    const withdrawn = engine()
    withdrawn.firstCompetition.competitors!.find((c) => c.id === 'k-tama')!.withdrawnAt = '2026-10-03T01:00:00Z'
    cleanup()
    renderApp({ respond: withdrawn.respond, path: pilot })
    expect(await screen.findByText(/· Withdrawn/)).toBeInTheDocument()
  })

  it('reads a score refusal per round, and an auth refusal on the standings as a load failure', async () => {
    renderApp({ respond: engine({ scoreRefusal: 'score.reflightRequiresRuling' }).respond, path: pilot })
    expect(await screen.findByText('Waiting on a ruling')).toBeInTheDocument()

    cleanup()
    renderApp({ respond: engine({ scoreRefusal: 'auth.notAuthenticated' }).respond, path: pilot })
    expect(await screen.findByText(/Your sign-in has expired/)).toBeInTheDocument()
  })

  it('says so when the competitor id names nobody on the roster', async () => {
    renderApp({ respond: engine().respond, path: '/competitions/c-1/results/pilot/k-nobody' })
    expect(await screen.findByRole('heading', { name: 'Pilot not found' })).toBeInTheDocument()
  })
})
