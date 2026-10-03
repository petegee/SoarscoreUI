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

/** A drawn phase: per round, its task and its groups of competitor ids. */
export interface FakePhase {
  status: 'drawn' | 'accepted'
  rounds: { taskRef: string; groups: string[][] }[]
  warnings?: { code: string; message: string }[]
}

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
  /** Warnings the next /draw-phase comes back with. */
  drawWarnings?: { code: string; message: string }[]
  /** Refuse /draw-phase as an unbound group-size parameter would. */
  parameterUnbound?: boolean
  /** Scores exist against the draw, so /reject-draw is refused. */
  entriesExist?: boolean
  protectionGroups?: { id: { value: string }; name: string }[]
  violations?: { roundOrdinal: number; groupOrdinal: number; competitorA: string; competitorB: string }[]
  capturePolicy?: { mode: string; capturers: { value: string }[] } | null
  competitors?: FakeCompetitor[]
}

export interface FakeClassPhase {
  tasks: { code: string; name: string }[]
  rounds?: { kind: 'FixedSequence' | 'ChooseFromCatalogue'; requireDistinctTaskPerRound?: boolean; maxRounds?: number }
}

export const FIXED_TASK: FakeClassPhase = {
  tasks: [{ code: 'F5J', name: 'Thermal duration' }],
  rounds: { kind: 'FixedSequence', maxRounds: 20 },
}

export const TASK_CATALOGUE: FakeClassPhase = {
  tasks: [
    { code: 'A', name: 'Last flight' },
    { code: 'B', name: 'Next to last flight' },
    { code: 'C', name: 'All up, last down' },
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
      case 'GET /draw-matrix':
        return this.withCompetition(query.CompetitionRef, (c) =>
          c.phase
            ? json({
                competitionRef: { value: c.id },
                pilots: [],
                groups: [],
                entries: [],
                distribution: [
                  { meetings: 0, count: 0 },
                  { meetings: 1, count: 4 },
                  { meetings: 2, count: 1 },
                ],
                minMeetings: 0,
                maxMeetings: 2,
                meanMeetings: 1,
                meanAbsoluteDeviation: 0.33,
              })
            : refuse('drawMatrix.phaseNotFound', 404),
        )
      case 'GET /draw-diagnostics':
        return this.withCompetition(query.CompetitionRef, (c) =>
          json({
            violations: (c.violations ?? []).map((v) => ({
              phaseOrdinal: 0,
              roundOrdinal: v.roundOrdinal,
              taskRoundOrdinal: 1,
              groupOrdinal: v.groupOrdinal,
              competitorA: { value: v.competitorA },
              competitorB: { value: v.competitorB },
            })),
          }),
        )
      default:
        return json({ title: 'test.unexpectedCall', status: 500 }, 500)
    }
  }

  private id(prefix: string): string {
    return `${prefix}-${this.nextId++}`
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
      adoptedRules: { definition: { phases: [c.classPhase ?? FIXED_TASK] } },
      protectionGroups: c.protectionGroups ?? [],
      capturePolicy: c.capturePolicy ?? null,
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
        taskRounds: [
          {
            ordinal: 1,
            state: 'Drawn',
            taskRef: round.taskRef,
            groups: round.groups.map((members, g) => ({
              id: { value: `g-${r + 1}-${g + 1}` },
              ordinal: g + 1,
              competitorRefs: members.map((value) => ({ value })),
            })),
          },
        ],
      })),
    }
  }

  // Groups of two, the field rotated one place each round. Not the engine's
  // generator: just a draw a test can predict.
  private drawPhase(c: FakeCompetition, body: { rounds: number; taskRefs?: string[] }): Response {
    if (c.phase) return refuse('drawPhase.alreadyDrawn')
    if (c.parameterUnbound) {
      return refuse('drawPhase.parameterUnbound', 400, "Round 1 ('F5J'): parameter 'groupSize' has no value.")
    }
    const chooses = (c.classPhase ?? FIXED_TASK).rounds?.kind === 'ChooseFromCatalogue'
    if (!chooses && body.taskRefs?.length) return refuse('drawPhase.taskSelectionNotPermitted')
    if (chooses && body.taskRefs?.length !== body.rounds) return refuse('drawPhase.taskSelectionCountMismatch')
    const field = c.competitors!.filter((k) => !k.withdrawnAt).map((k) => k.id)
    if (field.length === 0) return refuse('drawPhase.fieldEmpty')
    c.phase = {
      status: 'drawn',
      warnings: c.drawWarnings,
      rounds: Array.from({ length: body.rounds }, (_, r) => {
        const order = [...field.slice(r % field.length), ...field.slice(0, r % field.length)]
        const groups: string[][] = []
        for (let i = 0; i < order.length; i += 2) groups.push(order.slice(i, i + 2))
        return { taskRef: chooses ? body.taskRefs![r] : (c.classPhase ?? FIXED_TASK).tasks[0].code, groups }
      }),
    }
    return c.drawWarnings?.length ? json({ value: { value: c.id }, warnings: c.drawWarnings }) : json({ value: c.id })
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
}

function refuse(code: string, status = 400, detail?: string): Response {
  return json({ title: code, status, detail }, status)
}
