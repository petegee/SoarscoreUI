// Accessibility assertions on the key screens (engineering-rigour.md WI-6),
// so what the WI-8 axe pass fixed stays fixed. Each screen renders through
// the whole app inside the real theme (`src/theme.ts`, via renderApp), and
// axe-core checks the document.
//
// jsdom lays nothing out and computes no colours, so axe can't judge
// contrast here: the `color-contrast` rule is off in these tests. Contrast
// is the theme's job (WI-8 measured it in a browser, both colour schemes);
// re-check it in the browser when the theme changes.

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axe from 'axe-core'
import { beforeAll, describe, expect, it } from 'vitest'
import indexHtml from '../../index.html?raw'
import { engineAnswering, fakeAuth, renderApp } from './app'
import { FakeEngine, type FakeCompetition, type FakePerson } from './fakeEngine'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }
const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
const aroha: FakePerson = { id: 'p-aroha', name: 'Aroha', email: 'aroha@example.org', roles: [] }
const kiri: FakePerson = { id: 'p-kiri', name: 'Kiri', email: 'kiri@example.org', roles: [] }
const mere: FakePerson = { id: 'p-mere', name: 'Mere', email: 'mere@example.org', roles: [] }

const field = [tama, aroha, kiri, mere].map((person, i) => ({
  id: `k-${person.name.toLowerCase()}`,
  personId: person.id,
  number: i + 1,
  withdrawnAt: null,
}))

const rounds = [
  {
    taskRef: 'F5J',
    groups: [
      ['k-tama', 'k-aroha'],
      ['k-kiri', 'k-mere'],
    ],
  },
  {
    taskRef: 'F5J',
    groups: [
      ['k-aroha', 'k-kiri'],
      ['k-mere', 'k-tama'],
    ],
  },
]

function engine(competition: Partial<FakeCompetition> = {}) {
  return new FakeEngine(pete, {
    people: [tama, aroha, kiri, mere],
    competitions: [{ id: 'c-1', name: 'Club day', competitors: field, ...competition }],
  })
}

/** axe's findings on the whole document, as `rule: target` lines for a readable failure. */
async function violations(off: string[] = []): Promise<string[]> {
  const result = await axe.run(document, {
    // jsdom computes no colours (see the note at the top).
    rules: Object.fromEntries(['color-contrast', ...off].map((rule) => [rule, { enabled: false }])),
  })
  return result.violations.flatMap((v) => v.nodes.map((node) => `${v.id} (${v.impact}): ${node.target.join(' ')}`))
}

