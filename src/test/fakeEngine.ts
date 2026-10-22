// A small in-memory stand-in for the parts of the engine the organise screens
// use. It records every call, and keeps just enough state for a flow to read
// back what it wrote. It is not the engine: it enforces only the refusals the
// UI must handle, using the engine's own codes.

import { json, type Respond } from './app'

export interface FakePerson {
  id: string
  name: string
  email: string
  roles: ('Competitor' | 'Organiser')[]
  clubName?: string
}

interface FakeCompetitor {
  id: string
  personId: string
  number: number
  withdrawnAt: string | null
}

/** One task-round's draw: its task and its groups of competitor ids. */
export interface FakeTaskRound {
  taskRef: string
  groups: string[][]
}

/** A drawn round: one entry per task the round flies, in definition order. */
export interface FakeRound {
  /** The first task-round's task, kept so single-task fixtures read as before. */
  taskRef: string
  /** The first task-round's groups, kept so single-task fixtures read as before. */
  groups: string[][]
  /** Every task-round's draw; absent means the single task-round above. */
  taskRounds?: FakeTaskRound[]
  state?: 'Drawn' | 'Complete' | 'Annulled'
}

/** A drawn phase: per round, its task-rounds and their groups of competitor ids. */
export interface FakePhase {
  status: 'drawn' | 'accepted'
  rounds: FakeRound[]
  warnings?: { code: string; message: string }[]
}

type Value = { kind: 'Number' | 'Flag'; number?: number | null; flag?: boolean | null }

/** An entry: one competitor's turn in a group of a task-round (round ordinal, task-round 1). */
export interface FakeEntry {
  id: string
  round: number
  /** The task-round ordinal within the round (absent means 1: a single-task draw). */
  taskRound?: number
  groupId: string
  competitorId: string
  role: 'Original' | 'Entitled' | 'Filler'
  annulled?: boolean
  /** Penalties recorded against the entry, as the event log lists them. */
  penalties?: {
    infractionType: string
    scope: string
    by?: string
    /** The log's actor: a person id, or null for an event with none; omitted means Pete. */
    actorId?: string | null
  }[]
  flights: {
    sequence: number
    measurements: Record<string, Value>
    originals?: Record<string, Value>
    instruments?: Record<string, string | null>
    capturedAts?: Record<string, string>
    measurementAmendments?: Record<
      string,
      { newValue: Value; instrument: string | null; reason: string; by: string; at: string }[]
    >
  }[]
}

export interface FakeMetric {
  name: string
  kind: 'Number' | 'Flag'
  unit?: string | null
  whenNotRecorded?: Value | null
}

export interface FakeTask {
  code: string
  name: string
  metrics?: FakeMetric[]
  flights?: { $kind: string; count?: number }
  maxLaunches?: number | null
  /** Metrics a landing table scores: emitted as lookup score terms. */
  lookups?: string[]
  /** The task's group constraint, as the class definition carries it. */
  group?: { minPerGroup: number | { param: string }; minEnforcement?: 'Shall' | 'Should' | null } | null
}

export interface FakeTape {
  key: string
  displayName: string
  unit: string
  marks: { upTo: number; reading: number }[]
  offTapeReading: number | null
}

export const TAPES: FakeTape[] = [
  {
    key: 'tape-nz-f3j-side',
    displayName: 'NZ F3J side',
    unit: 'm',
    marks: [
      { upTo: 1, reading: 50 },
      { upTo: 15, reading: 30 },
    ],
    offTapeReading: 0,
  },
  {
    key: 'tape-measure',
    displayName: 'Tape measure',
    unit: 'm',
    marks: [{ upTo: 10, reading: 10 }],
    offTapeReading: null,
  },
]

export interface FakeCompetition {
  id: string
  name: string
  location?: string
  startDate?: string
  endDate?: string
  className?: string
  /** Shorthand for an accepted phase with no rounds. */
  drawAccepted?: boolean
  phase?: FakePhase | null
  /** The class's draw: one fixed task (the default), or a task chosen per round. */
  classPhase?: FakeClassPhase
  /** Class parameters the fake's definition declares. */
  parameters?: FakeParameter[]
  /** Current bindings, as POST /bind-parameter stored them. */
  parameterBindings?: { parameterName: string; boundValue: { kind: string; number?: number | null; flag?: boolean | null }; by: string }[]
  /** The picked set, as POST /declare-instruments stored it (undefined = never picked). */
  declaredInstruments?: { instrument: string; metric: string; scale: { unit: string; marks: { upTo: number; reading: number }[]; offScaleReading?: number | null; readingSet?: number[] } }[] | null
  /** Refuse the next declare/correct with this code (test knob). */
  declareRefusal?: string
  /** A score read refused by design, such as `score.reflightRequiresRuling`. */
  /** Warnings the next /draw-phase comes back with. */
  drawWarnings?: { code: string; message: string }[]
  /** Refuse /draw-phase as an unbound group-size parameter would. */
  parameterUnbound?: boolean
  /** A score read refused by design, such as `score.reflightRequiresRuling`. */
  scoreRefusal?: string
  /** The engine's `detail` to send with `scoreRefusal`, naming the pilot, task-round or parameter. */
  scoreRefusalDetail?: string
  /** What /competition-result gives. The test supplies the engine's numbers; the fake derives nothing. */
  standings?: { competitorId: string; score: number; placing: number | null; disqualified?: boolean }[]
  /** Ties waiting to be settled, for /competition-pending-tie-breaks; `directive` is its `$kind`. */
  pendingTies?: { competitorIds: string[]; sharedPlace: number; directive: string }[]
  /** /competition-team-result, as the engine gives it. */
  teamStandings?: { derived: unknown; declared: unknown }
  /** The finalisations /competition lists. */
  finalisations?: unknown[]
  /** Penalties the organiser recorded, as /competition lists them. */
  penalties?: unknown[]
  /** Refuse the next /finalise-competition with this code (test knob). */
  finaliseRefusal?: string
  /** Refuse /finalise-competition while a round is still open, as the engine's MinRounds gate does. */
  finaliseRequiresComplete?: boolean
  /** Scores exist against the draw, so /reject-draw is refused. */
  entriesExist?: boolean
  /** The stored team link rides on the group, as GET /competition emits it. */
  protectionGroups?: { id: { value: string }; name: string; scoringTeamRef?: { value: string } | null }[]
  /**
   * Advisories /protect-scoring-team returns instead of the ones it derives from
   * the team (test knob for the no-subject fallback, as a draw warning with
   * `"subjects": null` arrives).
   */
  protectWarnings?: { code: string; message: string; subjects?: { kind: string; id: string }[] | null }[]
  /** Scoring-team names only, so the protection-group name-taken test can prove cross-kind coincidence is allowed. */
  scoringTeams?: { id: { value: string }; name: string }[]
  /** Scoring-team memberships, as POST /assign-scoring-team-membership stores them. */
  scoringTeamMemberships?: { competitorRef: { value: string }; teamRef: { value: string }; contributes: boolean }[]
  /** The team classification, as POST /configure-team-classification stored it (absent means never configured). */
  teamClassification?: { enabled: boolean; method: string } | null
  protectionGroupMemberships?: { competitorRef: { value: string }; groupRef: { value: string } }[]
  violations?: { roundOrdinal: number; taskRoundOrdinal?: number; groupOrdinal: number; competitorA: string; competitorB: string }[]
  capturePolicy?: { mode: string; capturers: { value: string }[] } | null
  /** The back-to-back policy, as POST /configure-back-to-back-policy stored it (absent means prevented). */
  allowBackToBacks?: boolean
  competitors?: FakeCompetitor[]
  entries?: FakeEntry[]
}

export interface FakeClassPhase {
  tasks: FakeTask[]
  rounds?: { kind: 'FixedSequence' | 'ChooseFromCatalogue'; requireDistinctTaskPerRound?: boolean; maxRounds?: number; tasksPerRound?: number }
  /** Penalty definitions the class publishes, as /competition lists them. */
  penalties?: unknown[]
}

export interface FakeParameter {
  name: string
  kind?: 'Number' | 'Flag'
  unit?: string | null
  defaultValue?: { kind: string; number?: number | null; flag?: boolean | null } | null
  allowedValues?: { kind: string; number?: number | null; flag?: boolean | null }[]
  boundAt?: 'CompetitionSetup' | 'BeforeFlying' | 'PerRound'
  label?: string | null
  description?: string | null
}

export const DURATION_METRICS: FakeMetric[] = [
  { name: 'flightTime', kind: 'Number', unit: 's' },
  { name: 'landingDistance', kind: 'Number', unit: 'm' },
  { name: 'overflySeconds', kind: 'Number', unit: 's', whenNotRecorded: { kind: 'Number', number: 0 } },
  { name: 'touchedByCompetitor', kind: 'Flag', whenNotRecorded: { kind: 'Flag', flag: false } },
]

export const FIXED_TASK: FakeClassPhase = {
  tasks: [{ code: 'F5J', name: 'Thermal duration', metrics: DURATION_METRICS }],
  rounds: { kind: 'FixedSequence', maxRounds: 20 },
}

const HAND_LAUNCH_METRICS: FakeMetric[] = [
  { name: 'flightTime', kind: 'Number', unit: 's' },
  { name: 'landedWithinWindow', kind: 'Flag', whenNotRecorded: { kind: 'Flag', flag: true } },
]

