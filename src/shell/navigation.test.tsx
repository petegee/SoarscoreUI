import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { localToday } from '../competitions/dates'
import { engineAnswering, json, renderApp, type Respond } from '../test/app'

type Competition = Schema<'CompetitionSummary'>

const pete = { isAuthenticated: true, personId: { value: 'p-pete' }, roles: ['Organiser'], name: 'Pete' }
const tama = { isAuthenticated: true, personId: { value: 'p-tama' }, roles: ['Competitor'], name: 'Tama' }

function daysFromToday(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return localToday(date)
}

function competition(
  id: string,
  name: string,
  startOffset: number,
  endOffset: number,
  capturePolicy: Competition['capturePolicy'],
): Competition {
  return {
    id: { value: id },
    name,
    location: 'Taupō',
    startDate: daysFromToday(startOffset),
    endDate: daysFromToday(endOffset),
    className: 'F5J',
    classContentHash: 'hash',
    state: 'accepted',
    capturePolicy,
  }
}

// Listed out of order on purpose: the page orders them.
const competitions = [
  competition('c-canterbury', 'Canterbury Classic', -30, -29, {
    mode: 'AllowList',
    capturers: [{ value: 'p-aroha' }],
  }),
  competition('c-waikato', 'Waikato Champs', 7, 8, {
    mode: 'AllowList',
    capturers: [{ value: 'p-tama' }],
  }),
  competition('c-rangitikei', 'Rangitīkei Open', 0, 0, { mode: 'AnyRegisteredPerson', capturers: [] }),
  competition('c-taupo', 'Taupō Cup', -1, 0, null),
]

function engineFor(person: typeof pete): Respond {
  return engineAnswering({
    'POST /link-sign-in': () => json({ personId: person.personId }),
    'GET /who-am-i': () => json(person),
    'GET /competitions': () => json(competitions),
  })
}

/** Each competition card's name and the areas it offers, in page order. */
async function cards() {
  const articles = await screen.findAllByRole('article')
  return articles.map((article) => ({
    name: within(article).getByRole('heading').textContent,
    areas: within(article)
      .queryAllByRole('link')
      .map((link) => link.textContent),
  }))
}

function mainNavigation() {
  return within(screen.getByRole('navigation', { name: 'Main' }))
}

describe('navigation', () => {
  it("gives an organiser every area of every competition, today's first, and Organise", async () => {
    renderApp({ respond: engineFor(pete) })

    expect(await cards()).toEqual([
      { name: 'Taupō Cup', areas: ['Score', 'Results', 'Organise'] },
      { name: 'Rangitīkei Open', areas: ['Score', 'Results', 'Organise'] },
      { name: 'Waikato Champs', areas: ['Score', 'Results', 'Organise'] },
      { name: 'Canterbury Classic', areas: ['Score', 'Results', 'Organise'] },
    ])
    expect(mainNavigation().getByRole('link', { name: 'Organise' })).toBeInTheDocument()
  })

  it('gives a competitor Score only where the capture policy admits her, and no Organise', async () => {
    renderApp({ respond: engineFor(tama) })

    expect(await cards()).toEqual([
      { name: 'Taupō Cup', areas: ['Results'] },
      { name: 'Rangitīkei Open', areas: ['Score', 'Results'] },
      { name: 'Waikato Champs', areas: ['Score', 'Results'] },
      { name: 'Canterbury Classic', areas: ['Results'] },
    ])
    expect(mainNavigation().queryByRole('link', { name: 'Organise' })).not.toBeInTheDocument()
  })

  it("opens a competition at its results, with links to the person's other areas", async () => {
    const { router } = renderApp({ respond: engineFor(pete), path: '/competitions/c-taupo' })

    expect(await screen.findByRole('heading', { name: 'Taupō Cup' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/competitions/c-taupo/results')
    const areas = within(screen.getByRole('navigation', { name: 'Competition areas' }))
    expect(areas.getByRole('link', { name: 'Results' })).toHaveAttribute('aria-current', 'page')

    await userEvent.click(areas.getByRole('link', { name: 'Score' }))

    // The Score area itself is src/score/score.test.tsx's business.
    expect(await areas.findByRole('link', { name: 'Score', current: 'page' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/competitions/c-taupo/score')
  })

  it("explains why someone can't score where the capture policy keeps them out", async () => {
    renderApp({ respond: engineFor(tama), path: '/competitions/c-taupo/score' })
    expect(await screen.findByText("You can't enter scores for this competition")).toBeInTheDocument()
    expect(screen.getByText(/Only organisers can enter scores/)).toBeInTheDocument()
  })

  it('names the allow-list when that is what keeps someone out', async () => {
    renderApp({ respond: engineFor(tama), path: '/competitions/c-canterbury/score' })
    expect(await screen.findByText(/Only the people an organiser has listed/)).toBeInTheDocument()
  })

  it('keeps Organise for organisers, even by URL', async () => {
    renderApp({ respond: engineFor(tama), path: '/organise' })
    expect(await screen.findByText('Organising is for organisers')).toBeInTheDocument()
  })

  it("keeps a competition's Organise area for organisers, even by URL", async () => {
    renderApp({ respond: engineFor(tama), path: '/competitions/c-taupo/organise' })
    expect(await screen.findByText('Organising is for organisers')).toBeInTheDocument()
  })

  it("says when a competition doesn't exist", async () => {
    renderApp({ respond: engineFor(tama), path: '/competitions/c-nowhere/results' })
    expect(await screen.findByRole('heading', { name: 'Competition not found' })).toBeInTheDocument()
  })

  it("says when a page doesn't exist", async () => {
    renderApp({ respond: engineFor(tama), path: '/no/such/page' })
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('explains a failed load of the competitions, and tries again on request', async () => {
    let up = false
    const respond: Respond = (request) =>
      !up && new URL(request.url).pathname === '/competitions'
        ? json({ title: 'competitions.unavailable', status: 503 }, 503)
        : engineFor(tama)(request)
    renderApp({ respond })

    expect(await screen.findByText(/couldn't load this \(competitions\.unavailable\)/)).toBeInTheDocument()

    up = true
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('heading', { name: 'Taupō Cup' })).toBeInTheDocument()
  })
})
