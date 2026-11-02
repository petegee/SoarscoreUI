// The organiser's rulings on a pilot's entry (organiser-day-board.md WI-3),
// through the pilot's Score page over the fake engine: annulling an entry and
// recording a penalty against it, each one command, and what the page shows
// afterwards.

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { renderApp, type Respond } from '../test/app'
import { DURATION_METRICS, FakeEngine, type FakeCompetition, type FakePerson } from '../test/fakeEngine'
import { at } from '../test/must'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }
const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
const aroha: FakePerson = { id: 'p-aroha', name: 'Aroha', email: 'aroha@example.org', roles: [] }

const PENALTIES = [
  {
    infractionType: 'Unsafe flying',
    effects: [{ effect: 'DeductPoints' as const, points: 100 }],
    permittedScopes: null,
  },
  {
    infractionType: 'Early launch',
    effects: [{ effect: 'ZeroFlight' as const }],
    permittedScopes: ['Flight' as const],
  },
  {
    infractionType: 'Unsporting conduct',
    effects: [{ effect: 'Disqualify' as const }],
    permittedScopes: ['Competition' as const],
  },
]

function engine(competition: Partial<FakeCompetition> = {}, me: FakePerson = pete) {
  return new FakeEngine(me, {
    people: [pete, tama, aroha].filter((p) => p.id !== me.id),
    competitions: [
      {
        id: 'c-1',
        name: 'Club day',
        competitors: [
          { id: 'k-tama', personId: tama.id, number: 1, withdrawnAt: null },
          { id: 'k-aroha', personId: aroha.id, number: 2, withdrawnAt: null },
        ],
        phase: { status: 'accepted', rounds: [{ taskRef: 'F5J', groups: [['k-tama', 'k-aroha']] }] },
        classPhase: {
          tasks: [{ code: 'F5J', name: 'Thermal duration', metrics: DURATION_METRICS }],
          penalties: PENALTIES,
        },
        capturePolicy: { mode: 'AnyRegisteredPerson', capturers: [] },
        entries: [
          {
            id: 'e-tama',
            round: 1,
            groupId: 'g-1-1',
            competitorId: 'k-tama',
            role: 'Original',
            flights: [
              {
                sequence: 1,
                measurements: {
                  flightTime: { kind: 'Number', number: 400 },
                  landingDistance: { kind: 'Number', number: 2 },
                },
              },
            ],
          },
        ],
        ...competition,
      },
    ],
  })
}

const tamaR1 = '/competitions/c-1/score/0/1/1/k-tama'

/** The fake engine, except that `path` is refused with `code`, as the real engine would. */
function refusing(fake: FakeEngine, path: string, code: string, status = 400): Respond {
  return (request) =>
    new URL(request.url).pathname === path
      ? new Response(JSON.stringify({ title: code, status }), {
          status,
          headers: { 'Content-Type': 'application/problem+json' },
        })
      : fake.respond(request)
}

const commands = (fake: FakeEngine) =>
  fake.calls.filter((c) => c.method === 'POST' && c.path !== '/link-sign-in').map((c) => [c.path, c.body])

async function rulings() {
  return within(await screen.findByRole('region', { name: 'Rulings' }))
}

afterEach(() => window.localStorage.clear())

