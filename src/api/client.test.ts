import { describe, expect, expectTypeOf, it } from 'vitest'
import { createEngineClient, type Outcome, type Schema } from './client'
import { ApiError, isApiError } from './errors'
import { at } from '../test/must'

const baseUrl = 'https://engine.test'

function engine(respond: (request: Request) => Response | Promise<Response>) {
  const requests: Request[] = []
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    requests.push(request)
    return respond(request)
  }
  return { fetch, requests }
}

function json(body: unknown, status = 200, contentType = 'application/json') {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': contentType } })
}

const signedIn = () => Promise.resolve('token-1')
const anonymous = () => Promise.resolve(undefined)

const roster: Schema<'CompetitionRosterView'> = {
  competitionRef: { value: 'c-1' },
  entries: [{ competitorRef: { value: 'k-1' }, competitorNumber: 1, name: 'Aroha Ngata', withdrawn: false }],
}

describe('queries', () => {
  it('GET with the bearer token and query parameters, resolving to the body', async () => {
    const { fetch, requests } = engine(() => json(roster))
    const api = createEngineClient({ baseUrl, getToken: signedIn, fetch })

    await expect(api.query('/competition-roster', { CompetitionRef: 'c-1' })).resolves.toEqual(roster)

    expect(requests).toHaveLength(1)
    expect(at(requests, 0).method).toBe('GET')
    expect(at(requests, 0).url).toBe('https://engine.test/competition-roster?CompetitionRef=c-1')
    expect(at(requests, 0).headers.get('Authorization')).toBe('Bearer token-1')
  })

  it('send no Authorization header when there is no token', async () => {
    const { fetch, requests } = engine(() => json({ isAuthenticated: false, roles: [] }))
    const api = createEngineClient({ baseUrl, getToken: anonymous, fetch })

    await api.query('/who-am-i')

    expect(at(requests, 0).url).toBe('https://engine.test/who-am-i')
    expect(at(requests, 0).headers.has('Authorization')).toBe(false)
  })
})

describe('commands', () => {
  it('POST the body as JSON and resolve to the bare value with no warnings', async () => {
    const { fetch, requests } = engine(() => json({ value: 'e-1' }))
    const api = createEngineClient({ baseUrl, getToken: signedIn, fetch })
    const body: Schema<'OpenEntry'> = {
      competitionRef: { value: 'c-1' },
      phaseOrdinal: 0,
      roundOrdinal: 1,
      taskRoundOrdinal: 1,
      groupRef: { value: 'g-1' },
      competitorRef: { value: 'k-1' },
    }

    await expect(api.command('/open-entry', body)).resolves.toEqual({
      value: { value: 'e-1' },
      warnings: [],
    })

    expect(at(requests, 0).method).toBe('POST')
    expect(at(requests, 0).url).toBe('https://engine.test/open-entry')
    expect(at(requests, 0).headers.get('Authorization')).toBe('Bearer token-1')
    expect(at(requests, 0).headers.get('Content-Type')).toContain('application/json')
    expect(JSON.parse(await at(requests, 0).text())).toEqual(body)
  })

  it('unwrap the warnings envelope', async () => {
    const warnings = [{ code: 'draw.meetingsUneven', message: 'Some pairs meet twice.' }]
    const { fetch } = engine(() => json({ value: { value: 'c-1' }, warnings }))
    const api = createEngineClient({ baseUrl, getToken: signedIn, fetch })

    await expect(api.command('/draw-phase', {} as Schema<'DrawPhase'>)).resolves.toEqual({
      value: { value: 'c-1' },
      warnings,
    })
  })

  it('send no body for a bodiless command', async () => {
    const { fetch, requests } = engine(() => json({ personId: { value: 'p-1' } }))
    const api = createEngineClient({ baseUrl, getToken: signedIn, fetch })

    await expect(api.command('/link-sign-in')).resolves.toEqual({
      value: { personId: { value: 'p-1' } },
      warnings: [],
    })

    expect(await at(requests, 0).text()).toBe('')
  })
})

describe('failures', () => {
  it("reject with the engine's code, detail and defects from a ProblemDetails", async () => {
    const defects = [{ code: 'required', path: 'name', message: 'A name is required.' }]
    const { fetch } = engine(() =>
      json(
        { title: 'createCompetition.invalid', status: 400, detail: 'Fix the fields.', defects },
        400,
        'application/problem+json',
      ),
    )
    const api = createEngineClient({ baseUrl, getToken: signedIn, fetch })

    const error = await api.command('/create-competition', {} as Schema<'CreateCompetition'>).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 400,
      code: 'createCompetition.invalid',
      detail: 'Fix the fields.',
      defects,
    })
    expect(isApiError(error, 'createCompetition.invalid')).toBe(true)
    expect(isApiError(error, 'something.else')).toBe(false)
  })

  it('code an error that is not a ProblemDetails by its status', async () => {
    const { fetch } = engine(
      () => new Response('<html>Bad gateway</html>', { status: 502, headers: { 'Content-Type': 'text/html' } }),
    )
    const api = createEngineClient({ baseUrl, getToken: signedIn, fetch })

    await expect(api.query('/who-am-i')).rejects.toMatchObject({
      status: 502,
      code: 'http.502',
      defects: [],
    })
  })

  it('reject as network.unreachable when no response arrives', async () => {
    const api = createEngineClient({
      baseUrl,
      getToken: signedIn,
      fetch: () => Promise.reject(new TypeError('Failed to fetch')),
    })

    await expect(api.query('/who-am-i')).rejects.toMatchObject({
      status: 0,
      code: 'network.unreachable',
    })
  })

  it('let a token failure through as it is, without calling the engine', async () => {
    const { fetch, requests } = engine(() => json({}))
    const signInNeeded = new Error('login_required')
    const api = createEngineClient({
      baseUrl,
      getToken: () => Promise.reject(signInNeeded),
      fetch,
    })

    await expect(api.query('/who-am-i')).rejects.toBe(signInNeeded)
    expect(requests).toHaveLength(0)
  })
})

describe('types follow the engine document', () => {
  // Compile-time only: `npm run build` (tsc -b) checks these.
  const api = createEngineClient({ baseUrl, getToken: anonymous })

  it('types results from the document', () => {
    expectTypeOf(api.query<'/competition-roster'>).returns.resolves.toEqualTypeOf<Schema<'CompetitionRosterView'>>()
    expectTypeOf(api.query<'/who-am-i'>).returns.resolves.toEqualTypeOf<Schema<'CurrentUserView'>>()
    expectTypeOf(api.command<'/open-entry'>).returns.resolves.toEqualTypeOf<Outcome<Schema<'EntryId'>>>()
  })

  it('types arguments from the document', () => {
    expectTypeOf(api.query<'/class-definitions'>).toBeCallableWith('/class-definitions')
    expectTypeOf(api.query<'/class-definitions'>).toBeCallableWith('/class-definitions', {
      ActiveOnly: true,
    })
    expectTypeOf(api.command<'/link-sign-in'>).toBeCallableWith('/link-sign-in')

    // @ts-expect-error the roster needs its CompetitionRef
    expectTypeOf(api.query<'/competition-roster'>).toBeCallableWith('/competition-roster')
    // @ts-expect-error /open-entry is a command, not a query
    expectTypeOf(api.query).toBeCallableWith('/open-entry')
    // @ts-expect-error a command with a body needs it
    expectTypeOf(api.command<'/open-entry'>).toBeCallableWith('/open-entry')
  })
})