export const TASK_CATALOGUE: FakeClassPhase = {
  tasks: [
    { code: 'A', name: 'Last flight', metrics: HAND_LAUNCH_METRICS },
    { code: 'B', name: 'Next to last flight', metrics: HAND_LAUNCH_METRICS, flights: { $kind: 'lastN', count: 2 } },
    { code: 'C', name: 'All up, last down', metrics: HAND_LAUNCH_METRICS, flights: { $kind: 'all' }, maxLaunches: 3 },
  ],
  rounds: { kind: 'ChooseFromCatalogue', requireDistinctTaskPerRound: false },
}

export interface Call {
  method: string
  path: string
  query: Record<string, string>
  body: unknown
}

export const CLASSES = [
  {
    id: 'f5j-2',
    contentHash: 'hash-f5j-2026',
    name: 'RC Electric Powered Thermal Duration Gliders',
    faiDesignation: 'F5J',
    version: '2026',
    publishedAt: '2026-01-01T00:00:00Z',
    retiredAt: null,
  },
  {
    id: 'f5j-1',
    contentHash: 'hash-f5j-2025',
    name: 'RC Electric Powered Thermal Duration Gliders',
    faiDesignation: 'F5J',
    version: '2025',
    publishedAt: '2025-01-01T00:00:00Z',
    retiredAt: null,
  },
  {
    id: 'ales',
    contentHash: 'hash-ales',
    name: 'ALES 200 (Altitude Limited Electric Soaring)',
    faiDesignation: null,
    version: '1',
    publishedAt: '2025-06-01T00:00:00Z',
    retiredAt: null,
  },
]

export class FakeEngine {
  readonly calls: Call[] = []
  readonly people: FakePerson[]
  readonly competitions: FakeCompetition[]
  private readonly me: FakePerson
  /** Commands whose next response is lost after the engine applied them, as a dropped connection would. */
  readonly loseNextResponse = new Set<string>()
  private nextId = 100 // clear of the ids tests give their fixtures

  constructor(
    me: FakePerson,
    { people = [], competitions = [] }: { people?: FakePerson[]; competitions?: FakeCompetition[] } = {},
  ) {
    this.me = me
    this.people = [me, ...people]
    this.competitions = competitions.map((c) => ({
      competitors: [],
      capturePolicy: null,
      allowBackToBacks: false,
      entries: [],
      phase: c.drawAccepted ? { status: 'accepted', rounds: [] } : null,
      ...c,
    }))
  }

  /** The commands sent after sign-in, in order, as `METHOD /path`. */
  get commands(): string[] {
    return this.calls
      .filter((c) => c.method === 'POST' && c.path !== '/link-sign-in')
      .map((c) => `${c.method} ${c.path}`)
  }

  respond: Respond = async (request) => {
    const url = new URL(request.url)
    const query = Object.fromEntries(url.searchParams)
    const text = await request.text()
    const body = text ? JSON.parse(text) : undefined
    this.calls.push({ method: request.method, path: url.pathname, query, body })

    switch (`${request.method} ${url.pathname}`) {
      case 'POST /link-sign-in':
        return json({ personId: { value: this.me.id } })
      case 'GET /who-am-i':
        return json({
          isAuthenticated: true,
          personId: { value: this.me.id },
          roles: this.me.roles,
          name: this.me.name,
        })
      case 'GET /competitions':
        return json(this.competitions.map((c) => this.summary(c)))
      case 'GET /competition':
        return this.withCompetition(query.Id, (c) =>
          json({ competition: this.record(c), pairwiseCoOccurrence: [] }),
        )
      case 'GET /competition-roster':
        return this.withCompetition(query.CompetitionRef, (c) => json(this.roster(c)))
      case 'GET /class-definitions':
        return json(CLASSES)
      case 'GET /people':
        return this.findPeople(query)
      case 'GET /person':
        return this.getPerson(query.Id)
      case 'POST /create-competition':
        return this.createCompetition(body)
      case 'POST /register-person':
        return this.registerPerson(body)
      case 'POST /register-competitor':
        return this.withCompetition(body.competitionId.value, (c) => this.registerCompetitor(c, body))
      case 'POST /withdraw-competitor':
        return this.withCompetition(body.competitionId.value, (c) => {
          const competitor = c.competitors!.find((k) => k.id === body.competitorId.value)!
          competitor.withdrawnAt = '2026-10-03T01:00:00Z'
          return json({ value: competitor.id })
        })
      case 'POST /configure-capture-policy':
        return this.withCompetition(body.competitionRef.value, (c) => {
          c.capturePolicy = body.policy
          return json({ value: c.id })
        })
      case 'POST /configure-back-to-back-policy':
        return this.withCompetition(body.competitionRef.value, (c) => {
          if (!body.by?.trim()) return refuse('configureBackToBackPolicy.byBlank')
          c.allowBackToBacks = body.allowBackToBacks
          return json({ value: c.id })
        })
      case 'POST /bind-parameter':
        return this.withCompetition(body.competitionRef.value, (c) => this.bindParameter(c, body))
      case 'GET /tapes':
        return json(TAPES)
      case 'POST /declare-instruments':
        return this.withCompetition(body.competitionRef.value, (c) => this.declareInstruments(c, body))
      case 'POST /correct-instrument-declaration':
        return this.withCompetition(body.competitionRef.value, (c) => this.correctInstruments(c, body))
      case 'POST /draw-phase':
        return this.withCompetition(body.competitionId.value, (c) => this.drawPhase(c, body))
      case 'POST /accept-draw':
        return this.withCompetition(body.competitionId.value, (c) => {
          if (!c.phase) return refuse('acceptDraw.noDrawnPhase')
          if (c.phase.status === 'accepted') return refuse('acceptDraw.alreadyAccepted')
          c.phase.status = 'accepted'
          return json({ value: c.id })
        })
      case 'POST /reject-draw':
        return this.withCompetition(body.competitionRef.value, (c) => {
          if (!c.phase) return refuse('rejectDraw.noDrawnPhase')
          if (!body.reason?.trim()) return refuse('rejectDraw.reasonRequired')
          if (c.entriesExist) return refuse('rejectDraw.entriesExist')
          c.phase = null
          return json({ value: c.id })
        })
      case 'POST /define-protection-group':
        return this.withCompetition(body.competitionRef.value, (c) => this.defineProtectionGroup(c, body))
      case 'POST /add-protection-group-member':
        return this.withCompetition(body.competitionRef.value, (c) => this.addProtectionGroupMember(c, body))
      case 'POST /remove-protection-group-member':
        return this.withCompetition(body.competitionRef.value, (c) => this.removeProtectionGroupMember(c, body))
      case 'POST /define-scoring-team':
        return this.withCompetition(body.competitionRef.value, (c) => this.defineScoringTeam(c, body))
      case 'POST /assign-scoring-team-membership':
        return this.withCompetition(body.competitionRef.value, (c) => this.assignScoringTeamMembership(c, body))
      case 'POST /clear-scoring-team-membership':
        return this.withCompetition(body.competitionRef.value, (c) => this.clearScoringTeamMembership(c, body))
      case 'POST /configure-team-classification':
        return this.withCompetition(body.competitionRef.value, (c) => this.configureTeamClassification(c, body))
      case 'POST /protect-scoring-team':
        return this.withCompetition(body.competitionRef.value, (c) => this.protectScoringTeam(c, body))
      case 'GET /draw-matrix':
        return this.withCompetition(query.CompetitionRef, (c) =>
          c.phase ? json(this.drawMatrix(c)) : refuse('drawMatrix.phaseNotFound', 404),
        )
      case 'GET /draw-diagnostics':
        return this.withCompetition(query.CompetitionRef, (c) =>
          json({
            violations: (c.violations ?? []).map((v) => ({
              phaseOrdinal: 0,
              roundOrdinal: v.roundOrdinal,
              taskRoundOrdinal: v.taskRoundOrdinal ?? 1,
              groupOrdinal: v.groupOrdinal,
              competitorA: { value: v.competitorA },
              competitorB: { value: v.competitorB },
            })),
          }),
        )
      case 'POST /open-entry':
        return this.lose('/open-entry', this.withCompetition(body.competitionRef.value, (c) => this.openEntry(c, body)))
      case 'POST /open-flight':
        return this.lose('/open-flight', this.withEntry(body.entryRef.value, (c, e) => this.openFlight(c, e, body)))
      case 'POST /capture-measurement':
        return this.lose(
          '/capture-measurement',
          this.withEntry(body.entryRef.value, (c, e) => this.capture(c, e, body)),
        )
      case 'POST /amend-measurement':
        return this.withEntry(body.entryRef.value, (c, e) => this.amend(c, e, body))
      case 'GET /entries':
        return this.withCompetition(query.CompetitionRef, (c) =>
          json(
            c.entries!
              .filter(
                (e) =>
                  (!query.RoundOrdinal || e.round === Number(query.RoundOrdinal)) &&
                  (!query.CompetitorRef || e.competitorId === query.CompetitorRef),
              )
              .map((e) => ({
                id: { value: e.id },
                competitionRef: { value: c.id },
                phaseOrdinal: 0,
                roundOrdinal: e.round,
                taskRoundOrdinal: e.taskRound ?? 1,
                groupRef: { value: e.groupId },
                competitorRef: { value: e.competitorId },
                role: e.role,
              })),
          ),
        )
      case 'GET /entry':
        return this.entryView(query.Id)
      case 'GET /task-round-recording':
        return this.withCompetition(query.CompetitionRef, (c) =>
          this.recording(c, Number(query.RoundOrdinal), Number(query.TaskRoundOrdinal) || 1),
        )
      case 'GET /competition-result':
        return this.withCompetition(query.CompetitionRef, (c) =>
          c.scoreRefusal
            ? refuse(c.scoreRefusal, 400, c.scoreRefusalDetail ?? 'Task-round 0.1.1 needs a reflight ruling.')
            : json({
                scores: (c.standings ?? []).map((s) => ({
                  competitorRef: { value: s.competitorId },
                  score: s.score,
                  disqualified: s.disqualified ?? false,
                  placing: s.placing,
                })),
              }),
        )
      case 'GET /competition-pending-tie-breaks':
        return this.withCompetition(query.CompetitionRef, (c) =>
          c.scoreRefusal
            ? refuse(c.scoreRefusal)
            : json({
                ties: (c.pendingTies ?? []).map((t) => ({
                  phaseOrdinal: 0,
                  competitorRefs: t.competitorIds.map((value) => ({ value })),
                  sharedPlace: t.sharedPlace,
                  directive: { $kind: t.directive },
                })),
              }),
        )
      case 'GET /competition-team-result':
        return this.withCompetition(query.CompetitionRef, (c) =>
          json(c.teamStandings ?? { derived: null, declared: null }),
        )
      case 'GET /competition-event-log':
        return this.withCompetition(query.Id, (c) =>
          json(this.eventLog(c, query.IncludePayload === 'true')),
        )
      case 'GET /task-round-result':
        return this.withCompetition(query.CompetitionRef, (c) =>
          this.result(c, Number(query.RoundOrdinal), query.GroupRef, Number(query.TaskRoundOrdinal) || 1),
        )
      case 'POST /finalise-competition':
        return this.withCompetition(body.competitionRef.value, (c) => this.finalise(c, body))
      case 'POST /complete-task-round':
        return this.withCompetition(body.competitionRef.value, (c) => this.completeRound(c, body))
      default:
        return json({ title: 'test.unexpectedCall', status: 500 }, 500)
    }
  }

