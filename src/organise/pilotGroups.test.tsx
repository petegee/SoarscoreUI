// Pilot groups: the organiser's own lists, one group's page, and entering a
// field from a group (pilot-groups.md WI-6).

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/errors'
import { explainCommandFailure, explainPilotGroupFailure } from '../common/explainCommand'
import { renderApp } from '../test/app'
import { at } from '../test/must'
import { FakeEngine, type FakeCompetition, type FakePerson, type FakePilotGroup } from '../test/fakeEngine'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }
const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
const aroha: FakePerson = { id: 'p-aroha', name: 'Aroha', email: 'aroha@example.org', roles: ['Competitor'] }
const mere: FakePerson = { id: 'p-mere', name: 'Mere', email: 'mere@example.org', roles: ['Organiser'] }

const regulars: FakePilotGroup = { id: 'pg-1', ownerId: 'p-pete', name: 'Regulars', memberIds: ['p-tama', 'p-aroha'] }
const juniors: FakePilotGroup = { id: 'pg-2', ownerId: 'p-pete', name: 'Juniors', memberIds: [] }
const meres: FakePilotGroup = { id: 'pg-9', ownerId: 'p-mere', name: "Mere's club", memberIds: ['p-tama'] }

function engine({
  me = pete,
  pilotGroups = [regulars, juniors, meres],
  competition = {},
}: { me?: FakePerson; pilotGroups?: FakePilotGroup[]; competition?: Partial<FakeCompetition> } = {}) {
  return new FakeEngine(me, {
    people: [tama, aroha, mere].filter((p) => p.id !== me.id),
    pilotGroups: pilotGroups.map((g) => ({ ...g, memberIds: [...g.memberIds] })),
    competitions: [{ id: 'c-1', name: 'Club day', ...competition }],
  })
}

const listPath = '/organise/pilot-groups'
const groupPath = '/organise/pilot-groups/pg-1'
const setupPath = '/competitions/c-1/organise/field'

describe('my pilot groups', () => {
  it('lists only my own groups, by name, with how many are in each', async () => {
    renderApp({ respond: engine().respond, path: listPath })

    const list = await screen.findByRole('list', { name: 'Your pilot groups' })
    const items = within(list).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual(['Juniors0 people', 'Regulars2 people'])
    expect(within(list).getByRole('link', { name: 'Regulars' })).toHaveAttribute('href', groupPath)
    expect(screen.queryByText("Mere's club")).not.toBeInTheDocument()
  })

  it('says when there are none', async () => {
    renderApp({ respond: engine({ pilotGroups: [] }).respond, path: listPath })
    expect(await screen.findByText('You have no pilot groups yet.')).toBeInTheDocument()
  })

  it('creates a group with a name alone, then opens it', async () => {
    const fake = engine()
    const { router } = renderApp({ respond: fake.respond, path: listPath })

    await userEvent.type(await screen.findByRole('textbox', { name: 'New pilot group name' }), 'Seniors')
    await userEvent.click(screen.getByRole('button', { name: 'Create pilot group' }))

    expect(await screen.findByRole('heading', { name: 'Seniors' })).toBeInTheDocument()
    expect(fake.calls.find((c) => c.path === '/create-pilot-group')?.body).toEqual({ name: 'Seniors', members: [] })
    expect(router.state.location.pathname).toMatch(/^\/organise\/pilot-groups\/pg-\d+$/)
  })

  it('explains a name I already use', async () => {
    renderApp({ respond: engine().respond, path: listPath })

    await userEvent.type(await screen.findByRole('textbox', { name: 'New pilot group name' }), 'Regulars')
    await userEvent.click(screen.getByRole('button', { name: 'Create pilot group' }))

    expect(await screen.findByRole('textbox', { name: 'New pilot group name' })).toHaveAccessibleDescription(
      'You already have a pilot group with that name.',
    )
  })

  it('is for organisers only', async () => {
    renderApp({ respond: engine({ me: tama }).respond, path: listPath })
    expect(await screen.findByText('Organising is for organisers')).toBeInTheDocument()
  })

  it('is linked from Organise', async () => {
    renderApp({ respond: engine().respond, path: '/organise' })
    expect(await screen.findByRole('link', { name: 'Pilot groups' })).toHaveAttribute('href', listPath)
  })
})

