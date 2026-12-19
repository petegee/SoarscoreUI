// A pilot's reflight entries on their Score page (reflights.md WI-4): each live
// reflight entry gets its own capture form, saved to that entry and kept apart
// from the Original's draft, and an annulled one isn't offered.

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/app'
import { DURATION_METRICS, FakeEngine, type FakeCompetition, type FakePerson, type FakePhase } from '../test/fakeEngine'
import { draftKey } from './draft'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }
const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
const aroha: FakePerson = { id: 'p-aroha', name: 'Aroha', email: 'aroha@example.org', roles: [] }
const kiri: FakePerson = { id: 'p-kiri', name: 'Kiri', email: 'kiri@example.org', roles: [] }
const mere: FakePerson = { id: 'p-mere', name: 'Mere', email: 'mere@example.org', roles: [] }

const field = () =>
  [tama, aroha, kiri, mere].map((person, i) => ({
    id: `k-${person.name.toLowerCase()}`,
    personId: person.id,
    number: i + 1,
    withdrawnAt: null as string | null,
  }))

/** Round 1 with a third, reflight group that Tama and Mere fly in. */
const phaseWithReflightGroup = (): FakePhase => ({
  status: 'accepted',
  rounds: [
    {
      taskRef: 'F5J',
      groups: [
        ['k-tama', 'k-aroha'],
        ['k-kiri', 'k-mere'],
        ['k-tama', 'k-mere'],
      ],
    },
  ],
})

function engine(competition: Partial<FakeCompetition> = {}) {
  const fake = new FakeEngine(pete, {
    people: [tama, aroha, kiri, mere],
    competitions: [
      {
        id: 'c-1',
        name: 'Club day',
        competitors: field(),
        phase: phaseWithReflightGroup(),
        ...competition,
      },
    ],
  })
  // Tama's Original, flown in group 1 with no flight values yet.
  fake.firstCompetition.entries!.push({
    id: 'e-orig',
    round: 1,
    groupId: 'g-1-1',
    competitorId: 'k-tama',
    role: 'Original',
    flights: [{ sequence: 1, measurements: {} }],
  })
  // Tama's reflight, Entitled, in the appended group 3, with its first flight waiting on values.
  fake.firstCompetition.entries!.push({
    id: 'e-refl',
    round: 1,
    groupId: 'g-1-3',
    competitorId: 'k-tama',
    role: 'Entitled',
    flights: [{ sequence: 1, measurements: {} }],
  })
  return fake
}

const tamaR1 = '/competitions/c-1/score/0/1/1/k-tama'
const reflight = /^Reflight entry: Entitled to re-fly$/

describe('a pilot’s reflight entries', () => {
  it('gives each live reflight entry its own capture form beside the Original’s', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const section = within(await screen.findByRole('region', { name: reflight }))
    expect(section.getByRole('heading', { name: 'Reflight: Entitled to re-fly' })).toBeInTheDocument()
    // A recorded entry's form starts collapsed (CaptureForm).
    await userEvent.click(section.getByRole('button', { name: /^Additional / }))
    expect(section.getByRole('group', { name: 'Flight 1' })).toBeInTheDocument()
  }, 20_000)

  it('saves a reflight flight to that reflight entry, not the Original', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const section = within(await screen.findByRole('region', { name: reflight }))
    await userEvent.click(section.getByRole('button', { name: /^Additional / }))
    const flight = within(await section.findByRole('group', { name: 'Flight 1' }))
    await user.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '0{Enter}')
    await user.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '45{Enter}')

    await waitFor(() => expect(fake.measurement('e-refl', 1, 'flightTime')).toEqual({ kind: 'Number', number: 45 }))
    expect(fake.measurement('e-orig', 1, 'flightTime')).toBeUndefined()
  }, 20_000)

  it('keeps a reflight form’s draft apart from the Original’s', () => {
    const ref = { competitionId: 'c-1', phaseOrdinal: 0, roundOrdinal: 1, taskRoundOrdinal: 1 }
    expect(draftKey(ref, 'k-tama', 'e-refl')).not.toBe(draftKey(ref, 'k-tama'))
    expect(draftKey(ref, 'k-tama', 'e-refl')).not.toBe(draftKey(ref, 'k-tama', 'e-other'))
  })

  it('doesn’t offer an annulled reflight entry', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.find((e) => e.id === 'e-refl')!.annulled = true
    renderApp({ respond: fake.respond, path: tamaR1 })

    await userEvent.click(await screen.findByRole('button', { name: /^Additional / }))
    await screen.findByRole('group', { name: 'Flight 1' })
    expect(screen.queryByRole('region', { name: reflight })).not.toBeInTheDocument()
  })
})