  // ---- Capture ---------------------------------------------------------------

  /** The entry's flight as the engine holds it, for assertions. */
  measurement(entryId: string, sequence: number, metric: string): Value | undefined {
    for (const c of this.competitions) {
      const entry = c.entries!.find((e) => e.id === entryId)
      if (entry) return entry.flights.find((f) => f.sequence === sequence)?.measurements[metric]
    }
    return undefined
  }

  private lose(path: string, response: Response): Response {
    if (response.ok && this.loseNextResponse.delete(path)) throw new TypeError('Failed to fetch')
    return response
  }

  private admitted(c: FakeCompetition): boolean {
    if (this.me.roles.includes('Organiser')) return true
    const policy = c.capturePolicy
    if (!policy || policy.mode === 'OrganisersOnly') return false
    if (policy.mode === 'AnyRegisteredPerson') return true
    if (policy.mode === 'CompetitorsOnly' || policy.mode === 'OwnEntryOnly') return this.standing(c) !== undefined
    return policy.capturers.some((p) => p.value === this.me.id)
  }

  /** My live (non-withdrawn) competitor in the competition, if I hold one. */
  private standing(c: FakeCompetition): FakeCompetitor | undefined {
    return c.competitors!.find((k) => k.personId === this.me.id && !k.withdrawnAt)
  }

  /** The own-entry binding (D10 step 8): not my entry ⇒ `notOwnEntry`. */
  private ownEntryRefused(c: FakeCompetition, competitorId: string): Response | null {
    if (c.capturePolicy?.mode !== 'OwnEntryOnly' || this.me.roles.includes('Organiser')) return null
    return this.standing(c)?.id === competitorId
      ? null
      : refuse('auth.capturePolicy.notOwnEntry', 403)
  }

  private task(c: FakeCompetition, round: number, taskRoundOrdinal = 1): FakeTask {
    const taskRef = taskRoundsOf(c.phase!.rounds[round - 1])[taskRoundOrdinal - 1]?.taskRef
    return (c.classPhase ?? FIXED_TASK).tasks.find((t) => t.code === taskRef)!
  }

  private withEntry(id: string, then: (c: FakeCompetition, e: FakeEntry) => Response): Response {
    for (const c of this.competitions) {
      const entry = c.entries!.find((e) => e.id === id)
      if (entry) {
        if (!this.admitted(c)) return refuse('auth.capturePolicy.denied', 403)
        const binding = this.ownEntryRefused(c, entry.competitorId)
        if (binding) return binding
        if (entry.annulled) return refuse('entry.annulled')
        return then(c, entry)
      }
    }
    return refuse('entry.notFound', 404)
  }

  private openEntry(
    c: FakeCompetition,
    body: { roundOrdinal: number; groupRef: { value: string }; competitorRef: { value: string } },
  ): Response {
    if (!this.admitted(c)) return refuse('auth.capturePolicy.denied', 403)
    const binding = this.ownEntryRefused(c, body.competitorRef.value)
    if (binding) return binding
    if (!c.phase) return refuse('openEntry.phaseNotDrawn')
    if (c.phase.status !== 'accepted') return refuse('entry.drawNotAccepted')
    const round = c.phase.rounds[body.roundOrdinal - 1]
    if (!round) return refuse('openEntry.roundNotFound')
    // Group ids name the task-round on multi-task draws (`g-{round}-{taskRound}-{group}`);
    // single-task draws keep the legacy `g-{round}-{group}` shape.
    const parts = body.groupRef.value.split('-')
    const taskRoundOrdinal = parts.length > 3 ? Number(parts[2]) : 1
    const g = Number(parts.length > 3 ? parts[3] : parts[2]) - 1
    const drawn = taskRoundsOf(round)[taskRoundOrdinal - 1]
    const group = drawn?.groups[g]
    if (!group) return refuse('openEntry.groupNotFound')
    if (round.state === 'Complete' || round.state === 'Annulled') return refuse('openEntry.taskRoundClosed')
    if (!group.includes(body.competitorRef.value)) return refuse('openEntry.competitorNotDrawn')
    if (c.competitors!.find((k) => k.id === body.competitorRef.value)?.withdrawnAt) {
      return refuse('openEntry.competitorWithdrawn')
    }
    const live = c.entries!.find(
      (e) => e.round === body.roundOrdinal && (e.taskRound ?? 1) === taskRoundOrdinal && e.competitorId === body.competitorRef.value && !e.annulled,
    )
    if (live) return refuse('openEntry.alreadyOpen', 400, 'An entry is already open for this competitor in this task-round.')
    const entry: FakeEntry = {
      id: this.id('e'),
      round: body.roundOrdinal,
      taskRound: taskRoundOrdinal,
      groupId: body.groupRef.value,
      competitorId: body.competitorRef.value,
      role: 'Original',
      flights: [],
    }
    c.entries!.push(entry)
    return json({ value: entry.id })
  }

  private openFlight(c: FakeCompetition, e: FakeEntry, body: { sequence: number }): Response {
    if (body.sequence < 1) return refuse('openFlight.sequenceNotPositive')
    if (e.flights.some((f) => f.sequence === body.sequence)) {
      return refuse('openFlight.duplicateSequence', 400, `Launch ${body.sequence} has already been opened.`)
    }
    const max = this.task(c, e.round, e.taskRound ?? 1).maxLaunches
    if (max && e.flights.length >= max) return refuse('openFlight.maxLaunchesExceeded')
    e.flights.push({ sequence: body.sequence, measurements: {} })
    e.flights.sort((a, b) => a.sequence - b.sequence)
    return json({ value: e.id })
  }

  private capture(
    c: FakeCompetition,
    e: FakeEntry,
    body: { flightSequence: number; metric: string; value: Value; instrument?: string | null },
  ) {
    const flight = e.flights.find((f) => f.sequence === body.flightSequence)
    if (!flight) return refuse('captureMeasurement.flightNotFound')
    const metric = (this.task(c, e.round, e.taskRound ?? 1).metrics ?? []).find((m) => m.name === body.metric)
    if (!metric) return refuse('captureMeasurement.metricNotDeclared')
    if (metric.kind !== body.value.kind) return refuse('captureMeasurement.kindMismatch')
    if (flight.measurements[body.metric]) return refuse('captureMeasurement.alreadyCaptured')
    const declared = c.declaredInstruments?.find((d) => d.metric === body.metric)
    if (declared && body.instrument === declared.instrument && body.value.kind === 'Number') {
      const allowed =
        declared.scale.readingSet && declared.scale.readingSet.length > 0
          ? declared.scale.readingSet
          : [...declared.scale.marks.map((m) => m.reading), ...(declared.scale.offScaleReading != null ? [declared.scale.offScaleReading] : [])]
      if (!allowed.includes(body.value.number!)) return refuse('captureMeasurement.readingNotOnScale')
    }
    flight.measurements[body.metric] = body.value
    flight.originals = { ...flight.originals, [body.metric]: body.value }
    flight.capturedAts = { ...flight.capturedAts, [body.metric]: '2026-10-03T01:00:00Z' }
    flight.instruments = { ...flight.instruments, [body.metric]: body.instrument ?? null }
    return json({ value: e.id })
  }

