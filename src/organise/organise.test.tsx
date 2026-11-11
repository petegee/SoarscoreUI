import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/app'
import { FakeEngine, type FakePerson } from '../test/fakeEngine'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }
const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
const aroha: FakePerson = {
  id: 'p-aroha',
  name: 'Aroha Ngata',
  email: 'aroha@example.org',
  roles: [],
  clubName: 'Taupō MAC',
}
const vera: FakePerson = { id: 'p-vera', name: 'Vera Volunteer', email: 'vera@example.org', roles: [] }

function engine(competition: Partial<ConstructorParameters<typeof FakeEngine>[1]> = {}) {
  return new FakeEngine(pete, {
    people: [tama, aroha, vera],
    competitions: [
      {
        id: 'c-1',
        name: 'Club day',
        competitors: [{ id: 'k-tama', personId: 'p-tama', number: 1, withdrawnAt: null }],
      },
    ],
    ...competition,
  })
}

const setupPath = '/competitions/c-1/organise'

async function search(text: string, label = 'Enter someone') {
  const field = await screen.findByRole('textbox', { name: label })
  await userEvent.clear(field)
  await userEvent.type(field, text)
  await userEvent.click(within(field.closest('form')!).getByRole('button', { name: 'Search' }))
}

function competitorList() {
  return within(screen.getByRole('list', { name: 'Competitors' }))
}

describe('creating a competition', () => {
  it('creates one from the class picker, then opens its setup', async () => {
    const fake = engine()
    const { router } = renderApp({ respond: fake.respond, path: '/organise/new-competition' })

    await userEvent.type(await screen.findByRole('textbox', { name: 'Name' }), 'Spring open')
    await userEvent.type(screen.getByRole('textbox', { name: 'Location' }), 'Taupō')
    await userEvent.click(await screen.findByRole('combobox', { name: /^Class/ }))
    await userEvent.click(
      await screen.findByRole('option', { name: 'F5J · RC Electric Powered Thermal Duration Gliders' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Create' }))

    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/competitions\/c-\d+\/organise$/))
    const created = fake.calls.find((c) => c.path === '/create-competition')
    expect(created?.body).toMatchObject({
      name: 'Spring open',
      location: 'Taupō',
      classContentHash: 'hash-f5j-2026',
    })
    expect(await screen.findByText('No one is entered yet.')).toBeInTheDocument()
  })

  it('keeps earlier class versions apart, under their own heading', async () => {
    renderApp({ respond: engine().respond, path: '/organise/new-competition' })

    await userEvent.click(await screen.findByRole('combobox', { name: /^Class/ }))

    expect(await screen.findByText('Earlier versions')).toBeInTheDocument()
    expect(
      screen.getByRole('option', { name: 'F5J · RC Electric Powered Thermal Duration Gliders (version 2025)' }),
    ).toBeInTheDocument()
  })

  it('is for organisers only', async () => {
    renderApp({ respond: new FakeEngine(tama).respond, path: '/organise/new-competition' })
    expect(await screen.findByText('Organising is for organisers')).toBeInTheDocument()
  })
})

describe("the competition's field", () => {
  it('lists who is entered', async () => {
    renderApp({ respond: engine().respond, path: setupPath })

    await screen.findByRole('list', { name: 'Competitors' })
    expect(competitorList().getByRole('listitem', { name: 'Tama' })).toHaveTextContent('Tama')
    expect(screen.getByText('1 entered')).toBeInTheDocument()
  })

  it('enters a registered person found by name, then shows them as entered', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    await search('aroha')
    await userEvent.click(await screen.findByRole('button', { name: 'Enter Aroha Ngata' }))

    expect(await competitorList().findByRole('listitem', { name: 'Aroha Ngata' })).toHaveTextContent('Aroha Ngata')
    expect(await screen.findByText('Already entered.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'People found' })).not.toBeInTheDocument()
    expect(fake.calls.find((c) => c.path === '/register-competitor')?.body).toEqual({
      competitionId: { value: 'c-1' },
      personId: { value: 'p-aroha' },
    })
  })

  it('enters them by clicking their name, not just the Enter button', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    await search('aroha')
    const found = within(screen.getByRole('list', { name: 'People found' }))
    await userEvent.click(found.getByText('Aroha Ngata').closest('button')!)

    expect(await competitorList().findByRole('listitem', { name: 'Aroha Ngata' })).toHaveTextContent('Aroha Ngata')
    expect(await screen.findByText('Already entered.')).toBeInTheDocument()
    expect(fake.calls.find((c) => c.path === '/register-competitor')?.body).toEqual({
      competitionId: { value: 'c-1' },
      personId: { value: 'p-aroha' },
    })
  })

  it('registers someone new, then enters them as a second action', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    await search('Wiremu Tane')
    await userEvent.click(await screen.findByRole('button', { name: 'Register a new person' }))
    const form = within(screen.getByRole('form', { name: 'Register a new person' }))
    expect(form.getByRole('textbox', { name: 'Name' })).toHaveValue('Wiremu Tane')
    await userEvent.type(form.getByRole('textbox', { name: 'Email' }), 'wiremu@example.org')
    await userEvent.type(form.getByRole('textbox', { name: 'Club' }), 'Taupō MAC')
    await userEvent.click(form.getByRole('button', { name: 'Register' }))

    await userEvent.click(await screen.findByRole('button', { name: 'Enter Wiremu Tane' }))

    expect(await competitorList().findByRole('listitem', { name: 'Wiremu Tane' })).toBeInTheDocument()
    expect(fake.commands).toEqual(['POST /register-person', 'POST /register-competitor'])
    expect(fake.calls.find((c) => c.path === '/register-person')?.body).toEqual({
      name: 'Wiremu Tane',
      contact: { email: 'wiremu@example.org', phone: null, homeCity: null },
      club: { clubName: 'Taupō MAC', membershipNumber: null },
    })
  })

  it('explains, in its own words, an email that is already registered', async () => {
    renderApp({ respond: engine().respond, path: setupPath })

    await search('Someone New')
    await userEvent.click(await screen.findByRole('button', { name: 'Register a new person' }))
    const form = within(screen.getByRole('form', { name: 'Register a new person' }))
    await userEvent.type(form.getByRole('textbox', { name: 'Email' }), 'aroha@example.org')
    await userEvent.click(form.getByRole('button', { name: 'Register' }))

    expect(await screen.findByText(/already registered with that email address/)).toBeInTheDocument()
  })

  it('withdraws a competitor only after confirming', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await screen.findByRole('button', { name: 'Withdraw Tama' }))
    expect(fake.commands).toEqual([])
    await userEvent.click(competitorList().getByRole('button', { name: 'Yes, withdraw' }))

    expect(await competitorList().findByText('Withdrawn')).toBeInTheDocument()
    expect(fake.calls.find((c) => c.path === '/withdraw-competitor')?.body).toEqual({
      competitionId: { value: 'c-1' },
      competitorId: { value: 'k-tama' },
    })
  })

  it('closes entries once the draw is accepted, but still allows withdrawing', async () => {
    renderApp({
      respond: engine({
        competitions: [
          {
            id: 'c-1',
            name: 'Club day',
            drawAccepted: true,
            competitors: [{ id: 'k-tama', personId: 'p-tama', number: 1, withdrawnAt: null }],
          },
        ],
      }).respond,
      path: setupPath,
    })

    expect(await screen.findByText('Entries are closed')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Enter someone' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Withdraw Tama' })).toBeEnabled()
  })
})

