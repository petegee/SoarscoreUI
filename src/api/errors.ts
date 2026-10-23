// How a failed engine call reaches the UI (docs/architecture.md §5;
// generated-api-client.md WI-2). The engine answers every
// failure with an RFC 9457 ProblemDetails whose `title` is a stable code, so
// screens branch on `code` and never on `detail`.

/** One validation defect from a ProblemDetails `defects` array. */
export interface Defect {
  code: string
  path: string
  message: string
}

/**
 * A failed engine call. `code` is one of:
 * - the engine's stable failure code (the ProblemDetails `title`), such as
 *   `openEntry.alreadyOpen` or `auth.notAuthenticated`;
 * - `http.<status>` when the error body is not a ProblemDetails, such as a
 *   proxy's error page;
 * - `network.unreachable`, with `status` 0, when no response arrived at all.
 */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly detail: string | undefined
  readonly defects: readonly Defect[]

  constructor(status: number, code: string, detail?: string, defects: readonly Defect[] = [], options?: ErrorOptions) {
    super(detail ? `${code}: ${detail}` : code, options)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.detail = detail
    this.defects = defects
  }

  /** The error for a non-2xx response, from its body as JSON (or raw text). */
  static fromResponse(status: number, body: unknown): ApiError {
    if (!isProblem(body)) return new ApiError(status, `http.${status}`)
    return new ApiError(
      status,
      body.title,
      typeof body.detail === 'string' ? body.detail : undefined,
      toDefects(body.defects),
    )
  }

  /** The error for a request that got no response (offline, DNS, CORS refusal). */
  static unreachable(cause: unknown): ApiError {
    return new ApiError(0, 'network.unreachable', 'The engine could not be reached.', [], {
      cause,
    })
  }
}

/** True when `error` is an ApiError, and has `code` if one is given. */
export function isApiError(error: unknown, code?: string): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code)
}

function isProblem(body: unknown): body is { title: string; detail?: unknown; defects?: unknown } {
  return (
    typeof body === 'object' && body !== null && 'title' in body && typeof body.title === 'string' && body.title !== ''
  )
}

function toDefects(raw: unknown): Defect[] {
  if (!Array.isArray(raw)) return []
  return raw.filter(isDefect)
}

function isDefect(d: unknown): d is Defect {
  return (
    typeof d === 'object' &&
    d !== null &&
    'code' in d &&
    typeof d.code === 'string' &&
    'path' in d &&
    typeof d.path === 'string' &&
    'message' in d &&
    typeof d.message === 'string'
  )
}