  private amend(
    _c: FakeCompetition,
    e: FakeEntry,
    body: { flightSequence: number; metric: string; newValue: Value; reason: string; by: string; instrument?: string | null; changeInstrument?: boolean },
  ) {
    const flight = e.flights.find((f) => f.sequence === body.flightSequence)
    if (!flight) return refuse('amendMeasurement.flightNotFound')
    if (!flight.measurements[body.metric]) return refuse('amendMeasurement.notCaptured')
    if (!body.reason?.trim()) return refuse('amendMeasurement.reasonRequired')
    if (!body.by?.trim()) return refuse('amendMeasurement.byRequired')
    flight.measurements[body.metric] = body.newValue
    if (body.changeInstrument) flight.instruments = { ...flight.instruments, [body.metric]: body.instrument ?? null }
    const amendment = {
      newValue: body.newValue,
      instrument: flight.instruments?.[body.metric] ?? null,
      reason: body.reason,
      by: body.by,
      at: '2026-10-03T02:00:00Z',
    }
    flight.measurementAmendments = {
      ...flight.measurementAmendments,
      [body.metric]: [...(flight.measurementAmendments?.[body.metric] ?? []), amendment],
    }
    return json({ value: e.id })
  }

  private entryView(id: string): Response {
    for (const c of this.competitions) {
      const entry = c.entries!.find((e) => e.id === id)
      if (!entry) continue
      return json({
        id: { value: entry.id },
        competitionRef: { value: c.id },
        phaseOrdinal: 0,
        roundOrdinal: entry.round,
        taskRoundOrdinal: entry.taskRound ?? 1,
        groupRef: { value: entry.groupId },
        competitorRef: { value: entry.competitorId },
        role: entry.role,
        countsForRoundOrdinal: null,
        reason: null,
        annulment: entry.annulled
          ? { reason: 'Reflown under protest', by: 'Organiser', at: '2026-10-03T03:00:00Z' }
          : null,
        flights: [...entry.flights]
          .sort((a, b) => a.sequence - b.sequence)
          .map((flight) => ({
            sequence: flight.sequence,
            measurements: Object.entries(flight.measurements).map(([metric, value]) => ({
              metric,
              value,
              original: flight.originals?.[metric] ?? value,
              instrument: flight.instruments?.[metric] ?? null,
              capturedAt: flight.capturedAts?.[metric] ?? '2026-10-03T01:00:00Z',
              amendments: flight.measurementAmendments?.[metric] ?? [],
            })),
          })),
      })
    }
    return refuse('entry.notFound', 404)
  }

  private recording(c: FakeCompetition, round: number, taskRoundOrdinal = 1): Response {
    const stored = c.phase?.rounds[round - 1]
    const drawn = stored && taskRoundsOf(stored)[taskRoundOrdinal - 1]
    if (!drawn) return refuse('taskRoundRecording.taskRoundNotFound', 404)
    const metrics = this.task(c, round, taskRoundOrdinal).metrics ?? []
    const live = c.entries!.filter((e) => e.round === round && (e.taskRound ?? 1) === taskRoundOrdinal && !e.annulled)
    return json({
      competitionRef: { value: c.id },
      phaseOrdinal: 0,
      roundOrdinal: round,
      taskRoundOrdinal,
      taskRef: drawn.taskRef,
      metrics: metrics.map((m) => ({ name: m.name, whenNotRecorded: m.whenNotRecorded ?? null })),
      groups: drawn.groups.map((members, g) => {
        const id = drawnGroupId(stored, round, taskRoundOrdinal, g + 1)
        const expected = members.filter((id) => !c.competitors!.find((k) => k.id === id)?.withdrawnAt)
        const entries = live.filter((e) => e.groupId === id)
        const ids = (list: string[]) => list.map((value) => ({ value }))
        return {
          groupRef: { value: id },
          ordinal: g + 1,
          expectedCompetitorRefs: ids(expected),
          notRecordedCompetitorRefs: ids(expected.filter((id) => !entries.some((e) => e.competitorId === id))),
          recordedWithoutFlightCompetitorRefs: ids(
            expected.filter((id) => entries.some((e) => e.competitorId === id && e.flights.length === 0)),
          ),
          metricGaps: entries
            .map((e) => ({
              entryRef: { value: e.id },
              competitorRef: { value: e.competitorId },
              role: e.role,
              flights: e.flights
                .map((f) => {
                  const missing = metrics.filter((m) => !f.measurements[m.name])
                  return {
                    sequence: f.sequence,
                    missingMetrics: missing.map((m) => m.name),
                    awaitingCapture: missing.filter((m) => !m.whenNotRecorded).map((m) => m.name),
                  }
                })
                .filter((f) => f.missingMetrics.length > 0),
            }))
            .filter((e) => e.flights.length > 0),
          spots: [],
        }
      }),
    })
  }

  // Not the engine's scoring: a stand-in a test can predict. A flight scores
  // its number metrics' sum; the entry scores its last flight, and every valid
  // entry normalises to 1000. The group's winner is its first valid entry.
  // Lookup-scored metrics come back without a ref, as the engine sends them:
  // the term's place in the task's score names what it reads.
  private result(c: FakeCompetition, round: number, groupId: string | undefined, taskRoundOrdinal = 1): Response {
    const stored = c.phase?.rounds[round - 1]
    const drawn = stored && taskRoundsOf(stored)[taskRoundOrdinal - 1]
    if (!drawn) return refuse('scoreTaskRound.taskRoundNotFound', 404)
    if (c.scoreRefusal) return refuse(c.scoreRefusal, 400, c.scoreRefusalDetail)
    const metrics = this.task(c, round, taskRoundOrdinal).metrics ?? []
    const groups = drawn.groups
      .map((_, g) => drawnGroupId(stored!, round, taskRoundOrdinal, g + 1))
      .filter((id) => !groupId || id === groupId)
    return json(groups.map((id) => this.groupResult(c, round, taskRoundOrdinal, id, metrics)))
  }

  private groupResult(c: FakeCompetition, round: number, taskRoundOrdinal: number, id: string, metrics: FakeMetric[]) {
    const task = this.task(c, round, taskRoundOrdinal)
    const specs = this.scoreSpecs(task)
    const results = c.entries!
      .filter((e) => e.round === round && (e.taskRound ?? 1) === taskRoundOrdinal && e.groupId === id && !e.annulled)
      .map((e) => {
        const last = e.flights.at(-1)
        const awaiting = last
          ? metrics
              .filter((m) => !m.whenNotRecorded && !last.measurements[m.name])
              .map((m) => ({ flightSequence: last.sequence, awaitedMetric: m.name }))
          : []
        const terms = last
          ? specs.flatMap((spec, termIndex) => {
              const measured = last.measurements[spec.metricRef]
              if (!measured || measured.kind !== 'Number') return []
              const lookup = (task.lookups ?? []).includes(spec.metricRef)
              return [
                {
                  termIndex,
                  metricRef: lookup ? null : spec.metricRef,
                  metricConsumed: measured.number,
                  points: measured.number,
                },
              ]
            })
          : []
        const raw = terms.reduce((sum, term) => sum + (term.points ?? 0), 0)
        return {
          competitorRef: { value: e.competitorId },
          role: e.role,
          state: last && awaiting.length === 0 ? 'Valid' : 'NoResult',
          rawScore: awaiting.length === 0 ? 1000 : 0,
          preNormalisationScore: awaiting.length === 0 ? raw : 0,
          awaitingCapture: awaiting,
          flights: last && awaiting.length === 0 ? [{ sequence: last.sequence, terms }] : [],
          warnings: [],
        }
      })
    const winner = results.find((r) => r.state === 'Valid')
    return {
      groupRef: { value: id },
      winnerRef: winner ? winner.competitorRef : null,
      validCount: results.filter((r) => r.state === 'Valid').length,
      isAnnulled: false,
      results,
    }
  }

  private id(prefix: string): string {
    return `${prefix}-${this.nextId++}`
  }

