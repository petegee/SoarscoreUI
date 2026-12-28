// Prepare as a settings section (director-prepare-and-draw.md WI-1, WI-2,
// WI-4): the sub-menu, the three sub-pages' composition, and the one-Save
// settings exception on Details & settings (law 5, LADR-0001). Field's own
// coverage is in field.test.tsx; the teams' panels keep their own files.

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/app'
import { FakeEngine, type FakeCompetition, type FakeParameter, type FakePerson } from '../test/fakeEngine'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }
const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
const aroha: FakePerson = { id: 'p-aroha', name: 'Aroha', email: 'aroha@example.org', roles: [] }

const GROUP_SIZE: FakeParameter[] = [
  { name: 'groupSize', kind: 'Number', unit: null, defaultValue: null, allowedValues: [], boundAt: 'CompetitionSetup' },
]

function engine(competition: Partial<FakeCompetition> = {}) {
  return new FakeEngine(pete, {
    people: [tama, aroha],
    competitions: [{ id: 'c-1', name: 'Club day', competitors: [], ...competition }],
  })
}

const detailsPath = '/competitions/c-1/organise'
const fieldPath = '/competitions/c-1/organise/field'
const teamsPath = '/competitions/c-1/organise/teams'

describe('the Prepare sub-menu', () => {
  it('offers Details & settings, Field and Teams, marking the current one', async () => {
    renderApp({ respond: engine().respond, path: detailsPath })

    const nav = within(await screen.findByRole('navigation', { name: 'Prepare' }))
    expect(nav.getByRole('link', { name: 'Details & settings' })).toHaveAttribute('href', detailsPath)
    expect(nav.getByRole('link', { name: 'Field' })).toHaveAttribute('href', fieldPath)
    expect(nav.getByRole('link', { name: 'Teams & protection groups' })).toHaveAttribute('href', teamsPath)
    expect(nav.getByRole('link', { name: 'Details & settings' })).toHaveAttribute('data-active', 'true')
    expect(nav.getByRole('link', { name: 'Field' })).not.toHaveAttribute('data-active')
  })

  it('marks the Field page current on its own URL', async () => {
    renderApp({ respond: engine().respond, path: fieldPath })

    const nav = within(await screen.findByRole('navigation', { name: 'Prepare' }))
    expect(nav.getByRole('link', { name: 'Field' })).toHaveAttribute('data-active', 'true')
    expect(nav.getByRole('link', { name: 'Details & settings' })).not.toHaveAttribute('data-active')
    // The router's own marking highlights a link too (screen-polish.md WI-1).
    expect(nav.getByRole('link', { name: 'Field' })).toHaveAttribute('aria-current', 'page')
    expect(nav.getByRole('link', { name: 'Details & settings' })).not.toHaveAttribute('aria-current')
  })

  it('is for organisers only', async () => {
    renderApp({
      respond: new FakeEngine(tama, { competitions: [{ id: 'c-1', name: 'Club day' }] }).respond,
      path: fieldPath,
    })
    expect(await screen.findByText('Organising is for organisers')).toBeInTheDocument()
  })
})

describe('the Prepare pages', () => {
  it('Details & settings carries the class values and the one Save', async () => {
    renderApp({ respond: engine({ parameters: GROUP_SIZE }).respond, path: detailsPath })

    expect(await screen.findByRole('heading', { name: 'Details & settings' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Class values' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('Field carries the competitors table', async () => {
    renderApp({
      respond: engine({
        competitors: [{ id: 'k-tama', personId: 'p-tama', number: 1, withdrawnAt: null }],
      }).respond,
      path: fieldPath,
    })

    expect(await screen.findByRole('heading', { name: 'Field' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Competitors' })).toBeInTheDocument()
  })

  it('Teams carries the scoring teams and the protection groups', async () => {
    renderApp({ respond: engine().respond, path: teamsPath })

    expect(await screen.findByRole('heading', { name: 'Teams & protection groups' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Scoring teams' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Protection groups' })).toBeInTheDocument()
  })
})

describe('the Details & settings one Save (law 5 settings exception)', () => {
  it('sends nothing when nothing changed', async () => {
    const fake = engine({ parameters: GROUP_SIZE, capturePolicy: { mode: 'CompetitorsOnly', capturers: [] } })
    renderApp({ respond: fake.respond, path: detailsPath })

    await screen.findByRole('group', { name: 'Value groupSize' })
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(fake.commands).toEqual([])
  })

  it('sends one command per changed setting', async () => {
    const fake = engine({
      parameters: GROUP_SIZE,
      capturePolicy: { mode: 'CompetitorsOnly', capturers: [] },
    })
    renderApp({ respond: fake.respond, path: detailsPath })

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    await userEvent.type(within(group).getByRole('textbox', { name: 'groupSize' }), '6')
    await userEvent.click(screen.getByRole('radio', { name: 'Organisers only' }))
    // The default draft is "prevent"; unchecking asks the engine to allow them.
    await userEvent.click(screen.getByRole('checkbox', { name: 'Prevent back-to-back flights' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByText('Saved.')
    expect(fake.commands).toEqual([
      'POST /bind-parameter',
      'POST /configure-capture-policy',
      'POST /configure-back-to-back-policy',
    ])
  })

  it('sends only the one command for a single changed setting', async () => {
    const fake = engine({
      parameters: GROUP_SIZE,
      parameterBindings: [{ parameterName: 'groupSize', boundValue: { kind: 'Number', number: 6 }, by: 'Pete' }],
      capturePolicy: { mode: 'CompetitorsOnly', capturers: [] },
    })
    renderApp({ respond: fake.respond, path: detailsPath })

    await screen.findByRole('group', { name: 'Value groupSize' })
    await userEvent.click(screen.getByRole('checkbox', { name: 'Prevent back-to-back flights' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByText('Saved.')
    expect(fake.commands).toEqual(['POST /configure-back-to-back-policy'])
  })

  it('shows a refusal against its own setting', async () => {
    // The bind is refused as frozen: the draw was accepted between typing and Save.
    const fake = engine({ parameters: GROUP_SIZE, capturePolicy: { mode: 'CompetitorsOnly', capturers: [] } })
    renderApp({ respond: fake.respond, path: detailsPath })

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    await userEvent.type(within(group).getByRole('textbox', { name: 'groupSize' }), '6')
    fake.firstCompetition.phase = { status: 'accepted', rounds: [] }
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await within(group).findByRole('alert')).toHaveTextContent(/accepted, so setup values/)
  })
})