describe('accessibility of the key screens (axe, contrast excepted)', () => {
  // The page's language comes from index.html, which jsdom never loads: take it from there.
  beforeAll(() => {
    const lang = new DOMParser().parseFromString(indexHtml, 'text/html').documentElement.lang
    document.documentElement.lang = lang
  })

  it('the signed-out landing', async () => {
    renderApp({ auth: fakeAuth({ status: 'signedOut' }), respond: engineAnswering({}) })
    await screen.findByRole('button', { name: 'Sign in' })

    expect(await violations()).toEqual([])
  })

  it('the person menu, open, with its build id', async () => {
    renderApp({ respond: engine().respond })
    await userEvent.click(await screen.findByRole('button', { name: 'Pete' }))
    await screen.findByRole('menu')

    // Mantine's Menu puts a focus sentinel (role="presentation" with a
    // tabindex) inside role="menu", which aria-required-children refuses. It
    // is Mantine's markup, not ours: kanban/tech-debt.md, "Mantine's open
    // Menu fails axe's aria-required-children".
    expect(await violations(['aria-required-children'])).toEqual([])
  })

  it('the Score pilot page, its capture form with a flag metric', async () => {
    const fake = engine({ phase: { status: 'accepted', rounds } })
    renderApp({ respond: fake.respond, path: '/competitions/c-1/score/0/1/1/k-tama' })
    const flight = await screen.findByRole('group', { name: 'Flight 1' })
    // The flag's three choices (engineering-rigour.md WI-1), named by its metric.
    expect(within(flight).getByRole('radiogroup', { name: 'Touched by competitor' })).toBeInTheDocument()

    expect(await violations()).toEqual([])
  })

  it('the capture form with its problems marked', async () => {
    const fake = engine({ phase: { status: 'accepted', rounds } })
    renderApp({ respond: fake.respond, path: '/competitions/c-1/score/0/1/1/k-tama' })
    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '75')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByRole('alert', { name: 'Not sent' })

    expect(await violations()).toEqual([])
  })

  it('Results standings', async () => {
    const fake = engine({
      phase: { status: 'accepted', rounds },
      standings: [
        { competitorId: 'k-kiri', score: 1979.19, placing: 1 },
        { competitorId: 'k-tama', score: 1000, placing: 2 },
        { competitorId: 'k-aroha', score: 1000, placing: 2 },
        { competitorId: 'k-mere', score: 0, placing: null },
      ],
    })
    renderApp({ respond: fake.respond, path: '/competitions/c-1/results' })
    await screen.findByRole('table', { name: 'Standings' })

    expect(await violations()).toEqual([])
  })

  it('a pilot group', async () => {
    const fake = new FakeEngine(pete, {
      people: [tama, aroha],
      pilotGroups: [{ id: 'pg-1', ownerId: pete.id, name: 'Regulars', memberIds: [tama.id, aroha.id] }],
    })
    renderApp({ respond: fake.respond, path: '/organise/pilot-groups/pg-1' })
    await screen.findByRole('list', { name: 'Members of Regulars' })

    expect(await violations()).toEqual([])
  })

  it('a person, asking before a sign-in is linked', async () => {
    const fake = new FakeEngine(pete, { people: [tama] })
    renderApp({ respond: fake.respond, path: `/organise/people/${tama.id}` })
    await userEvent.type(await screen.findByRole('textbox', { name: 'User ID' }), 'facebook|1')
    await userEvent.click(screen.getByRole('button', { name: 'Link sign-in' }))
    await screen.findByRole('button', { name: 'Yes, link it' })

    expect(await violations()).toEqual([])
  })

  it('entering from a pilot group', async () => {
    const fake = new FakeEngine(pete, {
      people: [tama, aroha],
      competitions: [{ id: 'c-1', name: 'Club day' }],
      pilotGroups: [{ id: 'pg-1', ownerId: pete.id, name: 'Regulars', memberIds: [tama.id, aroha.id] }],
    })
    renderApp({ respond: fake.respond, path: '/competitions/c-1/organise/field' })
    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Enter from a pilot group' }), 'pg-1')
    await screen.findByRole('list', { name: 'Members of Regulars' })

    expect(await violations()).toEqual([])
  })

  it('the Details & settings page', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: '/competitions/c-1/organise' })
    await screen.findByRole('heading', { name: 'Details & settings' })

    expect(await violations()).toEqual([])
  })

  it('the Teams & protection groups page', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: '/competitions/c-1/organise/teams' })
    await screen.findByRole('heading', { name: 'Teams & protection groups' })

    expect(await violations()).toEqual([])
  })

  it('draw review', async () => {
    const fake = engine({ phase: { status: 'drawn', rounds } })
    renderApp({ respond: fake.respond, path: '/competitions/c-1/organise/draw' })
    await screen.findByText('Waiting for your decision')

    expect(await violations()).toEqual([])
  })

  it('the competitor’s own standings', async () => {
    const fake = new FakeEngine(tama, {
      people: [pete, aroha, kiri, mere],
      competitions: [
        {
          id: 'c-1',
          name: 'Club day',
          competitors: field,
          phase: { status: 'accepted', rounds },
          capturePolicy: { mode: 'CompetitorsOnly', capturers: [] },
          standings: [
            { competitorId: 'k-kiri', score: 1979.19, placing: 1 },
            { competitorId: 'k-tama', score: 1000, placing: 2 },
            { competitorId: 'k-aroha', score: 1000, placing: 2 },
          ],
        },
      ],
    })
    renderApp({ respond: fake.respond, path: '/competitions/c-1/results' })
    await screen.findByRole('table', { name: 'Standings' })

    expect(await violations()).toEqual([])
  })

  it('the competitor’s own draw', async () => {
    const fake = new FakeEngine(tama, {
      people: [pete, aroha, kiri, mere],
      competitions: [
        {
          id: 'c-1',
          name: 'Club day',
          competitors: field,
          phase: { status: 'accepted', rounds },
          capturePolicy: { mode: 'CompetitorsOnly', capturers: [] },
        },
      ],
    })
    renderApp({ respond: fake.respond, path: '/competitions/c-1/my-draw' })
    await screen.findAllByRole('article')

    expect(await violations()).toEqual([])
  })

  it('a pilot’s breakdown', async () => {
    const fake = engine({ phase: { status: 'accepted', rounds } })
    renderApp({ respond: fake.respond, path: '/competitions/c-1/results/pilot/k-tama' })
    await screen.findByRole('table', { name: 'Pilot results' })

    expect(await violations()).toEqual([])
  })
})