  // The competition's event log: the competition stream's aggregate
  // penalties, then each penalised entry's stream with its opening (who,
  // which task-round) and its penalties. Mirrors the engine's opt-in payloads
  // and append-time actors.
  private eventLog(c: FakeCompetition, includePayload: boolean) {
    const streams: unknown[] = []
    const payload = (value: unknown) => (includePayload ? value : null)
    // Append time: one minute per version from a fixed start, so tests can name it.
    const recordedAt = (version: number) => new Date(Date.UTC(2026, 9, 3, 1, version)).toISOString()
    const actor = (personId: string) => ({
      kind: 'Person',
      personId: { value: personId },
      provider: null,
      subject: null,
    })
    const aggregate = (c.penalties ?? []) as {
      infractionType: string
      scope: string
      competitorRef: { value: string } | null
      taskRound: { phaseOrdinal: number; roundOrdinal: number; taskRoundOrdinal: number } | null
      by?: string
    }[]
    if (aggregate.length > 0) {
      streams.push({
        streamId: c.id,
        kind: 'competition',
        label: null,
        events: aggregate.map((penalty, index) => ({
          version: index + 1,
          name: 'penaltyRecorded',
          summary: `Penalty recorded (${penalty.scope}): ${penalty.infractionType}`,
          payload: payload({ $kind: 'penaltyRecorded', penalty }),
          actor: actor('p-pete'),
          recordedAt: recordedAt(index + 1),
        })),
      })
    }
    for (const entry of c.entries!) {
      if (!entry.penalties?.length) continue
      const competitor = c.competitors!.find((k) => k.id === entry.competitorId)
      const rosterEntry = this.roster(c).entries.find(
        (e) => e.competitorRef.value === entry.competitorId,
      )
      const label = rosterEntry
        ? `${rosterEntry.name} (#${rosterEntry.competitorNumber}) — task-round 0.${entry.round}.${entry.taskRound ?? 1}`
        : null
      const events: unknown[] = [
        {
          version: 1,
          name: 'entryOpened',
          summary: `${entry.competitorId} entered task-round 0.${entry.round}.${entry.taskRound ?? 1}`,
          payload: payload({
            $kind: 'entryOpened',
            id: { value: entry.id },
            competitionRef: { value: c.id },
            phaseOrdinal: 0,
            roundOrdinal: entry.round,
            taskRoundOrdinal: entry.taskRound ?? 1,
            groupRef: { value: entry.groupId },
            competitorRef: { value: entry.competitorId },
            role: entry.role,
          }),
          actor: competitor ? actor(competitor.personId) : null,
          recordedAt: recordedAt(1),
        },
      ]
      entry.penalties.forEach((penalty, index) => {
        events.push({
          version: index + 2,
          name: 'penaltyRecorded',
          summary: `Penalty recorded (${penalty.scope}): ${penalty.infractionType}`,
          payload: payload({
            $kind: 'penaltyRecorded',
            penalty: { infractionType: penalty.infractionType, scope: penalty.scope, by: penalty.by ?? null },
          }),
          actor: penalty.actorId === null ? null : actor(penalty.actorId ?? 'p-pete'),
          recordedAt: recordedAt(index + 2),
        })
      })
      streams.push({ streamId: entry.id, kind: 'entry', label, events })
    }
    return { id: { value: c.id }, name: c.name, streams }
  }

  private withCompetition(id: string, then: (c: FakeCompetition) => Response): Response {
    const competition = this.competitions.find((c) => c.id === id)
    return competition
      ? then(competition)
      : json({ title: 'competition.notFound', status: 404, detail: 'No such competition.' }, 404)
  }

  private summary(c: FakeCompetition) {
    return {
      id: { value: c.id },
      name: c.name,
      location: c.location ?? 'Taupō',
      startDate: c.startDate ?? '2026-10-03',
      endDate: c.endDate ?? '2026-10-03',
      className: c.className ?? CLASSES[0].name,
      classContentHash: CLASSES[0].contentHash,
      state: c.phase?.status === 'accepted' ? 'accepted' : 'created',
      capturePolicy: c.capturePolicy ?? null,
    }
  }

  private record(c: FakeCompetition) {
    return {
      id: { value: c.id },
      name: c.name,
      competitors: c.competitors!.map((k) => ({
        id: { value: k.id },
        personRef: { value: k.personId },
        competitorNumber: k.number,
        registeredAt: '2026-10-01T00:00:00Z',
        withdrawnAt: k.withdrawnAt,
      })),
      phases: c.phase ? [this.phaseRecord(c.phase)] : [],
      adoptedRules: {
        definition: {
          phases: [this.classPhaseRecord(c.classPhase ?? FIXED_TASK)],
          parameters: c.parameters ?? [],
          penalties: c.classPhase?.penalties ?? [],
        },
      },
      parameterBindings: (c.parameterBindings ?? []).map((b) => ({
        parameterName: b.parameterName,
        boundValue: b.boundValue,
        by: b.by,
        at: '2026-10-05T00:00:00Z',
      })),
      declaredInstruments:
        c.declaredInstruments === undefined
          ? null
          : { instruments: c.declaredInstruments, by: 'Pete', at: '2026-10-05T00:00:00Z' },
      protectionGroups: c.protectionGroups ?? [],
      scoringTeams: c.scoringTeams ?? [],
      scoringTeamMemberships: c.scoringTeamMemberships ?? [],
      teamClassification: c.teamClassification ?? null,
      protectionGroupMemberships: c.protectionGroupMemberships ?? [],
      capturePolicy: c.capturePolicy ?? null,
      allowBackToBacks: c.allowBackToBacks ?? false,
      finalisations: c.finalisations ?? [],
      penalties: c.penalties ?? [],
    }
  }

  /** The task's score as /competition publishes it: each number metric read in turn, lookups last. */
  private scoreSpecs(task: FakeTask) {
    const lookups = new Set(task.lookups ?? [])
    return [
      ...(task.metrics ?? [])
        .filter((m) => m.kind === 'Number' && !lookups.has(m.name))
        .map((m) => ({ $kind: 'rate', metricRef: m.name, rate: 1 })),
      ...(task.lookups ?? []).map((metricRef) => ({ $kind: 'lookup', metricRef, rows: [] })),
    ]
  }

  private classPhaseRecord(phase: FakeClassPhase) {
    return {
      ...phase,
      tasks: phase.tasks.map((task) => ({
        code: task.code,
        name: task.name,
        metrics: (task.metrics ?? []).map((m) => ({ unit: null, whenNotRecorded: null, declaredBeforeLaunch: false, ...m })),
        flights: task.flights ?? { $kind: 'last' },
        timing: { kind: 'Fixed', workingTime: 600, maxLaunches: task.maxLaunches ?? null },
        group: task.group ?? null,
        score: this.scoreSpecs(task),
      })),
    }
  }

  private phaseRecord(phase: FakePhase) {
    return {
      type: 'Preliminary',
      ordinal: 0,
      draw: { createdAt: '2026-10-03T01:00:00Z', status: phase.status },
      warnings: phase.warnings ?? [],
      rounds: phase.rounds.map((round, r) => ({
        ordinal: r + 1,
        taskRounds: taskRoundsOf(round).map((taskRound, t) => ({
          ordinal: t + 1,
          state: round.state ?? 'Drawn',
          taskRef: taskRound.taskRef,
          groups: taskRound.groups.map((members, g) => ({
            id: { value: drawnGroupId(round, r + 1, t + 1, g + 1) },
            ordinal: g + 1,
            competitorRefs: members.map((value) => ({ value })),
          })),
        })),
      })),
    }
  }

