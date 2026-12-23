// People, and linking a sign-in to one of them (link-sign-in.md).

import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/errors'
import { explainLinkSignInFailure } from '../common/explainCommand'
import { queryKeys } from '../common/queries'
import { json, renderApp } from '../test/app'
import { FakeEngine, type FakePerson } from '../test/fakeEngine'
import { parseUserId, providerName } from './signIns'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }

function engine(me: FakePerson = pete) {
  const tama: FakePerson = {
    id: 'p-tama',
    name: 'Tama',
    email: 'tama@example.org',
    roles: ['Competitor'],
    identities: [{ provider: 'auth0', subject: 'tama-1' }],
  }
  const aroha: FakePerson = { id: 'p-aroha', name: 'Aroha', email: 'aroha@example.org', roles: [] }
  return new FakeEngine(me, { people: [tama, aroha].filter((p) => p.id !== me.id) })
}

const bound = (fake: FakeEngine) => fake.calls.filter((c) => c.path === '/bind-identity').map((c) => c.body)

async function enter(userId: string) {
  await userEvent.type(await screen.findByRole('textbox', { name: 'User ID' }), userId)
  await userEvent.click(screen.getByRole('button', { name: 'Link sign-in' }))
}

describe('people', () => {
  it('finds a person and opens their page', async () => {
    const { router } = renderApp({ respond: engine().respond, path: '/organise/people' })

    await userEvent.type(await screen.findByRole('textbox', { name: 'Find a person' }), 'Tam')
    await userEvent.click(await screen.findByRole('link', { name: 'Open Tama' }))

    expect(await screen.findByRole('heading', { name: 'Tama', level: 1 })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/organise/people/p-tama')
    const signIns = within(screen.getByRole('list', { name: 'Sign-ins for Tama' }))
    expect(signIns.getByRole('listitem')).toHaveTextContent('Email and passwordauth0|tama-1')
  })

  it('is in the navigation for organisers', async () => {
    renderApp({ respond: engine().respond, path: '/organise/people' })
    expect(await screen.findByRole('link', { name: 'People' })).toHaveAttribute('aria-current', 'page')
  })

  it.each(['/organise/people', '/organise/people/p-aroha'])('refuses anyone else at %s', async (path) => {
    const fake = engine({ id: 'p-mere', name: 'Mere', email: 'mere@example.org', roles: ['Competitor'] })
    renderApp({ respond: fake.respond, path })
    expect(await screen.findByText('Organising is for organisers')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'People' })).not.toBeInTheDocument()
    expect(fake.calls.some((c) => c.path === '/people' || c.path === '/person')).toBe(false)
  })

  it('says when there is no such person', async () => {
    renderApp({ respond: engine().respond, path: '/organise/people/p-gone' })
    expect(await screen.findByText('SoarScore has no record of this person')).toBeInTheDocument()
  })
})

describe('linking a sign-in', () => {
  it('asks first, sends one command, and shows the sign-in the engine now holds', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: '/organise/people/p-tama' })
    await enter('  facebook|123456  ')

    const confirm = within(screen.getByRole('group', { name: 'Link this Facebook sign-in to Tama?' }))
    expect(confirm.getByText('facebook|123456')).toBeInTheDocument()
    expect(confirm.getByText(/signed in as Tama, with the Competitor role/)).toBeInTheDocument()
    expect(bound(fake)).toEqual([])

    await userEvent.click(confirm.getByRole('button', { name: 'Yes, link it' }))

    expect(await screen.findByText('Linked. Tama can now sign in with Facebook.')).toBeInTheDocument()
    expect(bound(fake)).toEqual([{ personRef: { value: 'p-tama' }, provider: 'facebook', subject: '123456' }])
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByRole('textbox', { name: 'User ID' })).toHaveValue('')
  })

  it('sends nothing on No, and keeps what was typed', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: '/organise/people/p-tama' })
    await enter('facebook|123456')
    await userEvent.click(screen.getByRole('button', { name: 'No' }))

    expect(screen.getByRole('textbox', { name: 'User ID' })).toHaveValue('facebook|123456')
    expect(bound(fake)).toEqual([])
  })

  it('refuses an ID with no provider before asking', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: '/organise/people/p-tama' })
    await enter('123456')

    expect(screen.getByText('Copy the whole user ID, including the part before the | sign.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Yes, link it' })).not.toBeInTheDocument()
    expect(bound(fake)).toEqual([])
  })

  it("explains a sign-in that is someone else's", async () => {
    renderApp({ respond: engine().respond, path: '/organise/people/p-aroha' })
    await enter('auth0|tama-1')
    await userEvent.click(screen.getByRole('button', { name: 'Yes, link it' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('already belongs to someone else')
    expect(screen.queryByRole('list', { name: 'Sign-ins for Aroha' })).not.toBeInTheDocument()
  })

  it('explains one that is already theirs', async () => {
    renderApp({ respond: engine().respond, path: '/organise/people/p-tama' })
    await enter('auth0|tama-1')
    await userEvent.click(screen.getByRole('button', { name: 'Yes, link it' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('That sign-in is already linked to them.')
  })

  it('shows a link that landed though its answer was lost', async () => {
    const fake = engine()
    fake.loseNextResponse.add('/bind-identity')
    renderApp({ respond: fake.respond, path: '/organise/people/p-tama' })
    await enter('facebook|123456')
    await userEvent.click(screen.getByRole('button', { name: 'Yes, link it' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("SoarScore can't be reached")
    expect(within(screen.getByRole('list', { name: 'Sign-ins for Tama' })).getByText('facebook|123456')).toBeVisible()
  })

  it('keeps the typed ID when a re-read fails', async () => {
    const fake = engine()
    let failing = false
    const { queryClient } = renderApp({
      respond: (request) => {
        if (failing && new URL(request.url).pathname === '/person') throw new TypeError('Failed to fetch')
        return fake.respond(request)
      },
      path: '/organise/people/p-tama',
    })
    await userEvent.type(await screen.findByRole('textbox', { name: 'User ID' }), 'facebook|12')
    failing = true
    await act(() => queryClient.refetchQueries({ queryKey: queryKeys.person('p-tama') }))

    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'User ID' })).toHaveValue('facebook|12')
  })

  it('says so when the Organiser role has gone', async () => {
    const fake = engine()
    renderApp({
      respond: (request) =>
        new URL(request.url).pathname === '/bind-identity'
          ? json({ title: 'auth.forbidden', status: 403 }, 403)
          : fake.respond(request),
      path: '/organise/people/p-tama',
    })
    await enter('facebook|123456')
    await userEvent.click(screen.getByRole('button', { name: 'Yes, link it' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Only organisers can do this.')
  })

  it('leaves other refusals to the usual words', () => {
    expect(explainLinkSignInFailure(new ApiError(403, 'auth.forbidden'))).toBe('Only organisers can do this.')
  })
})

describe('user IDs', () => {
  it.each([
    ['facebook|123', { provider: 'facebook', subject: '123' }],
    [' google-oauth2|9 ', { provider: 'google-oauth2', subject: '9' }],
    ['oauth2|discord|7', { provider: 'oauth2', subject: 'discord|7' }],
    ['123', undefined],
    ['|123', undefined],
    ['facebook|', undefined],
    ['facebook| 123', undefined],
    ['', undefined],
  ])('reads %j', (text, expected) => {
    expect(parseUserId(text)).toEqual(expected)
  })

  it('names a provider it knows, and shows any other as it is', () => {
    expect(providerName('Facebook')).toBe('Facebook')
    expect(providerName('samlp')).toBe('samlp')
  })
})
