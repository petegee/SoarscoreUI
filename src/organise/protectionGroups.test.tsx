// Protection groups on the setup page
// (kanban/in-progress/protection-groups.md WI-5).

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/errors'
import { renderApp } from '../test/app'
import { FakeEngine, type FakeCompetition, type FakePerson } from '../test/fakeEngine'
import { explainCommandFailure } from './explainCommand'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }
const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
const aroha: FakePerson = { id: 'p-aroha', name: 'Aroha', email: 'aroha@example.org', roles: ['Competitor'] }

const field = [tama, aroha].map((person, i) => ({
  id: `k-${person.name.toLowerCase()}`,
  personId: person.id,
  number: i + 1,
  withdrawnAt: null,
}))

const clubbies = { id: { value: 'pg-1' }, name: 'Clubbies' }
const siblings = { id: { value: 'pg-2' }, name: 'Siblings' }

function engine(competition: Partial<FakeCompetition> = {}) {
  return new FakeEngine(pete, {
    people: [tama, aroha],
    competitions: [{ id: 'c-1', name: 'Club day', competitors: field, ...competition }],
  })
}

const setupPath = '/competitions/c-1/organise'

async function groupBlock(name: string) {
  return within(await screen.findByRole('listitem', { name }))
}

function competitionReads(fake: FakeEngine): number {
  return fake.calls.filter((c) => c.method === 'GET' && c.path === '/competition').length
}