  // Groups of two, the field rotated one place each round — and, where a round
  // flies several tasks, one further place per task-round, so each task-round
  // has its own grouping. Not the engine's generator: just a draw a test can
  // predict. A requested targetGroupSize shapes the groups instead
  // (groupCount = max(1, floor(N / Y)), remainder across the first groups),
  // refused or warned exactly as the engine does — per task-round on
  // multi-task phases.
  private drawPhase(
    c: FakeCompetition,
    body: { rounds: number; taskRefs?: string[]; targetGroupSize?: number | null; targetGroupSizes?: (number | null)[] | null },
  ): Response {
    if (c.phase) return refuse('drawPhase.alreadyDrawn')
    if (c.parameterUnbound) {
      return refuse('drawPhase.parameterUnbound', 400, "Round 1 ('F5J'): parameter 'groupSize' has no value.")
    }
    const phase = c.classPhase ?? FIXED_TASK
    const tasksPerRound = phase.rounds?.tasksPerRound ?? 1
    const chooses = phase.rounds?.kind === 'ChooseFromCatalogue'
    const scalar = body.targetGroupSize ?? null
    const array = body.targetGroupSizes ?? null
    if (scalar !== null && array !== null) {
      return refuse(
        'drawPhase.targetGroupSizesAndSizeBothSupplied',
        400,
        'Supply either TargetGroupSize or TargetGroupSizes, not both.',
      )
    }
    if (chooses && tasksPerRound !== 1) {
      return refuse(
        'drawPhase.unsupportedRoundComposition',
        400,
        'This phase chooses tasks from a catalogue with more than one task per round, which is not yet supported by the draw.',
      )
    }
    if (!chooses && phase.tasks.length !== tasksPerRound) {
      return refuse(
        'drawPhase.unsupportedRoundComposition',
        400,
        'This phase declares more than one task for a fixed sequence; the draw has no rule for choosing within it.',
      )
    }
    if (!chooses && body.taskRefs?.length) {
      return refuse(
        'drawPhase.taskSelectionNotPermitted',
        400,
        "This phase's rounds follow a fixed sequence; the class leaves no task choice to make.",
      )
    }
    if (chooses && body.taskRefs?.length !== body.rounds) return refuse('drawPhase.taskSelectionCountMismatch')
    const field = c.competitors!.filter((k) => !k.withdrawnAt).map((k) => k.id)
    if (field.length === 0) return refuse('drawPhase.fieldEmpty')

    // A fixed-sequence phase flying several tasks per round (F3B) draws every
    // round with one task-round per definition task, in definition order.
    const multi = !chooses && tasksPerRound > 1
    const where = (index: number, round: number) =>
      multi ? `Round ${round}, task-round ${index + 1} ('${phase.tasks[index].code}')` : `Round ${round}`

    const sizings = multi ? phase.tasks.map((task) => this.groupSizingFor(c, [task])) : [this.groupSizing(c)]
    // Round-major, one entry per task-round (rounds × tasksPerRound).
    const taskRoundCount = multi ? body.rounds * tasksPerRound : body.rounds
    if (array !== null && array.length !== taskRoundCount) {
      return refuse(
        'drawPhase.targetGroupSizesCountMismatch',
        400,
        `This draw has ${taskRoundCount} task-round(s); ${array.length} group size(s) were supplied.`,
      )
    }
    for (const [index, sizing] of sizings.entries()) {
      if (sizing.unboundParam) {
        const tasks = multi ? [phase.tasks[index]] : (c.classPhase ?? FIXED_TASK).tasks
        const task = tasks.find(
          (t) => typeof t.group?.minPerGroup === 'object' && t.group.minPerGroup.param === sizing.unboundParam,
        )
        const code = task?.code ?? tasks[0].code
        return refuse('drawPhase.parameterUnbound', 400, `${where(index, 1)} ('${code}'): parameter '${sizing.unboundParam}' has no value.`)
      }
    }

    // One warning entry per round — per task-round where the round flies
    // several — as the engine records them.
    const warnings = [...(c.drawWarnings ?? [])]
    const warn = (
      code: string,
      message: (round: number, taskRound?: { ordinal: number; taskRef: string }) => string,
      only?: { ordinal: number; taskRef: string },
      onlyRound?: number,
    ) => {
      const taskRounds = multi
        ? (only ? [only] : phase.tasks.map((t, i) => ({ ordinal: i + 1, taskRef: t.code })))
        : [undefined]
      const rounds = onlyRound !== undefined ? [onlyRound] : Array.from({ length: body.rounds }, (_, r) => r + 1)
      for (const round of rounds) {
        for (const taskRound of taskRounds) warnings.push({ code, message: message(round, taskRound) })
      }
    }
    // Effective size per task-round index k (round-major): the array entry,
    // else the scalar shorthand, else the class minimum (null plan).
    const plansByK: (number[] | null)[] = Array(taskRoundCount).fill(null)
    if (scalar !== null && scalar < 2) {
      return refuse('drawPhase.targetGroupSizeInvalid', 400, 'Target group size must be at least 2.')
    }
    for (let k = 0; k < taskRoundCount; k++) {
      const wanted = array !== null ? (array[k] ?? null) : scalar
      if (wanted === null) continue
      const round = multi ? Math.floor(k / tasksPerRound) + 1 : k + 1
      const t = multi ? k % tasksPerRound : 0
      const sizing = sizings[multi ? t : 0]
      const only = multi ? { ordinal: t + 1, taskRef: phase.tasks[t].code } : undefined
      if (array !== null && wanted < 2) {
        return refuse(
          'drawPhase.targetGroupSizesEntryInvalid',
          400,
          `${where(t, round)}: target group size must be at least 2.`,
        )
      }
      {
        if (!sizing.hasGroup) {
          if (wanted > field.length) {
            warn(
              'drawPhase.targetGroupSizeTooLarge',
              (r) =>
                `${where(t, r)}: the requested group size (${wanted}) exceeds the eligible field (${field.length}); drawn as a single group.`,
              only,
              round,
            )
            plansByK[k] = [field.length]
          } else {
            warn(
              'drawPhase.operationalGroups',
              (r) =>
                `${where(t, r)}: drawn in groups of ${wanted} at the organiser's request; this class scores individually, so the groups manage flying order only.`,
              only,
              round,
            )
            plansByK[k] = shapedSizes(field.length, wanted)
          }
        } else if (sizing.minimum !== null) {
          if (wanted < sizing.minimum) {
            if (sizing.enforcement === 'Should') {
              const minimum = sizing.minimum
              warn(
                'drawPhase.groupBelowClassMinimum',
                (r) =>
                  `${where(t, r)}: the requested group size (${wanted}) is smaller than the class's SHOULD-level minimum group size (${minimum}); drawn with a recorded warning.`,
                only,
                round,
              )
              plansByK[k] = shapedSizes(field.length, wanted)
            } else {
              return refuse(
                'drawPhase.groupBelowClassMinimum',
                400,
                `${where(t, round)}: the requested group size (${wanted}) is smaller than the class's minimum group size (${sizing.minimum}).`,
              )
            }
          } else if (wanted > field.length) {
            if (sizing.enforcement === 'Should') {
              warn(
                'drawPhase.fieldTooSmall',
                (r) =>
                  `${where(t, r)}: the eligible field (${field.length}) is smaller than the requested group size (${wanted}); scheduled with a recorded warning.`,
                only,
                round,
              )
              // The engine keeps the class minimum as the shaping size here
              // (SoarScore2 Competition.ResolveSchedule), not the whole field.
              plansByK[k] = shapedSizes(field.length, sizing.minimum)
            } else {
              return refuse(
                'drawPhase.fieldTooSmall',
                400,
                `${where(t, round)}: the eligible field (${field.length}) is smaller than the requested group size (${wanted}).`,
              )
            }
          } else {
            plansByK[k] = shapedSizes(field.length, wanted)
          }
        }
      }
    }

    c.phase = {
      status: 'drawn',
      warnings: warnings.length > 0 ? warnings : undefined,
      rounds: Array.from({ length: body.rounds }, (_, r) => {
        if (!multi) {
          const order = [...field.slice(r % field.length), ...field.slice(0, r % field.length)]
          const plan = plansByK[r] ?? pairPlan(order.length)
          const groups: string[][] = []
          for (let i = 0, g = 0; i < order.length && g < plan.length; g++) {
            groups.push(order.slice(i, (i += plan[g])))
          }
          return { taskRef: chooses ? body.taskRefs![r] : (c.classPhase ?? FIXED_TASK).tasks[0].code, groups }
        }
        const taskRounds = phase.tasks.map((task, t) => {
          const offset = (r + t) % field.length
          const order = [...field.slice(offset), ...field.slice(0, offset)]
          const minimum = sizings[t].minimum
          const plan =
            plansByK[r * tasksPerRound + t] ??
            (minimum === null
              ? pairPlan(order.length)
              : evenSizes(order.length, Math.max(1, Math.floor(order.length / minimum))))
          const groups: string[][] = []
          for (let i = 0, g = 0; i < order.length && g < plan.length; g++) {
            groups.push(order.slice(i, (i += plan[g])))
          }
          return { taskRef: task.code, groups }
        })
        return { taskRef: taskRounds[0].taskRef, groups: taskRounds[0].groups, taskRounds }
      }),
    }
    return warnings.length ? json({ value: { value: c.id }, warnings }) : json({ value: c.id })
  }

  /** The class minimum behind the phase to draw, from the tasks' constraints. */
  private groupSizing(c: FakeCompetition): {
    hasGroup: boolean
    minimum: number | null
    enforcement: 'Shall' | 'Should'
    unboundParam: string | null
  } {
    return this.groupSizingFor(c, (c.classPhase ?? FIXED_TASK).tasks)
  }

  /** The minimum behind the task-rounds to draw, from the given tasks' constraints. */
  private groupSizingFor(c: FakeCompetition, tasks: FakeTask[]): {
    hasGroup: boolean
    minimum: number | null
    enforcement: 'Shall' | 'Should'
    unboundParam: string | null
  } {
    const grouped = tasks.filter((t) => t.group != null)
    if (grouped.length === 0) return { hasGroup: false, minimum: null, enforcement: 'Shall', unboundParam: null }
    let minimum: number | null = null
    let allShould = true
    for (const task of grouped) {
      if (task.group!.minEnforcement !== 'Should') allShould = false
      const slot = task.group!.minPerGroup
      if (typeof slot === 'number') {
        minimum = minimum === null ? slot : Math.max(minimum, slot)
        continue
      }
      const name = slot.param
      const bound = [...(c.parameterBindings ?? [])]
        .reverse()
        .find((b) => b.parameterName === name)?.boundValue
      if (bound?.kind !== 'Number' || bound.number == null) {
        const fallback = (c.parameters ?? []).find((p) => p.name === name)?.defaultValue
        if (fallback?.kind !== 'Number' || fallback.number == null) {
          return { hasGroup: true, minimum: null, enforcement: 'Shall', unboundParam: name }
        }
        const value = fallback.number
        minimum = minimum === null ? value : Math.max(minimum, value)
        continue
      }
      minimum = minimum === null ? bound.number : Math.max(minimum, bound.number)
    }
    return { hasGroup: true, minimum, enforcement: allShould ? 'Should' : 'Shall', unboundParam: null }
  }

  private roster(c: FakeCompetition) {
    return {
      competitionRef: { value: c.id },
      entries: [...c.competitors!]
        .sort((a, b) => a.number - b.number)
        .map((k) => ({
          competitorRef: { value: k.id },
          competitorNumber: k.number,
          name: this.people.find((p) => p.id === k.personId)?.name ?? `competitor #${k.number}`,
          withdrawn: k.withdrawnAt !== null,
        })),
    }
  }

  private personSummary(p: FakePerson) {
    return {
      id: { value: p.id },
      name: p.name,
      email: p.email,
      phone: null,
      homeCity: null,
      clubName: p.clubName ?? null,
      roles: p.roles,
    }
  }

  private findPeople(query: Record<string, string>): Response {
    if (query.Email) {
      return json(this.people.filter((p) => p.email === query.Email).map((p) => this.personSummary(p)))
    }
    if (query.Name) {
      const name = query.Name.toLowerCase()
      return json(
        this.people.filter((p) => p.name.toLowerCase().includes(name)).map((p) => this.personSummary(p)),
      )
    }
    return json({ title: 'findPeople.noCriteria', status: 400, detail: 'Provide an email or a name.' }, 400)
  }

  private getPerson(id: string): Response {
    const person = this.people.find((p) => p.id === id)
    return person
      ? json({ id: { value: person.id }, name: person.name, contact: { email: person.email }, roles: person.roles })
      : json({ title: 'person.notFound', status: 404 }, 404)
  }