describe('one pilot group', () => {
  it('names its members', async () => {
    renderApp({ respond: engine().respond, path: groupPath })

    const members = await screen.findByRole('list', { name: 'Members of Regulars' })
    expect(
      within(members)
        .getAllByRole('listitem')
        .map((item) => item.getAttribute('aria-label')),
    ).toEqual(['Aroha', 'Tama'])
  })

  it('adds someone found by search in one command, and hides members from the search', async () => {
    const fake = engine({ pilotGroups: [{ ...regulars, memberIds: ['p-tama'] }] })
    renderApp({ respond: fake.respond, path: groupPath })

    await userEvent.type(await screen.findByRole('textbox', { name: 'Add someone' }), 'Aroha')
    await userEvent.click(await screen.findByRole('button', { name: 'Add Aroha' }))

    expect(await screen.findByRole('listitem', { name: 'Aroha' })).toBeInTheDocument()
    expect(fake.calls.find((c) => c.path === '/add-pilot-group-member')?.body).toEqual({
      id: { value: 'pg-1' },
      personRef: { value: 'p-aroha' },
    })
    expect(await screen.findByText('Already a member.')).toBeInTheDocument()
  })

  it('removes a member only after confirming', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: groupPath })

    await userEvent.click(await screen.findByRole('button', { name: 'Remove Tama from Regulars' }))
    expect(fake.commands).not.toContain('POST /remove-pilot-group-member')
    await userEvent.click(screen.getByRole('button', { name: 'Yes, remove Tama from Regulars' }))

    await waitFor(() => expect(screen.queryByRole('listitem', { name: 'Tama' })).not.toBeInTheDocument())
    expect(fake.calls.find((c) => c.path === '/remove-pilot-group-member')?.body).toEqual({
      id: { value: 'pg-1' },
      personRef: { value: 'p-tama' },
    })
  })

  it('renames the group', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: groupPath })

    const name = await screen.findByRole('textbox', { name: 'Pilot group name' })
    expect(screen.getByRole('button', { name: 'Rename' })).toBeDisabled()
    await userEvent.clear(name)
    await userEvent.type(name, 'Sunday regulars')
    await userEvent.click(screen.getByRole('button', { name: 'Rename' }))

    expect(await screen.findByRole('heading', { name: 'Sunday regulars' })).toBeInTheDocument()
    expect(fake.calls.find((c) => c.path === '/rename-pilot-group')?.body).toEqual({
      id: { value: 'pg-1' },
      name: 'Sunday regulars',
    })
  })

  it('explains a rename onto a name I already use', async () => {
    renderApp({ respond: engine().respond, path: groupPath })

    const name = await screen.findByRole('textbox', { name: 'Pilot group name' })
    await userEvent.clear(name)
    await userEvent.type(name, 'Juniors')
    await userEvent.click(screen.getByRole('button', { name: 'Rename' }))

    expect(await screen.findByRole('textbox', { name: 'Pilot group name' })).toHaveAccessibleDescription(
      'You already have a pilot group with that name.',
    )
  })

  it('deletes the group only after confirming, then shows the list without it', async () => {
    const fake = engine()
    const { router } = renderApp({ respond: fake.respond, path: groupPath })

    await userEvent.click(await screen.findByRole('button', { name: 'Delete pilot group…' }))
    expect(fake.commands).not.toContain('POST /delete-pilot-group')
    expect(screen.getByRole('group', { name: 'Delete Regulars?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Yes, delete' }))

    const list = await screen.findByRole('list', { name: 'Your pilot groups' })
    await waitFor(() => expect(within(list).queryByText('Regulars')).not.toBeInTheDocument())
    expect(router.state.location.pathname).toBe(listPath)
    expect(fake.calls.find((c) => c.path === '/delete-pilot-group')?.body).toEqual({ id: { value: 'pg-1' } })
  })

  it('says a deleted group is gone', async () => {
    renderApp({ respond: engine({ pilotGroups: [{ ...regulars, deleted: true }] }).respond, path: groupPath })
    expect(await screen.findByText('This pilot group is gone')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All pilot groups' })).toHaveAttribute('href', listPath)
  })

  it("says another organiser's group isn't mine", async () => {
    renderApp({ respond: engine().respond, path: '/organise/pilot-groups/pg-9' })
    expect(await screen.findByText("This pilot group isn't yours")).toBeInTheDocument()
    expect(screen.queryByText("Mere's club")).not.toBeInTheDocument()
  })

  it('is for organisers only, and reads nothing for anyone else', async () => {
    const fake = engine({ me: tama })
    renderApp({ respond: fake.respond, path: groupPath })
    expect(await screen.findByText('Organising is for organisers')).toBeInTheDocument()
    expect(fake.calls.some((c) => c.path === '/pilot-group')).toBe(false)
  })
})

