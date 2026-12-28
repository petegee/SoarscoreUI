import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/app'
import { FakeEngine, type FakePerson } from '../test/fakeEngine'
import { pageTitle } from './pageTitle'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }
const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
const aroha: FakePerson = { id: 'p-aroha', name: 'Aroha', email: 'aroha@example.org', roles: [] }

function engine() {
  return new FakeEngine(pete, {
    people: [tama, aroha],
    competitions: [
      {
        id: 'c-1',
        name: 'Winter series',
        competitors: [
          { id: 'k-tama', personId: tama.id, number: 1, withdrawnAt: null },
          { id: 'k-aroha', personId: aroha.id, number: 2, withdrawnAt: null },
        ],
        phase: { status: 'accepted', rounds: [{ taskRef: 'F5J', groups: [['k-tama', 'k-aroha']] }] },
      },
    ],
    pilotGroups: [{ id: 'pg-1', ownerId: pete.id, name: 'Regulars', memberIds: [tama.id] }],
  })
}

describe('page titles (engineering-rigour.md WI-8)', () => {
  it('names the page, then where it sits, then the app', () => {
    expect(pageTitle(['Tama', 'Round 2 · Distance', 'Winter series'])).toBe(
      'Tama · Round 2 · Distance · Winter series · SoarScore',
    )
    expect(pageTitle([undefined, 'Score', null, 'Winter series'])).toBe('Score · Winter series · SoarScore')
    expect(pageTitle([])).toBe('SoarScore')
  })

  it.each([
    ['/', 'Competitions · SoarScore'],
    ['/organise', 'Competitions · SoarScore'],
    ['/organise/pilot-groups', 'Pilot groups · SoarScore'],
    ['/organise/pilot-groups/pg-1', 'Regulars · Pilot groups · SoarScore'],
    ['/organise/people', 'People · SoarScore'],
    ['/organise/people/p-tama', 'Tama · People · SoarScore'],
    ['/competitions/c-1/results', 'Results · Winter series · SoarScore'],
    ['/competitions/c-1/organise/draw', 'Draw · Winter series · SoarScore'],
    ['/competitions/c-1/organise/day', 'Run the day · Winter series · SoarScore'],
    ['/competitions/c-1/organise/close', 'Close · Winter series · SoarScore'],
    ['/competitions/c-1/score/0/1/1', 'Round 1 - Thermal duration · Enter scores · Winter series · SoarScore'],
    ['/competitions/c-1/score/0/1/1/k-tama', 'Tama · Round 1 - Thermal duration · Winter series · SoarScore'],
    ['/nowhere', 'Page not found · SoarScore'],
  ])('%s is titled "%s"', async (path, title) => {
    renderApp({ respond: engine().respond, path })
    await waitFor(() => expect(document.title).toBe(title))
  })

  it('titles a missing competition as not found', async () => {
    renderApp({ respond: engine().respond, path: '/competitions/c-gone/results' })
    expect(await screen.findByRole('heading', { name: 'Competition not found' })).toBeInTheDocument()
    expect(document.title).toBe('Competition not found · SoarScore')
  })
})

describe('route announcer (engineering-rigour.md WI-8)', () => {
  const announced = (title: string) => screen.queryAllByRole('status').some((region) => region.textContent === title)

  it('announces nothing and takes no focus on the first load, then announces each new page', async () => {
    renderApp({ respond: engine().respond, path: '/' })
    await waitFor(() => expect(document.title).toBe('Competitions · SoarScore'))
    expect(await screen.findByRole('switch', { name: 'Show all competitions' })).toBeInTheDocument()
    expect(announced('Competitions · SoarScore')).toBe(false)
    expect(document.activeElement).toBe(document.body)

    // Everything the announcer ever says, to catch a stale title in passing.
    const said: string[] = []
    const observer = new MutationObserver(() => {
      for (const region of screen.queryAllByRole('status')) if (region.textContent) said.push(region.textContent)
    })
    observer.observe(document.body, { subtree: true, childList: true, characterData: true })

    await userEvent.click(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Pilot groups' }),
    )
    await waitFor(() => expect(announced('Pilot groups · SoarScore')).toBe(true))
    expect(said).not.toContain('Competitions · SoarScore')
    observer.disconnect()

    await userEvent.click(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Competitions' }),
    )
    await waitFor(() => expect(announced('Competitions · SoarScore')).toBe(true))
  })
})