  // The pairwise meeting counts for the drawn phase, as /draw-matrix gives
  // them: one entry per unordered pair that shares a group, with the summary
  // figures derived from the same counts, plus the per-task-round groups the
  // counts come from (a task-round dimension the review partitions by task).
  private drawMatrix(c: FakeCompetition) {
    const field = [...(c.competitors ?? [])].sort((a, b) => a.number - b.number)
    const counts = new Map<string, number>()
    const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
    const groups: {
      phaseOrdinal: number
      roundOrdinal: number
      taskRoundOrdinal: number
      groupOrdinal: number
      groupRef: { value: string }
      competitorRefs: { value: string }[]
    }[] = []
    c.phase!.rounds.forEach((round, r) => {
      // Each task-round is a separate co-location: a pair meeting in every
      // task-round of one round counts once per task-round.
      taskRoundsOf(round).forEach((taskRound, t) => {
        taskRound.groups.forEach((group, g) => {
          groups.push({
            phaseOrdinal: 0,
            roundOrdinal: r + 1,
            taskRoundOrdinal: t + 1,
            groupOrdinal: g + 1,
            groupRef: { value: drawnGroupId(round, r + 1, t + 1, g + 1) },
            competitorRefs: group.map((value) => ({ value })),
          })
          for (let i = 0; i < group.length; i++) {
            for (let j = i + 1; j < group.length; j++) {
              const k = key(group[i], group[j])
              counts.set(k, (counts.get(k) ?? 0) + 1)
            }
          }
        })
      })
    })
    const ids = field.map((k) => k.id)
    const pairCounts: number[] = []
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        pairCounts.push(counts.get(key(ids[i], ids[j])) ?? 0)
      }
    }
    const minMeetings = pairCounts.length > 0 ? Math.min(...pairCounts) : 0
    const maxMeetings = pairCounts.length > 0 ? Math.max(...pairCounts) : 0
    const meanMeetings = pairCounts.length > 0 ? pairCounts.reduce((a, b) => a + b, 0) / pairCounts.length : 0
    const meanAbsoluteDeviation =
      pairCounts.length > 0
        ? pairCounts.reduce((sum, n) => sum + Math.abs(n - meanMeetings), 0) / pairCounts.length
        : 0
    const distribution = Array.from({ length: maxMeetings + 1 }, (_, meetings) => ({
      meetings,
      count: pairCounts.filter((n) => n === meetings).length,
    }))
    return {
      competitionRef: { value: c.id },
      pilots: field.map((k) => ({
        competitorRef: { value: k.id },
        competitorNumber: k.number,
        withdrawn: k.withdrawnAt !== null,
      })),
      groups,
      entries: [...counts.entries()].map(([pair, count]) => {
        const [a, b] = pair.split('|')
        return { competitorA: { value: a }, competitorB: { value: b }, count }
      }),
      distribution,
      minMeetings,
      maxMeetings,
      meanMeetings,
      meanAbsoluteDeviation,
    }
  }

  private createCompetition(body: Record<string, string>): Response {
    if (!body.name?.trim()) {
      return json({ title: 'competition.name.blank', status: 400, detail: 'Name must not be blank.' }, 400)
    }
    const id = this.id('c')
    this.competitions.push({
      id,
      name: body.name,
      location: body.location,
      startDate: body.startDate,
      endDate: body.endDate,
      competitors: [],
      capturePolicy: null,
    })
    return json({ value: id })
  }

  private registerPerson(body: { name: string; contact: { email: string } }): Response {
    if (this.people.some((p) => p.email === body.contact.email)) {
      return json(
        { title: 'eventStore.uniqueConstraintViolation', status: 409, detail: 'SQLite Error 19: UNIQUE…' },
        409,
      )
    }
    const id = this.id('p')
    this.people.push({ id, name: body.name, email: body.contact.email, roles: [] })
    return json({ value: id })
  }

  private registerCompetitor(c: FakeCompetition, body: { personId: { value: string } }): Response {
    if (c.phase?.status === 'accepted') {
      return json({ title: 'competition.field.frozen', status: 400, detail: 'The field is frozen.' }, 400)
    }
    if (c.competitors!.some((k) => k.personId === body.personId.value)) {
      return json({ title: 'competition.competitor.alreadyRegistered', status: 400 }, 400)
    }
    const competitor = {
      id: this.id('k'),
      personId: body.personId.value,
      number: c.competitors!.length + 1,
      withdrawnAt: null,
    }
    c.competitors!.push(competitor)
    return json({ value: competitor.id })
  }

  // Protection groups (kanban/completed/protection-groups.md WI-5): the
  // engine's exact request shapes and refusal codes, in the engine's gate
  // order. Defining has no phase gate; membership edits freeze while any
  // live phase exists (drawn or accepted) and reopen when a rejection
  // removes the phase.

  /** Organiser-only commands, as the engine's OrganiserPolicy requires (CommandPolicyTable.cs). */
  private organiserOnly(): Response | null {
    return this.me.roles.includes('Organiser') ? null : refuse('auth.forbidden', 403)
  }

  private defineProtectionGroup(c: FakeCompetition, body: { name: string }): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (!body.name?.trim()) return refuse('defineProtectionGroup.nameBlank')
    if ((c.protectionGroups ?? []).some((g) => g.name.toLowerCase() === body.name.toLowerCase())) {
      return refuse('defineProtectionGroup.nameTaken')
    }
    const group = { id: { value: this.id('pg') }, name: body.name }
    c.protectionGroups = [...(c.protectionGroups ?? []), group]
    return json({ value: group.id.value })
  }

  private addProtectionGroupMember(
    c: FakeCompetition,
    body: { competitorRef: { value: string }; groupRef: { value: string } },
  ): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (c.phase) return refuse('addProtectionMember.drawExists')
    if (!(c.protectionGroups ?? []).some((g) => g.id.value === body.groupRef.value)) {
      return refuse('addProtectionMember.groupNotFound')
    }
    const competitor = c.competitors!.find((k) => k.id === body.competitorRef.value)
    if (!competitor) return refuse('addProtectionMember.competitorNotFound')
    if (competitor.withdrawnAt) return refuse('addProtectionMember.competitorWithdrawn')
    if (
      (c.protectionGroupMemberships ?? []).some(
        (m) => m.competitorRef.value === body.competitorRef.value && m.groupRef.value === body.groupRef.value,
      )
    ) {
      return refuse('addProtectionMember.duplicateMembership')
    }
    c.protectionGroupMemberships = [
      ...(c.protectionGroupMemberships ?? []),
      { competitorRef: { value: body.competitorRef.value }, groupRef: { value: body.groupRef.value } },
    ]
    return json({ value: c.id })
  }

  private removeProtectionGroupMember(
    c: FakeCompetition,
    body: { competitorRef: { value: string }; groupRef: { value: string } },
  ): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (c.phase) return refuse('removeProtectionMember.drawExists')
    if (
      !(c.protectionGroupMemberships ?? []).some(
        (m) => m.competitorRef.value === body.competitorRef.value && m.groupRef.value === body.groupRef.value,
      )
    ) {
      return refuse('removeProtectionMember.membershipNotFound')
    }
    c.protectionGroupMemberships = (c.protectionGroupMemberships ?? []).filter(
      (m) => !(m.competitorRef.value === body.competitorRef.value && m.groupRef.value === body.groupRef.value),
    )
    return json({ value: c.id })
  }

  // Scoring teams (kanban/completed/scoring-teams.md WI-5): the engine's
  // exact request shapes and refusal codes, in the engine's decide order —
  // withdrawn is checked before existing membership. Uniqueness is within
  // the team kind only, so a protection group may share a name. A same-team
  // assign re-assigns and flips `contributes`; only a different team is
  // `competitorAlreadyAssigned`.

  private defineScoringTeam(c: FakeCompetition, body: { name: string }): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (!body.name?.trim()) return refuse('defineScoringTeam.nameBlank')
    if ((c.scoringTeams ?? []).some((t) => t.name.toLowerCase() === body.name.toLowerCase())) {
      return refuse('defineScoringTeam.nameTaken')
    }
    const team = { id: { value: this.id('st') }, name: body.name }
    c.scoringTeams = [...(c.scoringTeams ?? []), team]
    return json({ value: team.id.value })
  }

  private assignScoringTeamMembership(
    c: FakeCompetition,
    body: { competitorRef: { value: string }; teamRef: { value: string }; contributes: boolean },
  ): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (!(c.scoringTeams ?? []).some((t) => t.id.value === body.teamRef.value)) {
      return refuse('assignTeamMembership.teamNotFound')
    }
    const competitor = c.competitors!.find((k) => k.id === body.competitorRef.value)
    if (!competitor) return refuse('assignTeamMembership.competitorNotFound')
    if (competitor.withdrawnAt) return refuse('assignTeamMembership.competitorWithdrawn')
    const existing = (c.scoringTeamMemberships ?? []).find((m) => m.competitorRef.value === body.competitorRef.value)
    if (existing && existing.teamRef.value !== body.teamRef.value) {
      return refuse('assignTeamMembership.competitorAlreadyAssigned')
    }
    c.scoringTeamMemberships = [
      ...(c.scoringTeamMemberships ?? []).filter((m) => m.competitorRef.value !== body.competitorRef.value),
      {
        competitorRef: { value: body.competitorRef.value },
        teamRef: { value: body.teamRef.value },
        contributes: body.contributes,
      },
    ]
    return json({ value: c.id })
  }

  private clearScoringTeamMembership(c: FakeCompetition, body: { competitorRef: { value: string } }): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (
      !(c.scoringTeamMemberships ?? []).some((m) => m.competitorRef.value === body.competitorRef.value)
    ) {
      return refuse('clearTeamMembership.membershipNotFound')
    }
    c.scoringTeamMemberships = (c.scoringTeamMemberships ?? []).filter(
      (m) => m.competitorRef.value !== body.competitorRef.value,
    )
    return json({ value: c.id })
  }

  // The team protection link (kanban/completed/team-protection-link.md
  // WI-5): the engine's decide order — freeze first (even for an unknown
  // team id), then the team, then its live members. The group is found by the
  // stored link only; the derived name is cosmetic and never adopted. Live
  // members are appended one by one in competitor-number order, and nobody is
  // ever removed. A no-op still reports the same advisories, because they
  // describe the team's state, not the press's delta.
  private protectScoringTeam(c: FakeCompetition, body: { teamRef: { value: string } }): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (c.phase) return refuse('protectScoringTeam.drawExists')
    const team = (c.scoringTeams ?? []).find((t) => t.id.value === body.teamRef.value)
    if (!team) return refuse('protectScoringTeam.teamNotFound')
    const memberships = (c.scoringTeamMemberships ?? []).filter((m) => m.teamRef.value === team.id.value)
    const competitorOf = (id: string) => c.competitors!.find((k) => k.id === id)
    const live = memberships
      .map((m) => competitorOf(m.competitorRef.value))
      .filter((k): k is FakeCompetitor => k !== undefined && !k.withdrawnAt)
      .sort((a, b) => a.number - b.number)
    if (live.length === 0) return refuse('protectScoringTeam.noLiveMembers')

    let group = (c.protectionGroups ?? []).find((g) => g.scoringTeamRef?.value === team.id.value)
    if (!group) {
      // The smallest free suffix from the base, compared case-insensitively
      // against protection groups only (a scoring team may share the name).
      const base = `${team.name} (team)`
      const taken = new Set((c.protectionGroups ?? []).map((g) => g.name.toLowerCase()))
      let name = base
      for (let suffix = 2; taken.has(name.toLowerCase()); suffix++) name = `${base} ${suffix}`
      group = { id: { value: this.id('pg') }, name, scoringTeamRef: { value: team.id.value } }
      c.protectionGroups = [...(c.protectionGroups ?? []), group]
    }
    const inGroup = new Set(
      (c.protectionGroupMemberships ?? [])
        .filter((m) => m.groupRef.value === group.id.value)
        .map((m) => m.competitorRef.value),
    )
    const missing = live.filter((k) => !inGroup.has(k.id))
    if (missing.length > 0) {
      c.protectionGroupMemberships = [
        ...(c.protectionGroupMemberships ?? []),
        ...missing.map((k) => ({ competitorRef: { value: k.id }, groupRef: { value: group.id.value } })),
      ]
    }

    const warnings =
      c.protectWarnings ??
      memberships
        .map((m) => competitorOf(m.competitorRef.value))
        .filter((k): k is FakeCompetitor => k !== undefined && k.withdrawnAt !== null)
        .filter((k) => !inGroup.has(k.id))
        .sort((a, b) => a.number - b.number)
        .map((k) => ({
          code: 'protectScoringTeam.memberSkippedWithdrawn',
          message: `Competitor #${k.number} has withdrawn, so was not kept apart.`,
          subjects: [{ kind: 'competitor', id: k.id }],
        }))
    // `value` is a ProtectionGroupId, so the envelope nests the id exactly as
    // the bare response does — `{ value: { value }, warnings }`.
    return warnings.length > 0
      ? json({ value: group.id, warnings })
      : json({ value: group.id.value })
  }

  private configureTeamClassification(c: FakeCompetition, body: { enabled: boolean; by: string }): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (!body.by?.trim()) return refuse('configureTeamClassification.byBlank')
    c.teamClassification = { enabled: body.enabled, method: 'bestThreeScoreSum' }
    return json({ value: c.id })
  }

  private bindParameter(c: FakeCompetition, body: { parameterName: string; value: { kind: string }; by: string }): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (!body.by?.trim()) return refuse('competition.parameter.byRequired')
    const param = (c.parameters ?? []).find((p) => p.name === body.parameterName)
    if (!param) return refuse('competition.parameter.notDeclared')
    if ((param.boundAt ?? 'CompetitionSetup') === 'CompetitionSetup' && c.phase?.status === 'accepted') {
      return refuse('competition.parameter.frozen')
    }
    c.parameterBindings = [...(c.parameterBindings ?? []), { parameterName: body.parameterName, boundValue: body.value as never, by: body.by }]
    return json({ value: c.id })
  }

  private declareInstruments(c: FakeCompetition, body: { instruments: never[]; by: string }): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (c.declareRefusal) return refuse(c.declareRefusal)
    if (!body.by?.trim()) return refuse('competition.instruments.byRequired')
    if (c.declaredInstruments !== undefined && c.declaredInstruments !== null) {
      return refuse('declareInstruments.alreadyDeclared')
    }
    c.declaredInstruments = body.instruments as never
    return json({ value: c.id })
  }

  private correctInstruments(c: FakeCompetition, body: { instruments: never[]; reason: string; by: string }): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (c.declareRefusal) return refuse(c.declareRefusal)
    if (c.declaredInstruments === undefined || c.declaredInstruments === null) {
      return refuse('correctInstrumentDeclaration.notDeclared')
    }
    if (!body.reason?.trim()) return refuse('correctInstrumentDeclaration.reasonRequired')
    if (!body.by?.trim()) return refuse('competition.instruments.byRequired')
    c.declaredInstruments = body.instruments as never
    return json({ value: c.id })
  }

  // The declaration freezes what the standings say now, as the engine's
  // FinaliseCompetitionHandler maps the scored result into DeclaredResults.
  private finalise(c: FakeCompetition, body: { by: string }): Response {
    if (c.finaliseRefusal) return refuse(c.finaliseRefusal)
    if (!body.by?.trim()) return refuse('finalise.byRequired')
    if ((c.finalisations ?? []).length > 0) return refuse('finalise.alreadyFinalised')
    if (c.finaliseRequiresComplete && (c.phase?.rounds ?? []).some((r) => r.state !== 'Complete')) {
      return refuse('finalise.notEnoughRounds', 400, 'Phase 0: 0 round(s) flown to a result, but the class requires 4.')
    }
    c.finalisations = [
      ...(c.finalisations ?? []),
      {
        scope: 'Competition',
        revision: 1,
        by: body.by,
        at: '2026-10-04T05:00:00Z',
        declaredResults: (c.standings ?? []).map((s) => ({
          competitorRef: { value: s.competitorId },
          aggregate: s.score,
          placing: s.placing ?? 0,
          promoted: false,
        })),
      },
    ]
    return json({ value: c.id })
  }

  private completeRound(
    c: FakeCompetition,
    body: { phaseOrdinal: number; roundOrdinal: number; taskRoundOrdinal: number },
  ): Response {
    const round = c.phase?.rounds[body.roundOrdinal - 1]
    if (!round) return refuse('completeTaskRound.taskRoundNotFound', 404)
    if (round.state === 'Complete') return refuse('completeTaskRound.alreadyComplete')
    if (round.state === 'Annulled') return refuse('completeTaskRound.annulled')
    round.state = 'Complete'
    return json({ value: c.id })
  }
}