describe('entering from a pilot group', () => {
  it('lists the chosen group’s members not yet entered, and enters one in one command', async () => {
    const fake = engine({
      competition: { competitors: [{ id: 'k-tama', personId: 'p-tama', number: 1, withdrawnAt: null }] },
    })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Enter from a pilot group' }), 'pg-1')
    const members = await screen.findByRole('list', { name: 'Members of Regulars' })
    expect(
      within(members)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['ArohaEnter'])

    await userEvent.click(within(members).getByRole('button', { name: 'Enter Aroha' }))

    expect(await screen.findByText('Everyone in this pilot group is already entered.')).toBeInTheDocument()
    expect(fake.calls.filter((c) => c.path === '/register-competitor').map((c) => c.body)).toEqual([
      { competitionId: { value: 'c-1' }, personId: { value: 'p-aroha' } },
    ])
    expect(within(screen.getByRole('table', { name: 'Competitors' })).getByText('Aroha')).toBeInTheDocument()
  })

  it('offers only my own groups', async () => {
    renderApp({ respond: engine().respond, path: setupPath })

    const picker = await screen.findByRole('combobox', { name: 'Enter from a pilot group' })
    expect(
      within(picker)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Choose…', 'Juniors', 'Regulars'])
  })

  it('says when the chosen group is empty', async () => {
    renderApp({ respond: engine().respond, path: setupPath })

    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Enter from a pilot group' }), 'pg-2')
    expect(await screen.findByText('No one is in this pilot group yet.')).toBeInTheDocument()
  })

  it('is not offered to an organiser with no groups', async () => {
    renderApp({ respond: engine({ pilotGroups: [meres] }).respond, path: setupPath })

    await screen.findByRole('textbox', { name: 'Enter someone' })
    await waitFor(() => expect(screen.queryByRole('combobox', { name: 'Enter from a pilot group' })).toBeNull())
  })

  it('is closed with the rest of entering once the draw is accepted', async () => {
    renderApp({ respond: engine({ competition: { drawAccepted: true } }).respond, path: setupPath })

    expect(await screen.findByText('Entries are closed')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Enter from a pilot group' })).toBeNull()
  })
})

describe('refusals on screen', () => {
  it('says a group picked on the field panel has since been deleted', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    const picker = await screen.findByRole('combobox', { name: 'Enter from a pilot group' })
    // Deleted from another phone after the list was read.
    at(fake.pilotGroups, 0).deleted = true
    await userEvent.selectOptions(picker, 'pg-1')

    expect(await screen.findByRole('alert')).toHaveTextContent('That group has been deleted. Look again.')
  })

  it('says when my pilot groups could not be loaded on the field panel, and retries', async () => {
    const fake = engine()
    let failing = true
    const respond = (request: Request) =>
      failing && new URL(request.url).pathname === '/pilot-groups'
        ? Promise.resolve(Response.json({ title: 'test.down', status: 500 }, { status: 500 }))
        : fake.respond(request)
    renderApp({ respond, path: setupPath })

    expect(await screen.findByText("Your pilot groups couldn't be loaded.")).toBeInTheDocument()
    failing = false
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('combobox', { name: 'Enter from a pilot group' })).toBeInTheDocument()
  })

  it('says someone added from another phone is already a member', async () => {
    const fake = engine({ pilotGroups: [{ ...regulars, memberIds: ['p-tama'] }] })
    renderApp({ respond: fake.respond, path: groupPath })

    await userEvent.type(await screen.findByRole('textbox', { name: 'Add someone' }), 'Aroha')
    const add = await screen.findByRole('button', { name: 'Add Aroha' })
    at(fake.pilotGroups, 0).memberIds.push('p-aroha')
    await userEvent.click(add)

    expect(await screen.findByRole('alert')).toHaveTextContent('They are already in this group.')
  })

  it('says someone removed from another phone is not in the group any more', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: groupPath })

    await userEvent.click(await screen.findByRole('button', { name: 'Remove Tama from Regulars' }))
    at(fake.pilotGroups, 0).memberIds = ['p-aroha']
    await userEvent.click(screen.getByRole('button', { name: 'Yes, remove Tama from Regulars' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('They are not in this group any more. Look again.')
  })

  it('says a group deleted from another phone is already gone', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: groupPath })

    await userEvent.click(await screen.findByRole('button', { name: 'Delete pilot group…' }))
    at(fake.pilotGroups, 0).deleted = true
    await userEvent.click(screen.getByRole('button', { name: 'Yes, delete' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('That group has been deleted. Look again.')
  })

  it('says a command was refused for want of the role or the group', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: groupPath })

    await userEvent.click(await screen.findByRole('button', { name: 'Remove Tama from Regulars' }))
    // The Organiser role revoked mid-session.
    pete.roles.splice(0, pete.roles.length)
    try {
      await userEvent.click(screen.getByRole('button', { name: 'Yes, remove Tama from Regulars' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Only organisers can do this, and only with their own pilot groups.',
      )
    } finally {
      pete.roles.push('Organiser')
    }
  })
})

