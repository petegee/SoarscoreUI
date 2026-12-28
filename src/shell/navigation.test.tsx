import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { localToday } from '../competitions/dates'
import { engineAnswering, json, renderApp, type Respond } from '../test/app'
import { at } from '../test/must'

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
  overrides: Partial<Competition> = {},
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
    organiserRef: null,
    ...overrides,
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
  competition('c-rangitikei', 'Rangitīkei Open', 0, 0, { mode: 'AllowList', capturers: [{ value: 'p-tama' }] }),
  competition('c-taupo', 'Taupō Cup', -1, 0, null),
]

function engineFor(person: typeof pete): Respond {
  return engineAnswering({
    'POST /link-sign-in': () => json({ personId: person.personId }),
    'GET /who-am-i': () => json(person),
    'GET /competitions': () => json(competitions),
    'GET /my-competitions': () => json([]),
  })
}

/** The list opens on the person's own competitions; this asks for every one. */
async function showAll() {
  await userEvent.click(await screen.findByRole('switch', { name: 'Show all competitions' }))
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
  it('gives an organiser every area of every competition, newest first, and the globals', async () => {
    renderApp({ respond: engineFor(pete), path: '/competitions' })
    await showAll()

    expect(await cards()).toEqual([
      { name: 'Waikato Champs', areas: ['Enter scores', 'Results', 'Organise'] },
      { name: 'Rangitīkei Open', areas: ['Enter scores', 'Results', 'Organise'] },
      { name: 'Taupō Cup', areas: ['Enter scores', 'Results', 'Organise'] },
      { name: 'Canterbury Classic', areas: ['Enter scores', 'Results', 'Organise'] },
    ])
    expect(mainNavigation().getByRole('link', { name: 'Competitions' })).toHaveAttribute('aria-current', 'page')
    expect(mainNavigation().getByRole('link', { name: 'Pilot groups' })).toBeInTheDocument()
    expect(mainNavigation().queryByRole('link', { name: 'Organise' })).not.toBeInTheDocument()
  })

  it('gives a competitor Enter scores only where the capture policy admits her, and no Organise', async () => {
    renderApp({ respond: engineFor(tama), path: '/competitions' })
    await showAll()

    expect(await cards()).toEqual([
      { name: 'Waikato Champs', areas: ['Enter scores', 'Results'] },
      { name: 'Rangitīkei Open', areas: ['Enter scores', 'Results'] },
      { name: 'Taupō Cup', areas: ['Results'] },
      { name: 'Canterbury Classic', areas: ['Results'] },
    ])
    expect(mainNavigation().queryByRole('link', { name: 'Organise' })).not.toBeInTheDocument()
  })

  it('opens a competition at its results, with the director navigation', async () => {
    const { router } = renderApp({ respond: engineFor(pete), path: '/competitions/c-taupo' })

    expect(await screen.findByRole('heading', { name: 'Taupō Cup' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/competitions/c-taupo/results')
    const main = within(await screen.findByRole('navigation', { name: 'Main' }))
    expect(main.getByRole('link', { name: 'Run the day' })).toHaveAttribute(
      'href',
      '/competitions/c-taupo/organise/day',
    )
    expect(main.getByRole('link', { name: 'Results' })).toHaveAttribute('href', '/competitions/c-taupo/results')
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

  it('redirects the retired global Organise area to the competitions list', async () => {
    renderApp({ respond: engineFor(pete), path: '/organise' })
    expect(await screen.findByRole('heading', { name: 'Competitions' })).toBeInTheDocument()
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
    renderApp({ respond, path: '/competitions' })
    await showAll()

    expect(await screen.findByText(/couldn't load this \(competitions\.unavailable\)/)).toBeInTheDocument()

    up = true
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('heading', { name: 'Taupō Cup' })).toBeInTheDocument()
  })
})

describe('the competitor capture policies', () => {
  function engineWithField(
    who: typeof tama,
    policy: Competition['capturePolicy'],
    competitors: { personId: string; withdrawnAt?: string | null }[],
  ): Respond {
    const summary = competition('c-field', 'Field Day', 0, 0, policy)
    return engineAnswering({
      'POST /link-sign-in': () => json({ personId: who.personId }),
      'GET /who-am-i': () => json(who),
      'GET /competitions': () => json([summary]),
      'GET /my-competitions': () => json([]),
      'GET /competition': () =>
        json({
          competition: {
            id: { value: 'c-field' },
            capturePolicy: policy,
            phases: [],
            competitors: competitors.map((c, i) => ({
              id: { value: `k-${i}` },
              personRef: { value: c.personId },
              competitorNumber: i + 1,
              registeredAt: '2026-10-01T00:00:00Z',
              withdrawnAt: c.withdrawnAt ?? null,
            })),
          },
        }),
    })
  }

  const competitorsOnly = { mode: 'CompetitorsOnly', capturers: [] } as Competition['capturePolicy']
  const ownEntryOnly = { mode: 'OwnEntryOnly', capturers: [] } as Competition['capturePolicy']

  it('shows Enter scores on the card optimistically: the list carries no field', async () => {
    renderApp({ respond: engineWithField(tama, competitorsOnly, [{ personId: 'p-aroha' }]), path: '/competitions' })
    await showAll()

    expect(await cards()).toEqual([{ name: 'Field Day', areas: ['Enter scores', 'Results'] }])
  })

  it('admits a live competitor to Enter scores under both competitor modes', async () => {
    for (const policy of [competitorsOnly, ownEntryOnly]) {
      renderApp({
        respond: engineWithField(tama, policy, [{ personId: 'p-tama' }]),
        path: '/competitions/c-field/score',
      })
      expect(await screen.findByText('No draw yet')).toBeInTheDocument()
      cleanup()
    }
  })

  it('refuses someone outside the field, naming the competitors-only gate', async () => {
    renderApp({
      respond: engineWithField(tama, competitorsOnly, [{ personId: 'p-aroha' }]),
      path: '/competitions/c-field/score',
    })

    expect(await screen.findByText("You can't enter scores for this competition")).toBeInTheDocument()
    expect(screen.getByText(/Only competitors entered in this competition/)).toBeInTheDocument()
  })

  it('refuses a withdrawn competitor as withdrawn', async () => {
    renderApp({
      respond: engineWithField(tama, ownEntryOnly, [{ personId: 'p-tama', withdrawnAt: '2026-10-03T01:00:00Z' }]),
      path: '/competitions/c-field/score',
    })

    expect(await screen.findByText("You can't enter scores for this competition")).toBeInTheDocument()
    expect(screen.getByText(/You have withdrawn from this competition/)).toBeInTheDocument()
  })
})

describe('filtering the competitions', () => {
  const tamaCanScore = { mode: 'AllowList', capturers: [{ value: 'p-tama' }] } as Competition['capturePolicy']

  function filtered(overrides: Partial<Competition>[], extra: Competition[] = [], who: typeof pete = tama): Respond {
    const list = [
      competition('c-waikato', 'Waikato Champs', 7, 8, tamaCanScore),
      ...extra,
      ...overrides.map((o, i) => competition(`c-${i}`, `Special ${i}`, -10, -9, tamaCanScore, o)),
    ]
    return engineAnswering({
      'POST /link-sign-in': () => json({ personId: who.personId }),
      'GET /who-am-i': () => json(who),
      'GET /competitions': () => json(list),
      'GET /my-competitions': () => json([]),
    })
  }

  // The bar folds for a competitor (WI-10); open it before using its fields.
  async function openFilters() {
    await userEvent.click(await screen.findByRole('button', { name: 'Filter' }))
    await screen.findByLabelText('Location')
  }

  it('offers location, date range and class, none set at first', async () => {
    renderApp({ respond: filtered([]), path: '/competitions' })
    await showAll()

    expect(await screen.findByText('Waikato Champs')).toBeInTheDocument()
    await openFilters()
    expect(screen.getByLabelText('Location')).toHaveValue('')
    expect(screen.getByLabelText('From')).toHaveValue('')
    expect(screen.getByLabelText('To')).toHaveValue('')
    expect(screen.getByRole('combobox', { name: 'Class' })).toHaveValue('All classes')
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()
  })

  it('narrows by part of the location, ignoring case', async () => {
    renderApp({ respond: filtered([{ location: 'Wellington' }]), path: '/competitions' })
    await showAll()

    await screen.findByText('Waikato Champs')
    await openFilters()
    await userEvent.type(screen.getByLabelText('Location'), 'well')

    expect(screen.queryByText('Waikato Champs')).not.toBeInTheDocument()
    expect(await screen.findByText('Special 0')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument()
  })

  it('narrows by the class exactly', async () => {
    renderApp({
      respond: filtered(
        [{ className: 'F3K' }, { className: 'F3K' }],
        [competition('c-f5j', 'An F5J one', 5, 6, tamaCanScore)],
      ),
      path: '/competitions',
    })
    await showAll()

    await screen.findByText('Waikato Champs')
    await openFilters()
    await userEvent.click(screen.getByRole('combobox', { name: 'Class' }))
    await userEvent.click(screen.getByRole('option', { name: 'F3K' }))

    expect(screen.getByText('Special 0')).toBeInTheDocument()
    expect(screen.getByText('Special 1')).toBeInTheDocument()
    expect(screen.queryByText('An F5J one')).not.toBeInTheDocument()
    expect(screen.queryByText('Waikato Champs')).not.toBeInTheDocument()
  })

  it('narrows to competitions overlapping the date range', async () => {
    const ranSeptember = { startDate: '2026-09-27', endDate: '2026-09-28' }
    renderApp({ respond: filtered([ranSeptember, ranSeptember]), path: '/competitions' })
    await showAll()

    await screen.findByText('Waikato Champs')
    await openFilters()
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-09-01' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-09-30' } })

    // Both Specials ran within September; Waikato is next week.
    expect(await screen.findByText('Special 0')).toBeInTheDocument()
    expect(screen.getByText('Special 1')).toBeInTheDocument()
    expect(screen.queryByText('Waikato Champs')).not.toBeInTheDocument()
  })

  it('clears every filter together', async () => {
    renderApp({ respond: filtered([{ location: 'Wellington' }]), path: '/competitions' })
    await showAll()

    await screen.findByText('Waikato Champs')
    await openFilters()
    await userEvent.type(screen.getByLabelText('Location'), 'well')
    // jsdom's date inputs don't take typed text, so the date is set directly.
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2020-01-01' } })
    await userEvent.click(screen.getByRole('combobox', { name: 'Class' }))
    await userEvent.click(screen.getByRole('option', { name: 'F5J' }))

    await userEvent.click(at(screen.getAllByRole('button', { name: 'Clear filters' }), 0))

    expect(await screen.findByText('Waikato Champs')).toBeInTheDocument()
    expect(screen.getByLabelText('Location')).toHaveValue('')
    expect(screen.getByLabelText('From')).toHaveValue('')
    expect(screen.getByRole('combobox', { name: 'Class' })).toHaveValue('All classes')
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()
  })

  it('says so, and offers clearing, when nothing matches', async () => {
    renderApp({ respond: filtered([]), path: '/competitions' })
    await showAll()

    await screen.findByText('Waikato Champs')
    await openFilters()
    await userEvent.type(screen.getByLabelText('Location'), 'nowhere at all')

    expect(await screen.findByText(/No competitions match those filters/)).toBeInTheDocument()

    await userEvent.click(at(screen.getAllByRole('button', { name: 'Clear filters' }), 0))

    expect(await screen.findByText('Waikato Champs')).toBeInTheDocument()
  })
})

describe('paging the competitions', () => {
  const tamaCanScore = { mode: 'AllowList', capturers: [{ value: 'p-tama' }] } as Competition['capturePolicy']

  function twelve(): Respond {
    const list = Array.from({ length: 12 }, (_, i) =>
      competition(`c-${i}`, `Season ${i}`, 100 - i, 100 - i, tamaCanScore),
    )
    return engineAnswering({
      'POST /link-sign-in': () => json({ personId: tama.personId }),
      'GET /who-am-i': () => json(tama),
      'GET /competitions': () => json(list),
      'GET /my-competitions': () => json([]),
    })
  }

  it('shows the first ten newest first, and the rest on page two', async () => {
    renderApp({ respond: twelve(), path: '/competitions' })
    await showAll()

    const articles = await screen.findAllByRole('article')
    expect(articles).toHaveLength(10)
    expect(within(at(articles, 0)).getByRole('heading').textContent).toBe('Season 0')
    expect(within(at(articles, 9)).getByRole('heading').textContent).toBe('Season 9')

    await userEvent.click(screen.getByRole('button', { name: 'Page 2' }))

    const rest = await screen.findAllByRole('article')
    expect(rest).toHaveLength(2)
    expect(within(at(rest, 0)).getByRole('heading').textContent).toBe('Season 10')
    expect(within(at(rest, 1)).getByRole('heading').textContent).toBe('Season 11')
  })

  it('returns to page one when a filter changes', async () => {
    renderApp({ respond: twelve(), path: '/competitions' })
    await showAll()

    await screen.findAllByRole('article')
    await userEvent.click(screen.getByRole('button', { name: 'Page 2' }))
    expect(await screen.findByRole('heading', { name: 'Season 10' })).toBeInTheDocument()

    // Every competition still matches, so only the reset (not the clamp) can
    // bring back page one.
    await userEvent.click(await screen.findByRole('button', { name: 'Filter' }))
    await userEvent.type(await screen.findByLabelText('Location'), 'taup')

    const articles = await screen.findAllByRole('article')
    expect(articles).toHaveLength(10)
    expect(within(at(articles, 0)).getByRole('heading').textContent).toBe('Season 0')
    expect(screen.getByRole('button', { name: 'Page 1, current' })).toBeInTheDocument()
  })
})

// jsdom (31+) applies @media rules at its fixed 1024 px viewport, so the
// organiser's phone bar (`hiddenFrom="sm"`) is rendered but display:none here.
// Queries for it and its contents pass `hidden: true`.
describe('the competitor frame (competitor-shell.md WI-4, WI-5)', () => {
  const policy: Competition['capturePolicy'] = { mode: 'CompetitorsOnly', capturers: [] }

  function engineWith(id: string, who: typeof tama, enteredIn: string[], capturePolicy = policy): Respond {
    const day = competition(id, 'Field Day', 0, 0, capturePolicy)
    const record = {
      id: { value: id },
      name: 'Field Day',
      location: 'Taupō',
      startDate: day.startDate,
      endDate: day.endDate,
      evaluatorVersion: '1',
      competitors: enteredIn.map((personId, i) => ({
        id: { value: `k-${i}` },
        personRef: { value: personId },
        competitorNumber: i + 1,
        registeredAt: '2026-10-01T00:00:00Z',
        withdrawnAt: null,
      })),
      phases: [],
      adoptedRules: {
        definition: {
          name: '',
          version: '',
          reflight: { entitledScores: 'BetterOf', othersScore: 'BetterOf' },
          phases: [],
          parameters: [],
          penalties: [],
        },
        sourceClassId: '',
        sourceVersion: '',
        adoptedAt: '',
      },
      parameterBindings: [],
      declaredInstruments: null,
      protectionGroups: [],
      scoringTeams: [],
      scoringTeamMemberships: [],
      teamClassification: null,
      protectionGroupMemberships: [],
      capturePolicy,
      allowBackToBacks: false,
      finalisations: [],
      penalties: [],
    }
    return engineAnswering({
      'POST /link-sign-in': () => json({ personId: who.personId }),
      'GET /who-am-i': () => json(who),
      'GET /competitions': () => json([day]),
      'GET /my-competitions': () => json([]),
      'GET /competition': () => json({ competition: record, pairwiseCoOccurrence: [] }),
      'GET /competition-roster': () =>
        json({
          competitionRef: { value: id },
          entries: enteredIn.map((_personId, i) => ({
            competitorRef: { value: `k-${i}` },
            competitorNumber: i + 1,
            name: who.name ?? `Competitor ${i + 1}`,
            withdrawn: false,
          })),
        }),
      'GET /competition-result': () => json({ scores: [] }),
      'GET /competition-pending-tie-breaks': () => json({ ties: [] }),
      'GET /competition-team-result': () => json({ derived: null, declared: null }),
    })
  }

  it('gives a live competitor the bottom tabs and no burger', async () => {
    renderApp({ respond: engineWith('c-field', tama, ['p-tama']), path: '/competitions/c-field/enter' })

    const tabs = await screen.findByRole('navigation', { name: 'Competition' })
    expect(within(tabs).getByRole('link', { name: 'Enter' })).toHaveAttribute('href', '/competitions/c-field/enter')
    expect(within(tabs).getByRole('link', { name: 'My draw' })).toHaveAttribute('href', '/competitions/c-field/my-draw')
    // The tab is named for the area it opens: Results.
    expect(within(tabs).getByRole('link', { name: 'Results' })).toHaveAttribute('href', '/competitions/c-field/results')
    expect(screen.queryByRole('button', { name: 'Open navigation' })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
    // The list stays reachable from the header logo.
    expect(screen.getByRole('link', { name: /SoarScore/ })).toHaveAttribute('href', '/competitions')
  })

  it('resolves the competitor draw, standings and pilot breakdown routes to their pages', async () => {
    const engine = () => engineWith('c-field', tama, ['p-tama'])

    const { router } = renderApp({ respond: engine(), path: '/competitions/c-field/my-draw' })
    expect(await screen.findByRole('heading', { name: 'My draw' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/competitions/c-field/my-draw')
    cleanup()

    const standings = renderApp({ respond: engine(), path: '/competitions/c-field/standings' })
    expect(await screen.findByRole('heading', { name: 'Standings' })).toBeInTheDocument()
    expect(standings.router.state.location.pathname).toBe('/competitions/c-field/results')
    cleanup()

    renderApp({ respond: engine(), path: '/competitions/c-field/results/pilot/k-0' })
    expect(await screen.findByRole('heading', { name: 'Tama' })).toBeInTheDocument()
  })

  it('gives an organiser the side navigation and the competitor tabs', async () => {
    renderApp({ respond: engineWith('c-field', pete, []), path: '/competitions/c-field/enter' })

    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Competition', hidden: true })).toBeInTheDocument()
  })

  it("gives an organiser who also competes the organiser frame, with an 'Enter my scores' link", async () => {
    renderApp({ respond: engineWith('c-field', pete, ['p-pete']), path: '/competitions/c-field/enter' })

    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Competition', hidden: true })).toBeInTheDocument()
    const areas = await screen.findByRole('navigation', { name: 'Competition areas' })
    expect(within(areas).getByRole('link', { name: 'Enter my scores' })).toHaveAttribute(
      'href',
      '/competitions/c-field/enter',
    )
  })

  it('greys out My draw for an organiser who is not competing', async () => {
    renderApp({ respond: engineWith('c-field', pete, []), path: '/competitions/c-field/organise/day' })
    const bar = within(await screen.findByRole('navigation', { name: 'Competition', hidden: true }))
    expect(await bar.findByRole('button', { name: 'My draw', hidden: true })).toBeDisabled()
    expect(bar.queryByRole('link', { name: 'My draw', hidden: true })).not.toBeInTheDocument()
  })

  it('keeps My draw a link for an organiser who also competes', async () => {
    renderApp({ respond: engineWith('c-field', pete, ['p-pete']), path: '/competitions/c-field/enter' })
    const bar = within(await screen.findByRole('navigation', { name: 'Competition', hidden: true }))
    expect(await bar.findByRole('link', { name: 'My draw', hidden: true })).toBeInTheDocument()
  })

  it('hides the area tabs for an own-first competitor', async () => {
    renderApp({ respond: engineWith('c-field', tama, ['p-tama']), path: '/competitions/c-field/enter' })

    await screen.findByRole('heading', { name: 'Your entries' })
    expect(screen.queryByRole('navigation', { name: 'Competition areas' })).not.toBeInTheDocument()
  })

  it('keeps the area tabs (and no own-entry link) for someone not entered', async () => {
    renderApp({ respond: engineWith('c-field', tama, []), path: '/competitions/c-field/enter' })

    const areas = await screen.findByRole('navigation', { name: 'Competition areas' })
    expect(within(areas).getByRole('link', { name: 'Results' })).toBeInTheDocument()
    expect(within(areas).queryByRole('link', { name: 'Enter my scores' })).not.toBeInTheDocument()
  })

  it('gives an organiser inside a competition the director sidebar, the stage marker and the phone bar', async () => {
    renderApp({ respond: engineWith('c-field', pete, []), path: '/competitions/c-field/organise/day' })

    const main = within(await screen.findByRole('navigation', { name: 'Main' }))
    expect(main.getByRole('link', { name: 'Competitions' })).toBeInTheDocument()
    // The competitions list isn't current while inside one.
    expect(main.getByRole('link', { name: 'Competitions' })).not.toHaveAttribute('aria-current')
    expect(main.getByRole('link', { name: 'Pilot groups' })).toBeInTheDocument()
    expect(main.getByRole('link', { name: 'Prepare' })).toBeInTheDocument()
    expect(main.getByRole('link', { name: 'Run the day' })).toHaveAttribute(
      'href',
      '/competitions/c-field/organise/day',
    )
    expect(main.getByRole('link', { name: 'Close' })).toHaveAttribute('href', '/competitions/c-field/organise/close')
    expect(main.getByRole('link', { name: 'Results' })).toHaveAttribute('href', '/competitions/c-field/results')

    // The phone bar is the competitor's; Run the day lives in the burger's menu.
    const bar = within(screen.getByRole('navigation', { name: 'Competition', hidden: true }))
    expect(bar.getByRole('link', { name: 'Enter', hidden: true })).toHaveAttribute(
      'href',
      '/competitions/c-field/enter',
    )
    expect(bar.getByRole('link', { name: 'Results', hidden: true })).toHaveAttribute(
      'href',
      '/competitions/c-field/results',
    )
    expect(bar.queryByRole('link', { name: 'Run the day', hidden: true })).not.toBeInTheDocument()

    // The area tabs are hidden for an organiser: the sidebar is the navigation.
    expect(screen.queryByRole('navigation', { name: 'Competition areas' })).not.toBeInTheDocument()
  })

  it('shows the competition’s stage in the header marker, and gates nothing on it', async () => {
    renderApp({ respond: engineWith('c-field', pete, []), path: '/competitions/c-field/organise/day' })

    const marker = within(await screen.findByRole('navigation', { name: 'Competition stage' }))
    expect(marker.getByText('Prepare')).toHaveAttribute('aria-current', 'step')
    expect(marker.getByText('Fly')).not.toHaveAttribute('aria-current')
    expect(marker.getByText('Close')).not.toHaveAttribute('aria-current')
  })

  it('gives a non-organiser no sidebar', async () => {
    renderApp({ respond: engineWith('c-field', tama, ['p-tama']), path: '/competitions/c-field/enter' })
    await screen.findByRole('heading', { name: 'Your entries' })
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
  })
})

describe('the competitions list filter bar (competitor-shell.md WI-10)', () => {
  it('folds the bar for a competitor and keeps it open for an organiser', async () => {
    renderApp({ respond: engineFor(tama), path: '/competitions' })
    await showAll()
    expect(await screen.findByRole('button', { name: 'Filter' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Location')).not.toBeInTheDocument()
    cleanup()

    renderApp({ respond: engineFor(pete), path: '/competitions' })
    await showAll()
    expect(await screen.findByText('Waikato Champs')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Filter' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Location')).toBeInTheDocument()
  })

  it('keeps the folded bar open while a filter is active', async () => {
    renderApp({ respond: engineFor(tama), path: '/competitions' })
    await showAll()
    await screen.findByText('Waikato Champs')

    await userEvent.click(screen.getByRole('button', { name: 'Filter' }))
    await userEvent.type(await screen.findByLabelText('Location'), 'waikato')
    // Toggling the control shut would leave no filter visible: it stays open.
    await userEvent.click(screen.getByRole('button', { name: 'Filter' }))

    expect(screen.getByLabelText('Location')).toHaveValue('waikato')
  })
})