function refuse(code: string, status = 400, detail?: string): Response {
  return json({ title: code, status, detail }, status)
}

/** Every task-round's draw: the stored list, or the single task-round a single-task fixture carries. */
function taskRoundsOf(round: FakeRound): FakeTaskRound[] {
  return round.taskRounds ?? [{ taskRef: round.taskRef, groups: round.groups }]
}

/**
 * A drawn group's id: `g-{round}-{group}` for single-task draws, with the
 * task-round named too (`g-{round}-{taskRound}-{group}`) where a round flies
 * several tasks.
 */
function drawnGroupId(round: FakeRound, roundOrdinal: number, taskRoundOrdinal: number, groupOrdinal: number): string {
  return taskRoundsOf(round).length > 1
    ? `g-${roundOrdinal}-${taskRoundOrdinal}-${groupOrdinal}`
    : `g-${roundOrdinal}-${groupOrdinal}`
}

/** Split a field into an exact group count, remainder one-per-group across the first groups. */
function evenSizes(fieldSize: number, groupCount: number): number[] {
  const base = Math.floor(fieldSize / groupCount)
  const remainder = fieldSize % groupCount
  return Array.from({ length: groupCount }, (_, i) => base + (i < remainder ? 1 : 0))
}

/** groupCount = max(1, floor(N / Y)), remainder one-per-group across the first groups. */
function shapedSizes(fieldSize: number, target: number): number[] {
  const groupCount = Math.max(1, Math.floor(fieldSize / target))
  const base = Math.floor(fieldSize / groupCount)
  const remainder = fieldSize % groupCount
  return Array.from({ length: groupCount }, (_, i) => base + (i < remainder ? 1 : 0))
}

/** The legacy pair chunking, as sizes: the last group keeps the odd one out. */
function pairPlan(fieldSize: number): number[] {
  const plan: number[] = []
  for (let i = 0; i < fieldSize; i += 2) plan.push(Math.min(2, fieldSize - i))
  return plan
}