describe('pilot-group refusal wordings', () => {
  const cases: [string, string][] = [
    ['pilotGroup.name.blank', 'Give the group a name.'],
    ['pilotGroup.nameTaken', 'You already have a pilot group with that name.'],
    ['pilotGroup.members.duplicate', 'Someone is listed twice. Look again, then try again.'],
    ['pilotGroup.memberAlreadyPresent', 'They are already in this group.'],
    ['pilotGroup.memberNotFound', 'They are not in this group any more. Look again.'],
    ['pilotGroup.unknownPerson', 'SoarScore has no record of that person. Search again.'],
    ['pilotGroup.notFound', 'That group has been deleted. Look again.'],
    ['pilotGroup.deleted', 'That group has been deleted. Look again.'],
    ['pilotGroup.alreadyDeleted', 'That group has been deleted. Look again.'],
    [
      'pilotGroup.ownerMissing',
      'Your sign-in is not linked to a person yet, so it cannot own a group. Sign out, then sign in again.',
    ],
  ]

  for (const [code, wording] of cases) {
    it(`explains ${code} in its own words`, () => {
      expect(explainCommandFailure(new ApiError(400, code))).toBe(wording)
    })
  }

  it('reads a refusal on a group as not mine, and a unique clash as a name I use', () => {
    expect(explainPilotGroupFailure(new ApiError(403, 'auth.forbidden'))).toBe(
      'Only organisers can do this, and only with their own pilot groups.',
    )
    expect(explainPilotGroupFailure(new ApiError(409, 'eventStore.uniqueConstraintViolation'))).toBe(
      'You already have a pilot group with that name.',
    )
    expect(explainPilotGroupFailure(new ApiError(400, 'pilotGroup.deleted'))).toBe(
      'That group has been deleted. Look again.',
    )
  })
})
