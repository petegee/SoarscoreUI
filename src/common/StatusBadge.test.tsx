// A state reads the same wherever it is met (shared-status-and-headings.md
// WI-1, WI-2): one badge per state, and the screen's own title styled above
// the competition's name.

import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/app'
import { FakeEngine, type FakePerson } from '../test/fakeEngine'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }
const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }

function open(person: FakePerson, path: string) {
  const fake = new FakeEngine(person, {
    people: [pete, tama].filter((p) => p !== person),
    competitions: [
      {
        id: 'c-1',
        name: 'Club day',
        capturePolicy: { mode: 'CompetitorsOnly', capturers: [] },
        competitors: [{ id: 'k-tama', personId: tama.id, number: 1, withdrawnAt: null }],
        phase: { status: 'accepted', rounds: [{ taskRef: 'F5J', groups: [['k-tama']] }] },
      },
    ],
  })
  renderApp({ respond: fake.respond, path })
}

/**
 * The badge holding `word` inside `element`: how it looks, as Mantine writes it.
 * No role or text carries a colour, so this reads Mantine's class and variable.
 */
function badge(element: HTMLElement, word: string) {
  const root = within(element).getByText(word).closest<HTMLElement>('.mantine-Badge-root')
  if (!root) throw new Error(`“${word}” is not in a badge`)
  return { variant: root.dataset.variant, background: root.style.getPropertyValue('--badge-bg') }
}

const BLUE = { variant: 'light', background: 'var(--mantine-color-blue-light)' }

describe('a drawn task-round', () => {
  it('is blue on My draw', async () => {
    open(tama, '/competitions/c-1/my-draw')
    expect(badge(await screen.findByRole('article'), 'Drawn')).toEqual(BLUE)
  })

  it('is the same blue on Run the day', async () => {
    open(pete, '/competitions/c-1/organise/day')
    const list = await screen.findByRole('navigation', { name: 'Task-rounds' })
    expect(badge(list, 'Drawn')).toEqual(BLUE)
  })
})

describe('a pilot not recorded', () => {
  it('is said plainly, not as a warning', async () => {
    open(tama, '/competitions/c-1/enter')
    const list = await screen.findByRole('navigation', { name: 'Not recorded yet' })
    expect(badge(list, 'Not recorded').variant).toBe('default')
    expect(badge(list, 'Not recorded').background).not.toContain('red')
  })
})

describe('headings', () => {
  it('styles the screen’s title above the competition’s name', async () => {
    open(tama, '/competitions/c-1/my-draw')
    const title = await screen.findByRole('heading', { level: 2, name: 'My draw' })
    const competition = screen.getByRole('heading', { level: 1, name: 'Club day' })
    expect(title.style.getPropertyValue('--title-fz')).toBe('var(--mantine-h3-font-size)')
    expect(competition.style.getPropertyValue('--title-fz')).toBe('var(--mantine-h5-font-size)')
  })
})
