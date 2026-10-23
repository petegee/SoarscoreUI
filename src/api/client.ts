// The one way the UI talks to the SoarScore2 engine
// (generated-api-client.md WI-2; docs/architecture.md §5
// and §9). The types come from the engine's own OpenAPI document
// (`schema.d.ts`, from `npm run api:generate`). This module adds what the
// document can't say:
// - the bearer token, asked for on every call;
// - the warnings envelope that commands with advisories send instead of the
//   bare value (OpenAPI documents only the bare shape);
// - failures as `ApiError`, keyed by the engine's stable code.

import createClient from 'openapi-fetch'
import { ApiError } from './errors'
import type { components, paths } from './schema'

/** A schema from the engine's OpenAPI document, by name. */
export type Schema<Name extends keyof components['schemas']> = components['schemas'][Name]

/** An advisory the engine attached to a successful command. */
export interface Warning {
  code: string
  message: string
  subjects?: { kind: string; id: string }[] | null
}

/** A command's result: its value, plus any warnings (none when the engine sent none). */
export interface Outcome<T> {
  value: T
  warnings: Warning[]
}

export type QueryPath = {
  [P in keyof paths]: paths[P] extends { get: { responses: object } } ? P : never
}[keyof paths]

export type CommandPath = {
  [P in keyof paths]: paths[P] extends { post: { responses: object } } ? P : never
}[keyof paths]

type Ok<Operation> = Operation extends {
  responses: { 200: { content: { 'application/json': infer Body } } }
}
  ? Body
  : never

export type QueryResult<P extends QueryPath> = Ok<paths[P]['get']>
export type CommandResult<P extends CommandPath> = Ok<paths[P]['post']>

/** A query's parameters, by name (the test fake reads them typed). */
export type QueryParams<P extends QueryPath> = paths[P]['get']['parameters'] extends { query?: infer Params }
  ? NonNullable<Params>
  : never

/** A command's body (the test fake reads it typed). */
export type CommandBody<P extends CommandPath> = paths[P]['post'] extends {
  requestBody?: { content: { 'application/json': infer Body } }
}
  ? Body
  : never

/** A query's parameters as a rest tuple: required, optional or none at all. */
type QueryArgs<P extends QueryPath> = paths[P]['get']['parameters'] extends {
  query: infer Params
}
  ? [params: Params]
  : paths[P]['get']['parameters'] extends { query?: infer Params }
    ? [NonNullable<Params>] extends [never]
      ? []
      : [params?: NonNullable<Params>]
    : []

/** A command's body as a rest tuple: required, or optional for a bodiless command. */
type CommandArgs<P extends CommandPath> = paths[P]['post'] extends {
  requestBody: { content: { 'application/json': infer Body } }
}
  ? [body: Body]
  : paths[P]['post'] extends { requestBody?: { content: { 'application/json': infer Body } } }
    ? [body?: Body]
    : []

export interface EngineClientOptions {
  /** The engine's origin, such as `http://localhost:5000`. */
  baseUrl: string
  /**
   * The caller's access token, asked for on every call. `undefined` makes the
   * call anonymous. A rejection propagates as it is.
   */
  getToken: () => Promise<string | undefined>
  /** Replaces the global `fetch`, for tests. */
  fetch?: typeof globalThis.fetch
}

export type EngineClient = ReturnType<typeof createEngineClient>

/** What openapi-fetch answers with, its 200 body typed as the caller says. */
interface Answer<Data> {
  data: Data
  error?: unknown
  response: Response
}

/**
 * openapi-fetch's client, seen through untyped paths. Its own signatures are
 * resolved per path, and stay unresolved for a generic path, so no argument
 * can be shown to fit them inside `query` and `command`. The client is cast
 * to this once, below: the module's one cast. The public `query` and
 * `command` signatures carry the document's types, and client.test.ts's type
 * tests hold them to it. `data` is undefined only for an empty body, which no
 * engine read sends.
 */
interface UntypedClient {
  GET<Data>(path: string, init: { params: { query: unknown }; headers: Record<string, string> }): Promise<Answer<Data>>
  POST<Data>(path: string, init: { body: unknown; headers: Record<string, string> }): Promise<Answer<Data>>
}

export function createEngineClient({ baseUrl, getToken, fetch }: EngineClientOptions) {
  const client = createClient<paths>({ baseUrl, fetch }) as unknown as UntypedClient

  async function send<Data>(call: (headers: Record<string, string>) => Promise<Answer<Data>>): Promise<Data> {
    const token = await getToken()
    let result
    try {
      result = await call(token ? { Authorization: `Bearer ${token}` } : {})
    } catch (cause) {
      // fetch rejects with a TypeError when no response arrives. Anything else
      // (an abort, a malformed 200 body) is not "unreachable" and stays as it is.
      if (cause instanceof TypeError) throw ApiError.unreachable(cause)
      throw cause
    }
    if (!result.response.ok) throw ApiError.fromResponse(result.response.status, result.error)
    return result.data
  }

  return {
    /** GETs a query. Resolves to its typed 200 body, or rejects with an `ApiError`. */
    async query<P extends QueryPath>(path: P, ...[params]: QueryArgs<P>): Promise<QueryResult<P>> {
      return send((headers) => client.GET<QueryResult<P>>(path, { params: { query: params }, headers }))
    },

    /**
     * POSTs a command. Resolves to its value and any warnings, or rejects with
     * an `ApiError`.
     */
    async command<P extends CommandPath>(path: P, ...[body]: CommandArgs<P>): Promise<Outcome<CommandResult<P>>> {
      // A command with advisories answers with the warnings envelope instead
      // of its bare value; the document shows only the bare value.
      const answer = await send((headers) =>
        client.POST<CommandResult<P> | Outcome<CommandResult<P>>>(path, { body, headers }),
      )
      return toOutcome(answer)
    },
  }
}

function toOutcome<T>(body: T | Outcome<T>): Outcome<T> {
  return isEnvelope(body) ? body : { value: body, warnings: [] }
}

// Exactly `{ value, warnings: [...] }`. A bare value can itself have a `value`
// key (every id is `{ "value": "<guid>" }`), so the warnings array decides.
function isEnvelope<T>(body: T | Outcome<T>): body is Outcome<T> {
  return (
    typeof body === 'object' &&
    body !== null &&
    Object.keys(body).length === 2 &&
    'value' in body &&
    'warnings' in body &&
    Array.isArray(body.warnings)
  )
}