describe('defining a protection group', () => {
  it('sends one command, clears the input, and re-reads the competition', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    await screen.findByRole('textbox', { name: 'Group name' })
    const reads = competitionReads(fake)
    await userEvent.type(screen.getByRole('textbox', { name: 'Group name' }), 'Clubbies')
    await userEvent.click(screen.getByRole('button', { name: 'Add group' }))

    expect(await screen.findByText('Clubbies')).toBeInTheDocument()
    expect(fake.calls.find((c) => c.path === '/define-protection-group')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      name: 'Clubbies',
    })
    expect(screen.getByRole('textbox', { name: 'Group name' })).toHaveValue('')
    await waitFor(() => expect(competitionReads(fake)).toBeGreaterThan(reads))
  })

  it('explains a blank name in its own words, sending it to the engine', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await screen.findByRole('button', { name: 'Add group' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Give the group a name.')
    expect(fake.calls.find((c) => c.path === '/define-protection-group')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      name: '',
    })
  })

  it('refuses a taken name without regard to case', async () => {
    const fake = engine({ protectionGroups: [clubbies] })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.type(await screen.findByRole('textbox', { name: 'Group name' }), 'clubbies')
    await userEvent.click(screen.getByRole('button', { name: 'Add group' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'There is already a protection group with that name. Names are matched without regard to case, but a scoring team may share the name.',
    )
  })

  it('lets a scoring team share the name', async () => {
    const fake = engine({ scoringTeams: [{ id: { value: 'st-1' }, name: 'Clubbies' }] })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.type(await screen.findByRole('textbox', { name: 'Group name' }), 'Clubbies')
    await userEvent.click(screen.getByRole('button', { name: 'Add group' }))

    expect(await screen.findByRole('list', { name: 'Protection groups' })).toHaveTextContent('Clubbies')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('empty states', () => {
  it('shows the no-groups state with the define form visible', async () => {
    renderApp({ respond: engine().respond, path: setupPath })

    expect(await screen.findByText('No protection groups yet.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Group name' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add group' })).toBeInTheDocument()
  })

  it('shows the per-group states with the define form visible', async () => {
    renderApp({
      respond: engine({
        protectionGroups: [clubbies, siblings],
        protectionGroupMemberships: [
          { competitorRef: { value: 'k-tama' }, groupRef: { value: 'pg-2' } },
          { competitorRef: { value: 'k-aroha' }, groupRef: { value: 'pg-2' } },
        ],
      }).respond,
      path: setupPath,
    })

    expect(await screen.findByText('No one in this group yet.')).toBeInTheDocument()
    expect(screen.getByText('Everyone entered is already in this group.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Group name' })).toBeInTheDocument()
  })
})

describe('managing members', () => {
  it('adds one competitor to one group in one command, and re-reads', async () => {
    const fake = engine({ protectionGroups: [clubbies] })
    renderApp({ respond: fake.respond, path: setupPath })

    const picker = await screen.findByRole('combobox', { name: 'Competitor' })
    const reads = competitionReads(fake)
    await userEvent.selectOptions(picker, 'k-tama')
    await userEvent.click(screen.getByRole('button', { name: 'Add to Clubbies' }))

    expect(await (await groupBlock('Clubbies')).findByText('1 Tama')).toBeInTheDocument()
    expect(fake.calls.find((c) => c.path === '/add-protection-group-member')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      competitorRef: { value: 'k-tama' },
      groupRef: { value: 'pg-1' },
    })
    await waitFor(() => expect(competitionReads(fake)).toBeGreaterThan(reads))
  })

  it('lets one competitor belong to several groups', async () => {
    const fake = engine({
      protectionGroups: [clubbies, siblings],
      protectionGroupMemberships: [{ competitorRef: { value: 'k-tama' }, groupRef: { value: 'pg-1' } }],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    expect(await (await groupBlock('Clubbies')).findByText('1 Tama')).toBeInTheDocument()
    const siblingsBlock = await groupBlock('Siblings')
    await userEvent.selectOptions(siblingsBlock.getByRole('combobox', { name: 'Competitor' }), 'k-tama')
    await userEvent.click(siblingsBlock.getByRole('button', { name: 'Add to Siblings' }))

    expect(await (await groupBlock('Siblings')).findByText('1 Tama')).toBeInTheDocument()
    expect((await groupBlock('Clubbies')).getByText('1 Tama')).toBeInTheDocument()
    expect(
      fake.calls.filter((c) => c.path === '/add-protection-group-member').at(-1)?.body,
    ).toEqual({
      competitionRef: { value: 'c-1' },
      competitorRef: { value: 'k-tama' },
      groupRef: { value: 'pg-2' },
    })
  })

  it('refuses a duplicate of the same group, in the engine words', async () => {
    const fake = engine({
      protectionGroups: [clubbies],
      protectionGroupMemberships: [{ competitorRef: { value: 'k-tama' }, groupRef: { value: 'pg-1' } }],
    })
    const response = await fake.respond(
      new Request('https://engine.test/add-protection-group-member', {
        method: 'POST',
        body: JSON.stringify({
          competitionRef: { value: 'c-1' },
          competitorRef: { value: 'k-tama' },
          groupRef: { value: 'pg-1' },
        }),
      }),
    )
    expect(response.status).toBe(400)
    const problem = await response.json()
    expect(problem.title).toBe('addProtectionMember.duplicateMembership')
    expect(explainCommandFailure(new ApiError(response.status, problem.title))).toBe(
      'They are already in this group. A competitor can be in several groups, but not twice in one.',
    )
  })

  it('never offers withdrawn competitors in the picker', async () => {
    renderApp({
      respond: engine({
        protectionGroups: [clubbies],
        competitors: [
          { id: 'k-tama', personId: 'p-tama', number: 1, withdrawnAt: '2026-10-03T01:00:00Z' },
          { id: 'k-aroha', personId: 'p-aroha', number: 2, withdrawnAt: null },
        ],
      }).respond,
      path: setupPath,
    })

    const picker = await screen.findByRole('combobox', { name: 'Competitor' })
    expect(within(picker).getByRole('option', { name: 'Aroha' })).toBeInTheDocument()
    expect(within(picker).queryByRole('option', { name: 'Tama' })).toBeNull()
  })

  it('keeps a member withdrawn after assignment listed with a Withdrawn badge', async () => {
    renderApp({
      respond: engine({
        protectionGroups: [clubbies],
        protectionGroupMemberships: [{ competitorRef: { value: 'k-tama' }, groupRef: { value: 'pg-1' } }],
        competitors: [
          { id: 'k-tama', personId: 'p-tama', number: 1, withdrawnAt: '2026-10-03T01:00:00Z' },
          { id: 'k-aroha', personId: 'p-aroha', number: 2, withdrawnAt: null },
        ],
      }).respond,
      path: setupPath,
    })

    const row = await (await groupBlock('Clubbies')).findByRole('listitem', { name: '1 Tama' })
    expect(within(row).getByText('Withdrawn')).toBeInTheDocument()
    // Removal stays the correction path while unfrozen.
    expect(within(row).getByRole('button', { name: 'Remove Tama from Clubbies' })).toBeInTheDocument()
  })

  it('removes only after the two-step confirm, sending the exact body', async () => {
    const fake = engine({
      protectionGroups: [clubbies],
      protectionGroupMemberships: [{ competitorRef: { value: 'k-tama' }, groupRef: { value: 'pg-1' } }],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await (await groupBlock('Clubbies')).findByRole('button', { name: 'Remove Tama from Clubbies' }))
    expect(fake.commands).not.toContain('POST /remove-protection-group-member')
    expect(screen.getByText('Remove Tama from Clubbies?')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'No' }))
    expect(fake.commands).not.toContain('POST /remove-protection-group-member')
    expect((await groupBlock('Clubbies')).getByText('1 Tama')).toBeInTheDocument()

    await userEvent.click((await groupBlock('Clubbies')).getByRole('button', { name: 'Remove Tama from Clubbies' }))
    const reads = competitionReads(fake)
    await userEvent.click(screen.getByRole('button', { name: 'Yes, remove Tama from Clubbies' }))

    expect(fake.calls.find((c) => c.path === '/remove-protection-group-member')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      competitorRef: { value: 'k-tama' },
      groupRef: { value: 'pg-1' },
    })
    expect(await screen.findByText('No one in this group yet.')).toBeInTheDocument()
    await waitFor(() => expect(competitionReads(fake)).toBeGreaterThan(reads))
  })
})

describe('the freeze while a draw exists', () => {
  const frozenFixtures: Record<string, Partial<FakeCompetition>> = {
    'drawn but unaccepted': {
      phase: { status: 'drawn', rounds: [] },
      protectionGroups: [clubbies],
      protectionGroupMemberships: [{ competitorRef: { value: 'k-tama' }, groupRef: { value: 'pg-1' } }],
    },
    accepted: {
      drawAccepted: true,
      protectionGroups: [clubbies],
      protectionGroupMemberships: [{ competitorRef: { value: 'k-tama' }, groupRef: { value: 'pg-1' } }],
    },
  }

  for (const [state, competition] of Object.entries(frozenFixtures)) {
    it(`closes add and remove behind one alert while ${state}, keeping groups and define open`, async () => {
      renderApp({ respond: engine(competition).respond, path: setupPath })

      const alert = await screen.findByRole('alert', { name: 'Membership is frozen' })
      expect(alert).toHaveTextContent(
        'Membership is frozen while a draw exists. Reject the draw on the Draw page to edit, then redraw.',
      )
      expect(within(alert).getByRole('link', { name: 'See the draw' })).toHaveAttribute(
        'href',
        '/competitions/c-1/organise/draw',
      )

      // Groups and their members stay visible…
      expect(screen.getByRole('list', { name: 'Protection groups' })).toHaveTextContent('Clubbies')
      expect(screen.getByText('1 Tama')).toBeInTheDocument()
      // …but the editing controls are closed…
      expect(screen.queryByRole('combobox', { name: 'Competitor' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Remove Tama from Clubbies' })).toBeNull()
      // …while defining stays open for the next draw.
      expect(screen.getByRole('textbox', { name: 'Group name' })).toBeEnabled()
      expect(screen.getByText('A group defined now only affects the next draw.')).toBeInTheDocument()
    })
  }

  it('reopens editing once the draw is rejected', async () => {
    const fake = engine({
      phase: { status: 'drawn', rounds: [] },
      protectionGroups: [clubbies],
      protectionGroupMemberships: [{ competitorRef: { value: 'k-tama' }, groupRef: { value: 'pg-1' } }],
    })
    const { router } = renderApp({ respond: fake.respond, path: setupPath })

    expect(await screen.findByRole('alert', { name: 'Membership is frozen' })).toBeInTheDocument()

    await router.navigate({ to: '/competitions/$competitionId/organise/draw', params: { competitionId: 'c-1' } })
    await userEvent.click(await screen.findByRole('button', { name: 'Reject…' }))
    await userEvent.type(screen.getByRole('textbox', { name: /Why/ }), 'Wrong groups')
    await userEvent.click(screen.getByRole('button', { name: 'Reject the draw' }))
    await screen.findByRole('textbox', { name: 'Rounds' })

    await router.navigate({ to: '/competitions/$competitionId/organise', params: { competitionId: 'c-1' } })
    expect(await screen.findByRole('button', { name: 'Remove Tama from Clubbies' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Competitor' })).toBeInTheDocument()
    expect(screen.queryByRole('alert', { name: 'Membership is frozen' })).toBeNull()
  })

  it('is for organisers only', async () => {
    renderApp({
      respond: new FakeEngine(tama, { competitions: [{ id: 'c-1', name: 'Club day' }] }).respond,
      path: setupPath,
    })
    expect(await screen.findByText('Organising is for organisers')).toBeInTheDocument()
  })
})

describe('protection-group refusal wordings', () => {
  const cases: [string, string][] = [
    ['defineProtectionGroup.nameBlank', 'Give the group a name.'],
    [
      'defineProtectionGroup.nameTaken',
      'There is already a protection group with that name. Names are matched without regard to case, but a scoring team may share the name.',
    ],
    [
      'addProtectionMember.drawExists',
      'Membership is frozen while a draw exists. Reject the draw first, then edit, then redraw.',
    ],
    [
      'removeProtectionMember.drawExists',
      'Membership is frozen while a draw exists. Reject the draw first, then edit, then redraw.',
    ],
    ['addProtectionMember.groupNotFound', 'That group is gone. Look again.'],
    ['addProtectionMember.competitorNotFound', 'That competitor is no longer entered. Look again.'],
    [
      'addProtectionMember.competitorWithdrawn',
      'They have withdrawn, so they cannot be added to a protection group.',
    ],
    [
      'addProtectionMember.duplicateMembership',
      'They are already in this group. A competitor can be in several groups, but not twice in one.',
    ],
    ['removeProtectionMember.membershipNotFound', 'They are not in this group any more. Look again.'],
  ]

  for (const [code, wording] of cases) {
    it(`explains ${code} in its own words`, () => {
      expect(explainCommandFailure(new ApiError(400, code))).toBe(wording)
    })
  }
})