describe('a fresh reflight entry (reflight-entry-capture.md WI-1)', () => {
  /** The organiser's grant opens the reflight entry; it holds no flights yet. */
  function freshEngine(competition: Partial<FakeCompetition> = {}) {
    const fake = engine(competition)
    fake.firstCompetition.entries!.find((e) => e.id === 'e-refl')!.flights = []
    return fake
  }
  const single = {
    classPhase: {
      tasks: [
        {
          code: 'S',
          name: 'Single flight',
          metrics: DURATION_METRICS,
          flights: { $kind: 'single' as const },
          maxLaunches: 1,
        },
      ],
    },
    phase: {
      status: 'accepted' as const,
      rounds: [
        {
          taskRef: 'S',
          groups: [
            ['k-tama', 'k-aroha'],
            ['k-kiri', 'k-mere'],
            ['k-tama', 'k-mere'],
          ],
        },
      ],
    },
  }

  it('offers the form directly, not a closed disclosure saying nothing is missing', async () => {
    renderApp({ respond: freshEngine().respond, path: tamaR1 })

    const section = within(await screen.findByRole('region', { name: reflight }))
    expect(await section.findByRole('group', { name: 'Flight 1' })).toBeVisible()
    expect(section.getByRole('heading', { name: 'Record flights' })).toBeInTheDocument()
    expect(section.queryByRole('button', { name: /^Additional / })).not.toBeInTheDocument()
    expect(section.queryByText(/Nothing is missing/)).not.toBeInTheDocument()
    // An entry with no flights has no value to correct.
    expect(section.queryByRole('button', { name: /^Correct a recorded value/ })).not.toBeInTheDocument()
  }, 20_000)

  it('saves a multi-flight class’s first flight with a Saved notice', async () => {
    const user = userEvent.setup()
    const fake = freshEngine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const section = within(await screen.findByRole('region', { name: reflight }))
    const flight = within(await section.findByRole('group', { name: 'Flight 1' }))
    await user.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '0')
    await user.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '30{Enter}')

    await waitFor(() => expect(fake.measurement('e-refl', 1, 'flightTime')).toEqual({ kind: 'Number', number: 30 }))
    expect(await section.findByRole('status')).toHaveTextContent('Saved')
  }, 20_000)

  it('offers a single-flight class’s one flight, and saves it with a Saved notice', async () => {
    const user = userEvent.setup()
    const fake = freshEngine(single)
    renderApp({ respond: fake.respond, path: tamaR1 })

    const section = within(await screen.findByRole('region', { name: reflight }))
    const flight = within(await section.findByRole('group', { name: 'Flight 1' }))
    expect(section.queryByRole('button', { name: /^Additional / })).not.toBeInTheDocument()
    await user.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '0')
    await user.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '45{Enter}')

    await waitFor(() => expect(fake.measurement('e-refl', 1, 'flightTime')).toEqual({ kind: 'Number', number: 45 }))
    expect(fake.measurement('e-orig', 1, 'flightTime')).toBeUndefined()
    expect(await section.findByRole('status')).toHaveTextContent('Saved')
  }, 20_000)
})
