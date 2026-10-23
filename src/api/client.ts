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

export function createEngineClient({ baseUrl, getToken, fetch }: EngineClientOptions) {
  const client = createClient<paths>({ baseUrl, fetch })

  async function send(
    call: (headers: Record<string, string>) => Promise<{ data?: unknown; error?: unknown; response: Response }>,
  ): Promise<unknown> {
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

  // openapi-fetch's per-path overloads can't be met through a generic path, so
  // the two calls below are cast; the public signatures carry the types.
  return {
    /** GETs a query. Resolves to its typed 200 body, or rejects with an `ApiError`. */
    async query<P extends QueryPath>(path: P, ...[params]: QueryArgs<P>): Promise<QueryResult<P>> {
      const body = await send((headers) =>
        client.GET(path as never, { params: { query: params }, headers } as never),
      )
      return body as QueryResult<P>
    },

    /**
     * POSTs a command. Resolves to its value and any warnings, or rejects with
     * an `ApiError`.
     */
    async command<P extends CommandPath>(
      path: P,
      ...[body]: CommandArgs<P>
    ): Promise<Outcome<CommandResult<P>>> {
      const result = await send((headers) => client.POST(path as never, { body, headers } as never))
      return toOutcome(result) as Outcome<CommandResult<P>>
    },
  }
}

function toOutcome(body: unknown): Outcome<unknown> {
  return isEnvelope(body) ? body : { value: body, warnings: [] }
}

// Exactly `{ value, warnings: [...] }`. A bare value can itself have a `value`
// key (every id is `{ "value": "<guid>" }`), so the warnings array decides.
function isEnvelope(body: unknown): body is Outcome<unknown> {
  return (
    typeof body === 'object' &&
    body !== null &&
    Object.keys(body).length === 2 &&
    'value' in body &&
    'warnings' in body &&
    Array.isArray(body.warnings)
  )
}