describe('annulling an entry', () => {
  it('sends one annul-entry with the reason and who ruled, then shows the entry annulled and the pilot unrecorded', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const section = await rulings()
    await user.click(section.getByRole('button', { name: 'Annul this entry' }))
    await user.click(section.getByRole('button', { name: 'Yes, annul' }))
    expect(section.getByRole('alert')).toHaveTextContent('Say why. The reason is kept as the ruling.')
    expect(commands(fake)).toEqual([])

    expect(section.getByText('Recorded as Pete.')).toBeInTheDocument()
    await user.type(section.getByRole('textbox', { name: /Reason/ }), 'Flew in the wrong group')
    await user.click(section.getByRole('button', { name: 'Yes, annul' }))

    expect(await section.findByRole('group', { name: 'Entry annulled' })).toHaveTextContent('Flew in the wrong group')
    expect(section.getByText(/^By Pete, /)).toBeInTheDocument()
    expect(commands(fake)).toEqual([
      ['/annul-entry', { entryRef: { value: 'e-tama' }, reason: 'Flew in the wrong group', by: 'Pete' }],
    ])
    await waitFor(() => expect(screen.getAllByText('Not recorded').length).toBeGreaterThan(0))
    expect(section.queryByRole('button', { name: /Annul/ })).not.toBeInTheDocument()
  })

  it('isn’t offered to a scorer who isn’t an organiser', async () => {
    renderApp({ respond: engine({}, tama).respond, path: tamaR1 })
    expect(await screen.findByRole('heading', { name: 'Tama' })).toBeInTheDocument()
    await screen.findByText('Recorded')
    expect(screen.queryByRole('region', { name: 'Rulings' })).not.toBeInTheDocument()
  })

  it.each([
    ['auth.forbidden', 403, 'Only organisers can do this.'],
    ['annulEntry.byRequired', 400, 'Give your name so the record shows who did this.'],
  ])('explains the engine’s %s refusal', async (code, status, words) => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: refusing(fake, '/annul-entry', code, status), path: tamaR1 })

    const section = await rulings()
    await user.click(section.getByRole('button', { name: 'Annul this entry' }))
    await user.type(section.getByRole('textbox', { name: /Reason/ }), 'Wrong group')
    await user.click(section.getByRole('button', { name: 'Yes, annul' }))

    expect(await section.findByRole('alert')).toHaveTextContent(words)
  })

  it('shows an entry annulled earlier with its reason', async () => {
    const fake = engine()
    const entry = at(fake.firstCompetition.entries!, 0)
    entry.annulled = true
    entry.annulment = { reason: 'Protest upheld', by: 'Jury' }
    renderApp({ respond: fake.respond, path: tamaR1 })

    const section = await rulings()
    expect(section.getByRole('group', { name: 'Entry annulled' })).toHaveTextContent('Protest upheld')
    expect(section.getByText(/^By Jury, /)).toBeInTheDocument()
  })
})

describe('a penalty on an entry', () => {
  it('offers the class’s penalties an entry can take, and records one in one command', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const section = await rulings()
    await user.click(section.getByRole('button', { name: 'Record a penalty on this entry' }))
    const penalty = section.getByRole('combobox', { name: 'Penalty' })
    expect(
      within(penalty)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Unsafe flying', 'Early launch'])

    await user.selectOptions(section.getByRole('combobox', { name: 'Applies to' }), 'Entry')
    await user.click(section.getByRole('button', { name: 'Record penalty' }))

    expect(await section.findByRole('status')).toHaveTextContent('Recorded: Unsafe flying, Entry, as Pete.')
    expect(commands(fake)).toEqual([
      [
        '/record-entry-penalty',
        {
          entryRef: { value: 'e-tama' },
          infractionType: 'Unsafe flying',
          scope: 'Entry',
          flightSequence: null,
          by: 'Pete',
        },
      ],
    ])
    expect(at(fake.firstCompetition.entries!, 0).penalties).toEqual([
      { infractionType: 'Unsafe flying', scope: 'Entry', by: 'Pete' },
    ])
  })

  it('names the only scope a penalty allows instead of offering a choice', async () => {
    const user = userEvent.setup()
    renderApp({ respond: engine().respond, path: tamaR1 })

    const section = await rulings()
    await user.click(section.getByRole('button', { name: 'Record a penalty on this entry' }))
    await user.selectOptions(section.getByRole('combobox', { name: 'Penalty' }), 'Early launch')
    expect(section.getByText('Applies to: Flight')).toBeInTheDocument()
    expect(section.queryByRole('combobox', { name: 'Applies to' })).not.toBeInTheDocument()
  })

  it('explains the engine’s refusal when the entry was annulled meanwhile', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const section = await rulings()
    await user.click(section.getByRole('button', { name: 'Record a penalty on this entry' }))
    at(fake.firstCompetition.entries!, 0).annulled = true
    await user.click(section.getByRole('button', { name: 'Record penalty' }))

    expect(await section.findByRole('alert')).toHaveTextContent(
      'This entry has been annulled, so nothing more can be recorded against it.',
    )
  })
})
