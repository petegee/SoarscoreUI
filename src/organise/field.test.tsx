// Prepare · Field (director-prepare-and-draw.md WI-3): the competition's
// competitors as a sortable table, entering people and withdrawing them. One
// /register-competitor per person, one /withdraw-competitor. The pilot-group
// picker's own coverage lives in pilotGroups.test.tsx, which drives this page.

import { screen, within } from '@testing-library/react'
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

const fieldPath = '/competitions/c-1/organise/field'

async function search(text: string, label = 'Enter someone') {
  const field = await screen.findByRole('textbox', { name: label })
  await userEvent.clear(field)
  await userEvent.type(field, text)
  await userEvent.click(within(field.closest('form')!).getByRole('button', { name: 'Search' }))
}

function competitorTable() {
  return within(screen.getByRole('table', { name: 'Competitors' }))
}

/** The data rows, in table order (skipping the header row). */
function rows() {
  return competitorTable().getAllByRole('row').slice(1)
}

describe("the competition's field", () => {
  it('lists who is entered, in a table', async () => {
    renderApp({ respond: engine().respond, path: fieldPath })

    await screen.findByRole('table', { name: 'Competitors' })
    expect(rows()).toHaveLength(1)
    expect(rows()[0]).toHaveTextContent('Tama')
    expect(rows()[0]).toHaveTextContent('Entered')
    expect(screen.getByText('1 entered')).toBeInTheDocument()
  })

  it('sorts by number at first, and by name on request', async () => {
    renderApp({
      respond: engine({
        competitions: [
          {
            id: 'c-1',
            name: 'Club day',
            competitors: [
              { id: 'k-aroha', personId: 'p-aroha', number: 2, withdrawnAt: null },
              { id: 'k-tama', personId: 'p-tama', number: 1, withdrawnAt: null },
            ],
          },
        ],
      }).respond,
      path: fieldPath,
    })

    await screen.findByRole('table', { name: 'Competitors' })
    // By number: Tama (1) before Aroha (2).
    expect(rows()[0]).toHaveTextContent('Tama')
    expect(rows()[1]).toHaveTextContent('Aroha Ngata')
    expect(screen.getByRole('columnheader', { name: 'Number' })).toHaveAttribute('aria-sort', 'ascending')
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'none')

    await userEvent.click(screen.getByRole('button', { name: 'Name' }))

    // By name: Aroha before Tama.
    expect(rows()[0]).toHaveTextContent('Aroha Ngata')
    expect(rows()[1]).toHaveTextContent('Tama')
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'ascending')
    expect(screen.getByRole('columnheader', { name: 'Number' })).toHaveAttribute('aria-sort', 'none')
  })

  it('enters a registered person found by name, then shows them as entered', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: fieldPath })

    await search('aroha')
    await userEvent.click(await screen.findByRole('button', { name: 'Enter Aroha Ngata' }))

    expect(rows().map((row) => row.textContent)).toEqual(
      expect.arrayContaining([expect.stringContaining('Aroha Ngata')]),
    )
    expect(await screen.findByText('Already entered.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'People found' })).not.toBeInTheDocument()
    expect(fake.calls.find((c) => c.path === '/register-competitor')?.body).toEqual({
      competitionId: { value: 'c-1' },
      personId: { value: 'p-aroha' },
    })
  })

  it('enters them by clicking their name, not just the Enter button', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: fieldPath })

    await search('aroha')
    const found = within(screen.getByRole('list', { name: 'People found' }))
    await userEvent.click(found.getByText('Aroha Ngata').closest('button')!)

    expect(await screen.findByText('Already entered.')).toBeInTheDocument()
    expect(fake.calls.find((c) => c.path === '/register-competitor')?.body).toEqual({
      competitionId: { value: 'c-1' },
      personId: { value: 'p-aroha' },
    })
  })

  it('registers someone new, then enters them as a second action', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: fieldPath })

    await search('Wiremu Tane')
    await userEvent.click(await screen.findByRole('button', { name: 'Register a new person' }))
    const form = within(screen.getByRole('form', { name: 'Register a new person' }))
    expect(form.getByRole('textbox', { name: 'Name' })).toHaveValue('Wiremu Tane')
    await userEvent.type(form.getByRole('textbox', { name: 'Email' }), 'wiremu@example.org')
    await userEvent.type(form.getByRole('textbox', { name: 'Club' }), 'Taupō MAC')
    await userEvent.click(form.getByRole('button', { name: 'Register' }))

    await userEvent.click(await screen.findByRole('button', { name: 'Enter Wiremu Tane' }))

    expect(rows().map((row) => row.textContent)).toEqual(
      expect.arrayContaining([expect.stringContaining('Wiremu Tane')]),
    )
    expect(fake.commands).toEqual(['POST /register-person', 'POST /register-competitor'])
    expect(fake.calls.find((c) => c.path === '/register-person')?.body).toEqual({
      name: 'Wiremu Tane',
      contact: { email: 'wiremu@example.org', phone: null, homeCity: null },
      club: { clubName: 'Taupō MAC', membershipNumber: null },
    })
  })

  it('explains, in its own words, an email that is already registered', async () => {
    renderApp({ respond: engine().respond, path: fieldPath })

    await search('Someone New')
    await userEvent.click(await screen.findByRole('button', { name: 'Register a new person' }))
    const form = within(screen.getByRole('form', { name: 'Register a new person' }))
    await userEvent.type(form.getByRole('textbox', { name: 'Email' }), 'aroha@example.org')
    await userEvent.click(form.getByRole('button', { name: 'Register' }))

    expect(await screen.findByText(/already registered with that email address/)).toBeInTheDocument()
  })

  it('withdraws a competitor only after confirming', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: fieldPath })

    await userEvent.click(await screen.findByRole('button', { name: 'Withdraw Tama' }))
    expect(fake.commands).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Yes, withdraw Tama' }))

    expect(await competitorTable().findByText('Withdrawn')).toBeInTheDocument()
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
      path: fieldPath,
    })

    expect(await screen.findByText('Entries are closed')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Enter someone' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Withdraw Tama' })).toBeEnabled()
  })

  it('is for organisers only', async () => {
    renderApp({
      respond: new FakeEngine(tama, { competitions: [{ id: 'c-1', name: 'Club day' }] }).respond,
      path: fieldPath,
    })
    expect(await screen.findByText('Organising is for organisers')).toBeInTheDocument()
  })
})