describe('who can enter scores', () => {
  it('starts on "anyone registered" when nothing is set, and saves it in one command', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    expect(screen.queryByText('Not chosen yet')).not.toBeInTheDocument()
    expect(await screen.findByRole('radio', { name: /Anyone registered/ })).toBeChecked()

    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Saved.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(fake.calls.find((c) => c.path === '/configure-capture-policy')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      policy: { mode: 'AnyRegisteredPerson', capturers: [] },
    })
  })

  it('saves the competitor modes with an empty capturer list', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await screen.findByRole('radio', { name: 'Only competitors in this competition' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByText('Saved.')
    expect(fake.calls.find((c) => c.path === '/configure-capture-policy')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      policy: { mode: 'CompetitorsOnly', capturers: [] },
    })
  })

  it('saves own-entry-only with an empty capturer list', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await screen.findByRole('radio', { name: 'Pilots enter only their own scores' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByText('Saved.')
    expect(fake.calls.find((c) => c.path === '/configure-capture-policy')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      policy: { mode: 'OwnEntryOnly', capturers: [] },
    })
  })

  it('saves an allow-list of the people chosen', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await screen.findByRole('radio', { name: 'Only the people I list' }))
    await search('aroha', 'Add someone to the list')
    await userEvent.click(await screen.findByRole('button', { name: 'List Aroha Ngata' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByText('Saved.')
    expect(fake.calls.find((c) => c.path === '/configure-capture-policy')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      policy: { mode: 'AllowList', capturers: [{ value: 'p-aroha' }] },
    })
  })

  it('lists them by clicking their name, not just the List button', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await screen.findByRole('radio', { name: 'Only the people I list' }))
    await search('aroha', 'Add someone to the list')
    const found = within(screen.getByRole('list', { name: 'People found' }))
    await userEvent.click(found.getByText('Aroha Ngata').closest('button')!)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByText('Saved.')
    expect(fake.calls.find((c) => c.path === '/configure-capture-policy')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      policy: { mode: 'AllowList', capturers: [{ value: 'p-aroha' }] },
    })
  })

  it('names the people on a saved allow-list, competitors or not', async () => {
    renderApp({
      respond: engine({
        competitions: [
          {
            id: 'c-1',
            name: 'Club day',
            capturePolicy: { mode: 'AllowList', capturers: [{ value: 'p-tama' }, { value: 'p-vera' }] },
            competitors: [{ id: 'k-tama', personId: 'p-tama', number: 1, withdrawnAt: null }],
          },
        ],
      }).respond,
      path: setupPath,
    })

    const listed = within(await screen.findByRole('list', { name: 'People who can enter scores' }))
    expect(listed.getByText('Tama')).toBeInTheDocument()
    expect(await listed.findByText('Vera Volunteer')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('locks who can enter scores once the draw is accepted', async () => {
    renderApp({
      respond: engine({
        competitions: [
          {
            id: 'c-1',
            name: 'Club day',
            drawAccepted: true,
            capturePolicy: { mode: 'AllowList', capturers: [{ value: 'p-tama' }, { value: 'p-vera' }] },
            competitors: [{ id: 'k-tama', personId: 'p-tama', number: 1, withdrawnAt: null }],
          },
        ],
      }).respond,
      path: setupPath,
    })

    const listed = within(await screen.findByRole('list', { name: 'People who can enter scores' }))
    expect(listed.getByText('Tama')).toBeInTheDocument()
    expect(await listed.findByText('Vera Volunteer')).toBeInTheDocument()
    expect(screen.getByText(/who can enter scores can no longer be changed/)).toBeInTheDocument()
    const allowList = screen.getByRole('radio', { name: 'Only the people I list' })
    expect(allowList).toBeChecked()
    expect(allowList).toBeDisabled()
    expect(screen.getByRole('radio', { name: 'Anyone registered' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Save & Draw' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })
})

describe('back-to-back flights', () => {
  it('prevents back-to-backs until changed, saving who allowed them', async () => {
    const fake = engine({
      competitions: [
        {
          id: 'c-1',
          name: 'Club day',
          capturePolicy: { mode: 'AnyRegisteredPerson', capturers: [] },
          competitors: [{ id: 'k-tama', personId: 'p-tama', number: 1, withdrawnAt: null }],
        },
      ],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    const prevent = await screen.findByRole('checkbox', { name: 'Prevent back-to-back flights' })
    expect(prevent).toBeChecked()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()

    await userEvent.click(prevent)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByText('Saved.')
    expect(fake.calls.find((c) => c.path === '/configure-back-to-back-policy')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      allowBackToBacks: true,
      by: 'Pete',
    })
  })

  it('shows an allowed policy as the saved choice, with nothing to save', async () => {
    renderApp({
      respond: engine({
        competitions: [
          {
            id: 'c-1',
            name: 'Club day',
            allowBackToBacks: true,
            capturePolicy: { mode: 'AnyRegisteredPerson', capturers: [] },
            competitors: [{ id: 'k-tama', personId: 'p-tama', number: 1, withdrawnAt: null }],
          },
        ],
      }).respond,
      path: setupPath,
    })

    expect(await screen.findByRole('checkbox', { name: 'Prevent back-to-back flights' })).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('locks the choice once a draw exists, since it would only shape the next draw', async () => {
    renderApp({
      respond: engine({
        competitions: [
          {
            id: 'c-1',
            name: 'Club day',
            phase: { status: 'drawn', rounds: [] },
            capturePolicy: { mode: 'AnyRegisteredPerson', capturers: [] },
            competitors: [{ id: 'k-tama', personId: 'p-tama', number: 1, withdrawnAt: null }],
          },
        ],
      }).respond,
      path: setupPath,
    })

    expect(await screen.findByText('Prevented.')).toBeInTheDocument()
    expect(screen.getByText(/only shape the next draw/)).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Prevent back-to-back flights' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })
})

describe('the retired global Organise area', () => {
  it('redirects to the competitions list, where an organiser can start one', async () => {
    const { router } = renderApp({ respond: engine().respond, path: '/organise' })

    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(await screen.findByRole('link', { name: 'New competition' })).toHaveAttribute(
      'href',
      '/organise/new-competition',
    )
  })
})
