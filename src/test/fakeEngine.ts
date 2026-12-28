// A small in-memory stand-in for the parts of the engine the organise screens
// use. It records every call, and keeps just enough state for a flow to read
// back what it wrote. It is not the engine: it enforces only the refusals the
// UI must handle, using the engine's own codes.

import type {
  CommandBody,
  CommandPath,
  CommandResult,
  QueryParams,
  QueryPath,
  QueryResult,
  Schema,
  Warning,
} from '../api/client'
import { json, type Respond } from './app'
import { at } from './must'

// Every answer is checked against the engine's OpenAPI document
// (`src/api/schema.d.ts`), so an engine contract change breaks `tsc` here
// rather than leaving the fake answering in a shape the engine no longer has
// (engineering-rigour.md WI-6).

/** Every route the engine serves, as `METHOD /path`, to its 200 body. */
type Routes = { [P in QueryPath as `GET ${P}`]: QueryResult<P> } & {
  [P in CommandPath as `POST ${P}`]: CommandResult<P>
}

/** A 200 for `route`, its body typed as the engine's schema says (exported for its type test). */
export function ok<R extends keyof Routes>(_route: R, body: Routes[R]): Response {
  return json(body)
}

/** A command's 200 with advisories: the `{ value, warnings }` envelope the OpenAPI document can't describe. */
function okWarned<P extends CommandPath>(_path: P, value: CommandResult<P>, warnings: Warning[]): Response {
  return json({ value, warnings })
}

/** A query's parameters as the URL carries them: every one a string. */
type Query<P extends QueryPath> = { [K in keyof QueryParams<P>]: string }

/** An id's value. The schema marks it optional; the engine always sends it. */
function idOf(ref: { value?: string }): string {
  return ref.value!
}

export interface FakePerson {
  id: string
  name: string
  email: string
  roles: Schema<'PersonRole'>[]
  clubName?: string
  identities?: Schema<'IdentityLink'>[]
}

/** A pilot group: one organiser's own working set of people (pilot-groups.md WI-1). */
export interface FakePilotGroup {
  id: string
  ownerId: string
  name: string
  memberIds: string[]
  deleted?: boolean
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
  /** The 1-based ordinals of the groups appended as reflight groups, which the engine marks with `kind`. */
  reflightGroups?: number[]
  /** Each group's spots as /assign-group-spots stored them, keyed by the group's id. */
  spots?: Record<string, { competitorId: string; spot: number }[]>
}

/** A drawn round: one entry per task the round flies, in definition order. */
export interface FakeRound {
  /** The first task-round's task, kept so single-task fixtures read as before. */
  taskRef: string
  /** The first task-round's groups, kept so single-task fixtures read as before. */
  groups: string[][]
  /** The first task-round's reflight groups, as {@link FakeTaskRound.reflightGroups}. */
  reflightGroups?: number[]
  /** Every task-round's draw; absent means the single task-round above. */
  taskRounds?: FakeTaskRound[]
  state?: 'Drawn' | 'Complete' | 'Annulled'
}

/** A drawn phase: per round, its task-rounds and their groups of competitor ids. */
export interface FakePhase {
  status: 'drawn' | 'accepted'
  rounds: FakeRound[]
  warnings?: Schema<'Advisory'>[]
}

type Value = Schema<'MeasuredValue'>

/** An entry: one competitor's turn in a group of a task-round (round ordinal, task-round 1). */
export interface FakeEntry {
  id: string
  round: number
  /** The task-round ordinal within the round (absent means 1: a single-task draw). */
  taskRound?: number
  groupId: string
  competitorId: string
  /** The dummy slot this entry flies, when it is a dummy's flight (its competitor is the flyer, outside the group). */
  dummyLabel?: string
  role: Schema<'ReflightRole'>
  annulled?: boolean
  /** A reflight's counts-for round, as /open-entry stored it (null or absent: its own round). */
  countsForRoundOrdinal?: number | null
  /** The reason /open-entry stored with a reflight entry. */
  reason?: string | null
  /** The annulment's reason and who ruled, as /annul-entry stored it (absent: the fixture's default). */
  annulment?: { reason: string; by: string }
  /** Penalties recorded against the entry, as the event log lists them. */
  penalties?: {
    infractionType: string
    scope: Schema<'PenaltyScope'>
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
    measurementAmendments?: Record<string, Schema<'Amendment'>[]>
  }[]
}

export interface FakeMetric {
  name: string
  kind: Schema<'MeasuredKind'>
  unit?: string | null
  whenNotRecorded?: Value | null
}

/**
 * A term a class scores AFTER normalising: a landing table read against a
 * metric, or a fixed award that reads none.
 */
export type FakeNormalisedTerm = { metric: string; rows: { upTo: number; points: number }[] } | { points: number }

export interface FakeTask {
  code: string
  name: string
  metrics?: FakeMetric[]
  flights?: Schema<'FlightSelection'>
  maxLaunches?: number | null
  /** Metrics a landing table scores: emitted as lookup score terms. */
  lookups?: string[]
  /**
   * Landing tables scored AFTER normalising: emitted as the task's
   * `scoreNormalised` terms and as each flight's `normalisedTerms`, awarding the
   * first band the measured value falls in.
   */
  normalised?: FakeNormalisedTerm[]
  /** The task's group constraint, as the class definition carries it. */
  group?: { minPerGroup: number | { param: string }; minEnforcement?: Schema<'MinEnforcement'> } | null
}

export type FakeTape = Schema<'TapeView'>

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
  parameterBindings?: Omit<Schema<'ParameterBinding'>, 'at'>[]
  /** The picked set, as POST /declare-instruments stored it (undefined = never picked). */
  declaredInstruments?: Schema<'DeclaredInstrument'>[]
  /** Refuse the next declare/correct with this code (test knob). */
  declareRefusal?: string
  /** Warnings the next /draw-phase comes back with. */
  drawWarnings?: Schema<'Advisory'>[]
  /** The dummy setting the last /draw-phase was sent with (the fake records it, as the engine records the draw). */
  dummySetting?: Schema<'DummySetting'>
  /** Test knob: labels of dummy rows every group score read carries, as reference-only results with no competitor. */
  scoreDummies?: string[]
  /** Test knob: the dummies the draw adds to the last group of every task-round, when the setting is not Off. */
  dummySlots?: Schema<'DummySlot'>[]
  /** Refuse /draw-phase as an unbound group-size parameter would. */
  parameterUnbound?: boolean
  /** A score read refused by design, such as `score.reflightRequiresRuling`. */
  scoreRefusal?: string
  /** The engine's `detail` to send with `scoreRefusal`, naming the pilot, task-round or parameter. */
  scoreRefusalDetail?: string
  /** Fail /task-round-entries as the engine does on a data defect (`taskRoundEntries.inconsistent`, 500). */
  entriesDefect?: boolean
  /** Fail /task-round-recording as the engine does on a data defect (`taskRoundRecording.inconsistent`, 500). */
  recordingDefect?: boolean
  /** What /competition-result gives. The test supplies the engine's numbers; the fake derives nothing. */
  standings?: { competitorId: string; score: number; placing: number | null; disqualified?: boolean }[]
  /** What /competition-progress gives: each competitor's cumulative total through each round. The test supplies the engine's numbers. */
  progress?: { competitorId: string; phaseOrdinal: number; roundOrdinal: number; score: number }[]
  /** Ties waiting to be settled, for /competition-pending-tie-breaks. */
  pendingTies?: { competitorIds: string[]; sharedPlace: number; directive: Schema<'TieBreakDirective'> }[]
  /** /competition-team-result, as the engine gives it. */
  teamStandings?: Schema<'TeamStandingsView'>
  /** The finalisations /competition lists. */
  finalisations?: Schema<'Finalisation'>[]
  /** Penalties the organiser recorded, as /competition lists them. */
  penalties?: Schema<'Penalty'>[]
  /** Reflight rulings as /record-reflight-ruling stored them. */
  reflightRulings?: { taskRound: string; competitorId: string; selection: string; reason: string; by: string | null }[]
  /** Tie-break outcomes, as POST /record-tie-break-outcome stored them; recording one settles its pending tie. */
  tieBreakOutcomes?: Schema<'TieBreakOutcome'>[]
  /** Refuse the next /finalise-competition with this code (test knob). */
  finaliseRefusal?: string
  /** Refuse /finalise-competition while a round is still open, as the engine's MinRounds gate does. */
  finaliseRequiresComplete?: boolean
  /** Finalise refuses with `finalise.notEnoughRounds` however the rounds stand: the class wants more rounds than are drawn. */
  finaliseNeedsMoreRounds?: boolean
  /** With `finaliseNeedsMoreRounds`: how many rounds were flown to a result (default 3; 0 is refused even with a reason). */
  finaliseRoundsFlown?: number
  /** Scores exist against the draw, so /reject-draw is refused. */
  entriesExist?: boolean
  /** The stored team link rides on the group, as GET /competition emits it. */
  protectionGroups?: Schema<'ProtectionGroup'>[]
  /**
   * Advisories /protect-scoring-team returns instead of the ones it derives from
   * the team (test knob for the no-subject fallback, as a draw warning with
   * `"subjects": null` arrives).
   */
  protectWarnings?: Schema<'Advisory'>[]
  /** Scoring-team names only, so the protection-group name-taken test can prove cross-kind coincidence is allowed. */
  scoringTeams?: Schema<'ScoringTeam'>[]
  /** Scoring-team memberships, as POST /assign-scoring-team-membership stores them. */
  scoringTeamMemberships?: Schema<'ScoringTeamMembership'>[]
  /** The team classification, as POST /configure-team-classification stored it (absent means never configured). */
  teamClassification?: Schema<'TeamClassificationConfiguration'> | null
  protectionGroupMemberships?: Schema<'ProtectionGroupMembership'>[]
  violations?: {
    phaseOrdinal?: number
    roundOrdinal: number
    taskRoundOrdinal?: number
    groupOrdinal: number
    competitorA: string
    competitorB: string
  }[]
  capturePolicy?: Schema<'CapturePolicy'> | null
  /** The back-to-back policy, as POST /configure-back-to-back-policy stored it (absent means prevented). */
  allowBackToBacks?: boolean
  competitors?: FakeCompetitor[]
  entries?: FakeEntry[]
}

export interface FakeClassPhase {
  tasks: FakeTask[]
  rounds?: Schema<'RoundComposition'>
  /** Penalty definitions the class publishes, as /competition lists them. */
  penalties?: Schema<'PenaltyDefinition'>[]
}

export type FakeParameter = Schema<'Parameter'>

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

/** The class every fake competition adopts: the first of `CLASSES`. */
const ADOPTED_CLASS: Schema<'ClassDefinitionSummary'> = {
  id: 'f5j-2',
  contentHash: 'hash-f5j-2026',
  name: 'RC Electric Powered Thermal Duration Gliders',
  faiDesignation: 'F5J',
  version: '2026',
  publishedAt: '2026-01-01T00:00:00Z',
  retiredAt: null,
}

export const CLASSES: Schema<'ClassDefinitionSummary'>[] = [
  ADOPTED_CLASS,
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
  readonly pilotGroups: FakePilotGroup[]
  private readonly me: FakePerson
  /** Commands whose next response is lost after the engine applied them, as a dropped connection would. */
  readonly loseNextResponse = new Set<string>()
  private nextId = 100 // clear of the ids tests give their fixtures

  constructor(
    me: FakePerson,
    {
      people = [],
      competitions = [],
      pilotGroups = [],
    }: { people?: FakePerson[]; competitions?: FakeCompetition[]; pilotGroups?: FakePilotGroup[] } = {},
  ) {
    this.me = me
    this.people = [me, ...people]
    this.pilotGroups = pilotGroups
    this.competitions = competitions.map((c) => ({
      competitors: [],
      capturePolicy: null,
      allowBackToBacks: false,
      entries: [],
      phase: c.drawAccepted ? { status: 'accepted', rounds: [] } : null,
      ...c,
    }))
  }

  /** The first competition seeded, for tests that seed one; throws when there is none. */
  get firstCompetition(): FakeCompetition {
    return at(this.competitions, 0)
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
    const sent: unknown = text ? JSON.parse(text) : undefined
    this.calls.push({ method: request.method, path: url.pathname, query, body: sent })
    // The query and body as the engine's schema names them, so a renamed
    // parameter or field breaks `tsc` here as it would in the UI. These are
    // unchecked casts: the fake trusts what arrives (the UI's call sites are
    // typed by the same schema), and a query parameter reads as a string even
    // where the URL may omit it.
    const params = <P extends QueryPath>() => query as Query<P>
    const body = <P extends CommandPath>() => sent as CommandBody<P>

    switch (`${request.method} ${url.pathname}`) {
      case 'POST /link-sign-in':
        return ok('POST /link-sign-in', { personId: { value: this.me.id } })
      case 'GET /who-am-i':
        return ok('GET /who-am-i', {
          isAuthenticated: true,
          personId: { value: this.me.id },
          roles: this.me.roles,
          name: this.me.name,
        })
      case 'GET /competitions':
        return ok(
          'GET /competitions',
          this.competitions.map((c) => this.summary(c)),
        )
      case 'GET /my-competitions':
        return ok(
          'GET /my-competitions',
          this.competitions.flatMap((c) =>
            (this.record(c).competitors ?? [])
              .filter((k) => k.personRef.value === this.me.id)
              .map((k) => ({
                competitionRef: { value: c.id },
                competitorRef: k.id,
                withdrawn: k.withdrawnAt != null,
              })),
          ),
        )
      case 'GET /competition':
        return this.withCompetition(params<'/competition'>().Id, (c) =>
          ok('GET /competition', { competition: this.record(c), pairwiseCoOccurrence: this.pairwise(c) }),
        )
      case 'GET /competition-penalties':
        return this.withCompetition(params<'/competition-penalties'>().Id, (c) =>
          ok('GET /competition-penalties', this.competitionPenalties(c)),
        )
      case 'POST /record-discretionary-penalty': {
        const command = body<'/record-discretionary-penalty'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.recordDiscretionaryPenalty(c, command))
      }
      case 'GET /competition-roster':
        return this.withCompetition(params<'/competition-roster'>().CompetitionRef, (c) =>
          ok('GET /competition-roster', this.roster(c)),
        )
      case 'GET /class-definitions':
        return ok('GET /class-definitions', CLASSES)
      case 'GET /people':
        return this.findPeople(params<'/people'>())
      case 'GET /person':
        return this.getPerson(params<'/person'>().Id)
      case 'GET /pilot-groups':
        return ok('GET /pilot-groups', this.myPilotGroups())
      case 'GET /pilot-group':
        return this.getPilotGroup(params<'/pilot-group'>().Id)
      case 'POST /create-pilot-group':
        return this.createPilotGroup(body<'/create-pilot-group'>())
      case 'POST /rename-pilot-group': {
        const command = body<'/rename-pilot-group'>()
        return this.withPilotGroup(idOf(command.id), (g) => {
          if (!command.name?.trim()) return refuse('pilotGroup.name.blank')
          if (this.myPilotGroups().some((other) => other.name === command.name && other.id.value !== g.id)) {
            return refuse('eventStore.uniqueConstraintViolation', 409, 'SQLite Error 19: UNIQUE…')
          }
          g.name = command.name
          return ok('POST /rename-pilot-group', { value: g.id })
        })
      }
      case 'POST /add-pilot-group-member': {
        const command = body<'/add-pilot-group-member'>()
        return this.withPilotGroup(idOf(command.id), (g) => {
          const personId = idOf(command.personRef)
          if (!this.people.some((p) => p.id === personId)) return refuse('pilotGroup.unknownPerson')
          if (g.memberIds.includes(personId)) return refuse('pilotGroup.memberAlreadyPresent', 409)
          g.memberIds.push(personId)
          return ok('POST /add-pilot-group-member', { value: g.id })
        })
      }
      case 'POST /remove-pilot-group-member': {
        const command = body<'/remove-pilot-group-member'>()
        return this.withPilotGroup(idOf(command.id), (g) => {
          const personId = idOf(command.personRef)
          if (!g.memberIds.includes(personId)) return refuse('pilotGroup.memberNotFound', 404)
          g.memberIds = g.memberIds.filter((id) => id !== personId)
          return ok('POST /remove-pilot-group-member', { value: g.id })
        })
      }
      case 'POST /delete-pilot-group': {
        const command = body<'/delete-pilot-group'>()
        return this.withPilotGroup(
          idOf(command.id),
          (g) => {
            g.deleted = true
            return ok('POST /delete-pilot-group', { value: g.id })
          },
          'pilotGroup.alreadyDeleted',
        )
      }
      case 'POST /create-competition':
        return this.createCompetition(body<'/create-competition'>())
      case 'POST /register-person':
        return this.registerPerson(body<'/register-person'>())
      case 'POST /bind-identity':
        return this.lose('/bind-identity', this.bindIdentity(body<'/bind-identity'>()))
      case 'POST /register-competitor': {
        const command = body<'/register-competitor'>()
        return this.withCompetition(idOf(command.competitionId), (c) => this.registerCompetitor(c, command))
      }
      case 'POST /withdraw-competitor': {
        const command = body<'/withdraw-competitor'>()
        return this.withCompetition(idOf(command.competitionId), (c) => {
          const competitor = c.competitors!.find((k) => k.id === idOf(command.competitorId))!
          competitor.withdrawnAt = '2026-10-03T01:00:00Z'
          return ok('POST /withdraw-competitor', { value: competitor.id })
        })
      }
      case 'POST /configure-capture-policy': {
        const command = body<'/configure-capture-policy'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => {
          c.capturePolicy = command.policy
          return ok('POST /configure-capture-policy', { value: c.id })
        })
      }
      case 'POST /configure-back-to-back-policy': {
        const command = body<'/configure-back-to-back-policy'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => {
          if (!command.by?.trim()) return refuse('configureBackToBackPolicy.byBlank')
          c.allowBackToBacks = command.allowBackToBacks
          return ok('POST /configure-back-to-back-policy', { value: c.id })
        })
      }
      case 'POST /bind-parameter': {
        const command = body<'/bind-parameter'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.bindParameter(c, command))
      }
      case 'GET /tapes':
        return ok('GET /tapes', TAPES)
      case 'POST /declare-instruments': {
        const command = body<'/declare-instruments'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.declareInstruments(c, command))
      }
      case 'POST /correct-instrument-declaration': {
        const command = body<'/correct-instrument-declaration'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.correctInstruments(c, command))
      }
      case 'POST /draw-phase': {
        const command = body<'/draw-phase'>()
        return this.withCompetition(idOf(command.competitionId), (c) => this.drawPhase(c, command))
      }
      case 'POST /accept-draw':
        return this.withCompetition(idOf(body<'/accept-draw'>().competitionId), (c) => {
          if (!c.phase) return refuse('acceptDraw.noDrawnPhase')
          if (c.phase.status === 'accepted') return refuse('acceptDraw.alreadyAccepted')
          c.phase.status = 'accepted'
          return ok('POST /accept-draw', { value: c.id })
        })
      case 'POST /reject-draw': {
        const command = body<'/reject-draw'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => {
          if (!c.phase) return refuse('rejectDraw.noDrawnPhase')
          if (!command.reason?.trim()) return refuse('rejectDraw.reasonRequired')
          if (c.entriesExist) return refuse('rejectDraw.entriesExist')
          c.phase = null
          return ok('POST /reject-draw', { value: c.id })
        })
      }
      case 'POST /define-protection-group': {
        const command = body<'/define-protection-group'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.defineProtectionGroup(c, command))
      }
      case 'POST /add-protection-group-member': {
        const command = body<'/add-protection-group-member'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.addProtectionGroupMember(c, command))
      }
      case 'POST /remove-protection-group-member': {
        const command = body<'/remove-protection-group-member'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.removeProtectionGroupMember(c, command))
      }
      case 'POST /define-scoring-team': {
        const command = body<'/define-scoring-team'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.defineScoringTeam(c, command))
      }
      case 'POST /assign-scoring-team-membership': {
        const command = body<'/assign-scoring-team-membership'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.assignScoringTeamMembership(c, command))
      }
      case 'POST /clear-scoring-team-membership': {
        const command = body<'/clear-scoring-team-membership'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.clearScoringTeamMembership(c, command))
      }
      case 'POST /configure-team-classification': {
        const command = body<'/configure-team-classification'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.configureTeamClassification(c, command))
      }
      case 'POST /protect-scoring-team': {
        const command = body<'/protect-scoring-team'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.protectScoringTeam(c, command))
      }
      case 'GET /draw-matrix':
        return this.withCompetition(params<'/draw-matrix'>().CompetitionRef, (c) =>
          c.phase ? ok('GET /draw-matrix', this.drawMatrix(c)) : refuse('drawMatrix.phaseNotFound', 404),
        )
      case 'GET /draw-diagnostics':
        return this.withCompetition(params<'/draw-diagnostics'>().CompetitionRef, (c) =>
          ok('GET /draw-diagnostics', {
            violations: (c.violations ?? []).map((v): Schema<'DrawProtectionViolationView'> => ({
              phaseOrdinal: v.phaseOrdinal ?? 0,
              roundOrdinal: v.roundOrdinal,
              taskRoundOrdinal: v.taskRoundOrdinal ?? 1,
              groupOrdinal: v.groupOrdinal,
              competitorA: { value: v.competitorA },
              competitorB: { value: v.competitorB },
            })),
          }),
        )
      case 'POST /open-entry': {
        const command = body<'/open-entry'>()
        return this.lose(
          '/open-entry',
          this.withCompetition(idOf(command.competitionRef), (c) => this.openEntry(c, command)),
        )
      }
      case 'POST /open-flight': {
        const command = body<'/open-flight'>()
        return this.lose(
          '/open-flight',
          this.withEntry(idOf(command.entryRef), (c, e) => this.openFlight(c, e, command)),
        )
      }
      case 'POST /capture-measurement': {
        const command = body<'/capture-measurement'>()
        return this.lose(
          '/capture-measurement',
          this.withEntry(idOf(command.entryRef), (c, e) => this.capture(c, e, command)),
        )
      }
      case 'POST /amend-measurement': {
        const command = body<'/amend-measurement'>()
        return this.withEntry(idOf(command.entryRef), (c, e) => this.amend(c, e, command))
      }
      case 'GET /entries': {
        const q = params<'/entries'>()
        return this.withCompetition(q.CompetitionRef, (c) =>
          ok(
            'GET /entries',
            c
              .entries!.filter(
                (e) =>
                  (!q.RoundOrdinal || e.round === Number(q.RoundOrdinal)) &&
                  (!q.CompetitorRef || e.competitorId === q.CompetitorRef),
              )
              .map((e): Schema<'EntrySummary'> => ({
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
      }
      case 'GET /entry':
        return this.entryView(params<'/entry'>().Id)
      case 'GET /task-round-entries': {
        // A filter that matches nothing is an empty list, as the engine gives it.
        const q = params<'/task-round-entries'>()
        const c = this.competitions.find((competition) => competition.id === q.CompetitionRef)
        if (c?.entriesDefect) return refuse('taskRoundEntries.inconsistent', 500)
        const found = (c?.entries ?? []).filter(
          (e) =>
            e.round === Number(q.RoundOrdinal) &&
            (e.taskRound ?? 1) === Number(q.TaskRoundOrdinal) &&
            (!q.GroupRef || e.groupId === q.GroupRef),
        )
        return ok('GET /task-round-entries', c ? found.map((e) => this.viewOf(c, e)) : [])
      }
      case 'GET /task-round-recording': {
        const q = params<'/task-round-recording'>()
        const c = this.competitions.find((competition) => competition.id === q.CompetitionRef)
        if (c?.recordingDefect) return refuse('taskRoundRecording.inconsistent', 500)
        return this.withCompetition(q.CompetitionRef, (comp) =>
          this.recording(comp, Number(q.RoundOrdinal), Number(q.TaskRoundOrdinal) || 1),
        )
      }
      case 'GET /competition-result':
        return this.withCompetition(params<'/competition-result'>().CompetitionRef, (c) =>
          c.scoreRefusal
            ? refuse(c.scoreRefusal, 400, c.scoreRefusalDetail ?? 'Task-round 0.1.1 needs a reflight ruling.')
            : ok('GET /competition-result', {
                scores: (c.standings ?? []).map((s): Schema<'CompetitorFinalScoreView'> => ({
                  competitorRef: { value: s.competitorId },
                  score: s.score,
                  disqualified: s.disqualified ?? false,
                  placing: s.placing,
                })),
              }),
        )
      case 'GET /competition-progress':
        return this.withCompetition(params<'/competition-progress'>().CompetitionRef, (c) => {
          if (c.scoreRefusal) {
            return refuse(c.scoreRefusal, 400, c.scoreRefusalDetail ?? 'Task-round 0.1.1 needs a reflight ruling.')
          }
          const roundsByCompetitor = new Map<string, Schema<'CompetitorRoundTotalView'>[]>()
          for (const total of c.progress ?? []) {
            roundsByCompetitor.set(total.competitorId, [
              ...(roundsByCompetitor.get(total.competitorId) ?? []),
              { phaseOrdinal: total.phaseOrdinal, roundOrdinal: total.roundOrdinal, score: total.score },
            ])
          }
          return ok('GET /competition-progress', {
            competitors: [...roundsByCompetitor].map(([competitorId, rounds]): Schema<'CompetitorProgressView'> => ({
              competitorRef: { value: competitorId },
              rounds,
            })),
          })
        })
      case 'GET /competition-pending-tie-breaks':
        return this.withCompetition(params<'/competition-pending-tie-breaks'>().CompetitionRef, (c) =>
          c.scoreRefusal
            ? refuse(c.scoreRefusal)
            : ok('GET /competition-pending-tie-breaks', {
                ties: (c.pendingTies ?? []).map((t): Schema<'PendingTieBreakView'> => ({
                  phaseOrdinal: 0,
                  competitorRefs: t.competitorIds.map((value) => ({ value })),
                  sharedPlace: t.sharedPlace,
                  directive: t.directive,
                })),
              }),
        )
      case 'GET /competition-team-result':
        return this.withCompetition(params<'/competition-team-result'>().CompetitionRef, (c) =>
          ok('GET /competition-team-result', c.teamStandings ?? { derived: null, declared: null }),
        )
      case 'GET /competition-event-log': {
        const q = params<'/competition-event-log'>()
        return this.withCompetition(q.Id, (c) =>
          ok('GET /competition-event-log', this.eventLog(c, q.IncludePayload === 'true')),
        )
      }
      case 'GET /task-round-result': {
        const q = params<'/task-round-result'>()
        return this.withCompetition(q.CompetitionRef, (c) =>
          this.result(c, Number(q.RoundOrdinal), q.GroupRef, Number(q.TaskRoundOrdinal) || 1),
        )
      }
      case 'POST /finalise-competition': {
        const command = body<'/finalise-competition'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.finalise(c, command))
      }
      case 'POST /complete-task-round': {
        const command = body<'/complete-task-round'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.completeRound(c, command))
      }
      case 'POST /reopen-task-round': {
        const command = body<'/reopen-task-round'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.reopenRound(c, command))
      }
      case 'POST /annul-task-round': {
        const command = body<'/annul-task-round'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.annulRound(c, command))
      }
      case 'POST /annul-entry':
        return this.annulEntry(body<'/annul-entry'>())
      case 'POST /record-entry-penalty':
        return this.recordEntryPenalty(body<'/record-entry-penalty'>())
      case 'POST /record-competition-penalty': {
        const command = body<'/record-competition-penalty'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.recordCompetitionPenalty(c, command))
      }
      case 'POST /record-tie-break-outcome': {
        const command = body<'/record-tie-break-outcome'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.recordTieBreakOutcome(c, command))
      }
      case 'POST /append-reflight-group': {
        const command = body<'/append-reflight-group'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.appendReflightGroup(c, command))
      }
      case 'POST /assign-group-spots': {
        const command = body<'/assign-group-spots'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.assignGroupSpots(c, command))
      }
      case 'POST /record-reflight-ruling': {
        const command = body<'/record-reflight-ruling'>()
        return this.withCompetition(idOf(command.competitionRef), (c) => this.recordReflightRuling(c, command))
      }
      default:
        return refuse('test.unexpectedCall', 500)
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
    return this.standing(c)?.id === competitorId ? null : refuse('auth.capturePolicy.notOwnEntry', 403)
  }

  private task(c: FakeCompetition, round: number, taskRoundOrdinal = 1): FakeTask {
    const taskRef = taskRoundsOf(at(c.phase!.rounds, round - 1))[taskRoundOrdinal - 1]?.taskRef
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

  private openEntry(c: FakeCompetition, body: CommandBody<'/open-entry'>): Response {
    const competitorId = idOf(body.competitorRef)
    if (!this.admitted(c)) return refuse('auth.capturePolicy.denied', 403)
    const binding = this.ownEntryRefused(c, competitorId)
    if (binding) return binding
    if (!c.phase) return refuse('openEntry.phaseNotDrawn')
    if (c.phase.status !== 'accepted') return refuse('entry.drawNotAccepted')
    const round = c.phase.rounds[body.roundOrdinal - 1]
    if (!round) return refuse('openEntry.roundNotFound')
    // Group ids name the task-round on multi-task draws (`g-{round}-{taskRound}-{group}`);
    // single-task draws keep the legacy `g-{round}-{group}` shape.
    const parts = idOf(body.groupRef).split('-')
    const taskRoundOrdinal = parts.length > 3 ? Number(parts[2]) : 1
    const g = Number(parts.length > 3 ? parts[3] : parts[2]) - 1
    const drawn = taskRoundsOf(round)[taskRoundOrdinal - 1]
    const group = drawn?.groups[g]
    if (!group) return refuse('openEntry.groupNotFound')
    if (round.state === 'Complete' || round.state === 'Annulled') return refuse('openEntry.taskRoundClosed')
    const dummyLabel = body.dummyLabel ?? undefined
    if (dummyLabel !== undefined) {
      const slots =
        g === drawn.groups.length - 1 && c.dummySetting && c.dummySetting !== 'Off' ? (c.dummySlots ?? []) : []
      if (!slots.some((s) => s.label === dummyLabel)) return refuse('openEntry.dummyNotInGroup')
      if (group.includes(competitorId)) return refuse('openEntry.dummyFlownByGroupMember')
      if (c.entries!.some((e) => e.groupId === idOf(body.groupRef) && e.dummyLabel === dummyLabel && !e.annulled)) {
        return refuse('openEntry.dummyAlreadyFlown')
      }
    } else if (!group.includes(competitorId)) return refuse('openEntry.competitorNotDrawn')
    if (c.competitors!.find((k) => k.id === competitorId)?.withdrawnAt) {
      return refuse('openEntry.competitorWithdrawn')
    }
    const role = body.role ?? 'Original'
    const countsFor = body.countsForRoundOrdinal ?? null
    if (role === 'Original' && countsFor !== null) return refuse('openEntry.destinationOnOriginalRole')
    if (countsFor !== null) {
      if (countsFor >= body.roundOrdinal) return refuse('openEntry.destinationNotEarlier')
      const destination = c.phase.rounds[countsFor - 1]
      if (!destination || !taskRoundsOf(destination).some((t) => t.taskRef === drawn?.taskRef)) {
        return refuse('openEntry.destinationNotFound')
      }
      if (!body.reason?.trim()) return refuse('openEntry.reasonRequired')
    }
    const live = c.entries!.filter(
      (e) =>
        e.round === body.roundOrdinal &&
        (e.taskRound ?? 1) === taskRoundOrdinal &&
        e.competitorId === competitorId &&
        !e.annulled,
    )
    // An Original blocks on any live entry; a reflight blocks only on one for the same destination.
    if (role === 'Original' && dummyLabel === undefined && live.length > 0) {
      return refuse('openEntry.alreadyOpen', 400, 'An entry is already open for this competitor in this task-round.')
    }
    if (
      role !== 'Original' &&
      live.some(
        (e) => e.role !== 'Original' && (e.countsForRoundOrdinal ?? e.round) === (countsFor ?? body.roundOrdinal),
      )
    ) {
      return refuse('openEntry.reflightAlreadyOpen')
    }
    const entry: FakeEntry = {
      id: this.id('e'),
      round: body.roundOrdinal,
      taskRound: taskRoundOrdinal,
      groupId: idOf(body.groupRef),
      competitorId,
      ...(dummyLabel === undefined ? {} : { dummyLabel }),
      role,
      countsForRoundOrdinal: countsFor,
      reason: body.reason ?? null,
      flights: [],
    }
    c.entries!.push(entry)
    return ok('POST /open-entry', { value: entry.id })
  }

  private openFlight(c: FakeCompetition, e: FakeEntry, body: CommandBody<'/open-flight'>): Response {
    // Sequence is optional: the engine takes the next after the highest (SoarScore2 OpenFlight.cs).
    const sequence = body.sequence ?? Math.max(0, ...e.flights.map((f) => f.sequence)) + 1
    if (sequence < 1) return refuse('openFlight.sequenceNotPositive')
    if (e.flights.some((f) => f.sequence === sequence)) {
      return refuse('openFlight.duplicateSequence', 400, `Launch ${sequence} has already been opened.`)
    }
    const max = this.task(c, e.round, e.taskRound ?? 1).maxLaunches
    if (max && e.flights.length >= max) return refuse('openFlight.maxLaunchesExceeded')
    e.flights.push({ sequence, measurements: {} })
    e.flights.sort((a, b) => a.sequence - b.sequence)
    return ok('POST /open-flight', { value: e.id })
  }

  private capture(c: FakeCompetition, e: FakeEntry, body: CommandBody<'/capture-measurement'>): Response {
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
          : [
              ...declared.scale.marks.map((m) => m.reading),
              ...(declared.scale.offScaleReading != null ? [declared.scale.offScaleReading] : []),
            ]
      if (body.value.number == null || !allowed.includes(body.value.number)) {
        return refuse('captureMeasurement.readingNotOnScale')
      }
    }
    flight.measurements[body.metric] = body.value
    flight.originals = { ...flight.originals, [body.metric]: body.value }
    flight.capturedAts = { ...flight.capturedAts, [body.metric]: '2026-10-03T01:00:00Z' }
    flight.instruments = { ...flight.instruments, [body.metric]: body.instrument ?? null }
    return ok('POST /capture-measurement', { value: e.id })
  }

  private amend(_c: FakeCompetition, e: FakeEntry, body: CommandBody<'/amend-measurement'>): Response {
    const flight = e.flights.find((f) => f.sequence === body.flightSequence)
    if (!flight) return refuse('amendMeasurement.flightNotFound')
    if (!flight.measurements[body.metric]) return refuse('amendMeasurement.notCaptured')
    if (!body.reason?.trim()) return refuse('amendMeasurement.reasonRequired')
    if (!body.by?.trim()) return refuse('amendMeasurement.byRequired')
    flight.measurements[body.metric] = body.newValue
    if (body.changeInstrument) flight.instruments = { ...flight.instruments, [body.metric]: body.instrument ?? null }
    const amendment: Schema<'Amendment'> = {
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
    return ok('POST /amend-measurement', { value: e.id })
  }

  private entryView(id: string): Response {
    for (const c of this.competitions) {
      const entry = c.entries!.find((e) => e.id === id)
      if (entry) return ok('GET /entry', this.viewOf(c, entry))
    }
    return refuse('entry.notFound', 404)
  }

  /** One entry as `/entry` and `/task-round-entries` give it. */
  private viewOf(c: FakeCompetition, entry: FakeEntry): Schema<'EntryView'> {
    return {
      id: { value: entry.id },
      competitionRef: { value: c.id },
      phaseOrdinal: 0,
      roundOrdinal: entry.round,
      taskRoundOrdinal: entry.taskRound ?? 1,
      groupRef: { value: entry.groupId },
      competitorRef: { value: entry.competitorId },
      role: entry.role,
      countsForRoundOrdinal: entry.countsForRoundOrdinal ?? null,
      reason: entry.reason ?? null,
      annulment: entry.annulled
        ? { ...(entry.annulment ?? { reason: 'Reflown under protest', by: 'Organiser' }), at: '2026-10-03T03:00:00Z' }
        : null,
      flights: [...entry.flights]
        .sort((a, b) => a.sequence - b.sequence)
        .map((flight): Schema<'EntryFlightView'> => ({
          sequence: flight.sequence,
          measurements: Object.entries(flight.measurements).map(([metric, value]): Schema<'EntryMeasurementView'> => ({
            metric,
            value,
            original: flight.originals?.[metric] ?? value,
            instrument: flight.instruments?.[metric] ?? null,
            capturedAt: flight.capturedAts?.[metric] ?? '2026-10-03T01:00:00Z',
            amendments: flight.measurementAmendments?.[metric] ?? [],
          })),
        })),
    }
  }

  private recording(c: FakeCompetition, round: number, taskRoundOrdinal = 1): Response {
    const stored = c.phase?.rounds[round - 1]
    const drawn = stored && taskRoundsOf(stored)[taskRoundOrdinal - 1]
    if (!drawn) return refuse('taskRoundRecording.taskRoundNotFound', 404)
    const metrics = this.task(c, round, taskRoundOrdinal).metrics ?? []
    const live = c.entries!.filter((e) => e.round === round && (e.taskRound ?? 1) === taskRoundOrdinal && !e.annulled)
    return ok('GET /task-round-recording', {
      competitionRef: { value: c.id },
      phaseOrdinal: 0,
      roundOrdinal: round,
      taskRoundOrdinal,
      taskRef: drawn.taskRef,
      metrics: metrics.map((m): Schema<'DeclaredMetricView'> => ({
        name: m.name,
        whenNotRecorded: m.whenNotRecorded ?? null,
      })),
      groups: drawn.groups.map((members, g): Schema<'GroupRecordingView'> => {
        const id = drawnGroupId(stored, round, taskRoundOrdinal, g + 1)
        const expected = members.filter((id) => !c.competitors!.find((k) => k.id === id)?.withdrawnAt)
        const entries = live.filter((e) => e.groupId === id)
        const ids = (list: string[]) => list.map((value) => ({ value }))
        return {
          groupRef: { value: id },
          ordinal: g + 1,
          kind: drawn.reflightGroups?.includes(g + 1) ? 'Reflight' : 'Draw',
          expectedCompetitorRefs: ids(expected),
          notRecordedCompetitorRefs: ids(expected.filter((id) => !entries.some((e) => e.competitorId === id))),
          recordedWithoutFlightCompetitorRefs: ids(
            expected.filter((id) => entries.some((e) => e.competitorId === id && e.flights.length === 0)),
          ),
          metricGaps: entries
            .map((e): Schema<'EntryGapsView'> => ({
              entryRef: { value: e.id },
              competitorRef: { value: e.competitorId },
              role: e.role,
              flights: e.flights
                .map((f): Schema<'FlightGapsView'> => {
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
          spots: (drawn.spots?.[id] ?? []).map((s): Schema<'GroupSpotView'> => ({
            spot: s.spot,
            competitorRef: { value: s.competitorId },
          })),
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
      .map((_, g) => drawnGroupId(stored, round, taskRoundOrdinal, g + 1))
      .filter((id) => !groupId || id === groupId)
    return ok(
      'GET /task-round-result',
      groups.map((id) => this.groupResult(c, round, taskRoundOrdinal, id, metrics)),
    )
  }

  private groupResult(
    c: FakeCompetition,
    round: number,
    taskRoundOrdinal: number,
    id: string,
    metrics: FakeMetric[],
  ): Schema<'GroupScoreView'> {
    const task = this.task(c, round, taskRoundOrdinal)
    const specs = this.scoreSpecs(task)
    const results = c
      .entries!.filter(
        (e) => e.round === round && (e.taskRound ?? 1) === taskRoundOrdinal && e.groupId === id && !e.annulled,
      )
      .map((e): Schema<'CompetitorTaskResultView'> => {
        const last = e.flights.at(-1)
        const awaiting = last
          ? metrics
              .filter((m) => !m.whenNotRecorded && !last.measurements[m.name])
              .map((m): Schema<'PendingFlightDiagnostic'> => ({ flightSequence: last.sequence, awaitedMetric: m.name }))
          : []
        const terms = last
          ? specs.flatMap((spec, termIndex): Schema<'ScoreTermView'>[] => {
              const measured = last.measurements[spec.metricRef]
              if (!measured || measured.kind !== 'Number' || measured.number == null) return []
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
        // The class's post-normalisation awards, as the engine sends them: a
        // landing table read on the flight's own measurements (naming the metric
        // it read, unlike the fake's pre-normalisation lookup stand-in), or a
        // fixed award that reads none.
        const normalisedTerms = last
          ? (task.normalised ?? []).flatMap((term, termIndex): Schema<'ScoreTermView'>[] => {
              if (!('metric' in term)) return [{ termIndex, metricRef: null, metricConsumed: 0, points: term.points }]
              const measured = last.measurements[term.metric]
              const value = measured?.kind === 'Number' ? measured.number : null
              if (value == null) return []
              const row = term.rows.find((band) => value <= band.upTo) ?? term.rows.at(-1)
              if (!row) return []
              return [{ termIndex, metricRef: term.metric, metricConsumed: value, points: row.points }]
            })
          : []
        const raw = terms.reduce((sum, term) => sum + (term.points ?? 0), 0)
        return {
          competitorRef: { value: e.competitorId },
          ...(e.dummyLabel === undefined ? {} : { label: e.dummyLabel }),
          role: e.role,
          state: last && awaiting.length === 0 ? 'Valid' : 'NoResult',
          rawScore: awaiting.length === 0 ? 1000 : 0,
          preNormalisationScore: awaiting.length === 0 ? raw : 0,
          awaitingCapture: awaiting,
          flights: last && awaiting.length === 0 ? [{ sequence: last.sequence, terms, normalisedTerms }] : [],
          warnings: [],
          referenceOnly: false,
        }
      })
    const winner = results.find((r) => r.state === 'Valid')
    return {
      groupRef: { value: id },
      winnerRef: winner ? winner.competitorRef : null,
      validCount: results.filter((r) => r.state === 'Valid').length,
      isAnnulled: false,
      awaitingDummy: false,
      results: [
        ...results,
        ...(c.scoreDummies ?? []).map((label): Schema<'CompetitorTaskResultView'> => ({
          competitorRef: {},
          label,
          referenceOnly: true,
          role: 'Original',
          state: 'Valid',
          rawScore: 437.5,
          preNormalisationScore: 7,
          awaitingCapture: [],
          flights: [],
          warnings: [],
        })),
      ],
    }
  }

  private id(prefix: string): string {
    return `${prefix}-${this.nextId++}`
  }

  // The competition's event log: the competition stream's aggregate
  // penalties, then each penalised entry's stream with its opening (who,
  // which task-round) and its penalties. Mirrors the engine's opt-in payloads
  // and append-time actors.
  private eventLog(c: FakeCompetition, includePayload: boolean): Schema<'CompetitionEventLogView'> {
    const streams: Schema<'EventLogStreamView'>[] = []
    const payload = (value: unknown) => (includePayload ? value : null)
    // Append time: one minute per version from a fixed start, so tests can name it.
    const recordedAt = (version: number) => new Date(Date.UTC(2026, 9, 3, 1, version)).toISOString()
    const actor = (personId: string): Schema<'Actor'> => ({
      kind: 'Person',
      personId: { value: personId },
      provider: null,
      subject: null,
    })
    const aggregate = c.penalties ?? []
    if (aggregate.length > 0) {
      streams.push({
        streamId: c.id,
        kind: 'competition',
        label: null,
        events: aggregate.map((penalty, index): Schema<'EventLogEventView'> => ({
          version: index + 1,
          name: 'penaltyRecorded',
          summary: `Penalty recorded (${penalty.scope}): ${penalty.infractionType ?? 'discretionary'}`,
          payload: payload({ $kind: 'penaltyRecorded', penalty }),
          actor: actor('p-pete'),
          recordedAt: recordedAt(index + 1),
        })),
      })
    }
    for (const entry of c.entries!) {
      if (!entry.penalties?.length) continue
      const competitor = c.competitors!.find((k) => k.id === entry.competitorId)
      const rosterEntry = this.roster(c).entries.find((e) => e.competitorRef.value === entry.competitorId)
      const label = rosterEntry
        ? `${rosterEntry.name} (#${rosterEntry.competitorNumber}) — task-round 0.${entry.round}.${entry.taskRound ?? 1}`
        : null
      const events: Schema<'EventLogEventView'>[] = [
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
    return competition ? then(competition) : refuse('competition.notFound', 404, 'No such competition.')
  }

  private summary(c: FakeCompetition): Schema<'CompetitionSummary'> {
    return {
      id: { value: c.id },
      name: c.name,
      location: c.location ?? 'Taupō',
      startDate: c.startDate ?? '2026-10-03',
      endDate: c.endDate ?? '2026-10-03',
      className: c.className ?? ADOPTED_CLASS.name,
      classContentHash: ADOPTED_CLASS.contentHash,
      state: c.phase?.status === 'accepted' ? 'accepted' : 'created',
      capturePolicy: c.capturePolicy ?? null,
      organiserRef: null,
    }
  }

  private record(c: FakeCompetition): Schema<'Competition'> {
    return {
      id: { value: c.id },
      name: c.name,
      location: c.location ?? 'Taupō',
      startDate: c.startDate ?? '2026-10-03',
      endDate: c.endDate ?? '2026-10-03',
      evaluatorVersion: '1',
      competitors: c.competitors!.map((k): Schema<'Competitor'> => ({
        id: { value: k.id },
        personRef: { value: k.personId },
        competitorNumber: k.number,
        registeredAt: '2026-10-01T00:00:00Z',
        withdrawnAt: k.withdrawnAt,
      })),
      phases: c.phase ? [this.phaseRecord(c.phase, c)] : [],
      adoptedRules: {
        definition: {
          name: ADOPTED_CLASS.name,
          version: ADOPTED_CLASS.version,
          reflight: { entitledScores: 'BetterOf', othersScore: 'BetterOf' },
          phases: [this.classPhaseRecord(c.classPhase ?? FIXED_TASK)],
          parameters: c.parameters ?? [],
          penalties: c.classPhase?.penalties ?? [],
        },
        sourceClassId: ADOPTED_CLASS.id,
        sourceVersion: ADOPTED_CLASS.version,
        adoptedAt: '2026-10-01T00:00:00Z',
      },
      parameterBindings: (c.parameterBindings ?? []).map((b): Schema<'ParameterBinding'> => ({
        ...b,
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
      tieBreakOutcomes: c.tieBreakOutcomes ?? [],
      penalties: c.penalties ?? [],
    }
  }

  /** The task's score as /competition publishes it: each number metric read in turn, lookups last. */
  private scoreSpecs(task: FakeTask): (Schema<'ScoreTermRateTerm'> | Schema<'ScoreTermLookupTerm'>)[] {
    const lookups = new Set(task.lookups ?? [])
    // A metric a class scores after normalising is not also scored before it.
    const normalised = new Set((task.normalised ?? []).flatMap((t) => ('metric' in t ? [t.metric] : [])))
    return [
      ...(task.metrics ?? [])
        .filter((m) => m.kind === 'Number' && !lookups.has(m.name) && !normalised.has(m.name))
        .map((m) => ({ $kind: 'rate' as const, metricRef: m.name, rate: 1 })),
      ...(task.lookups ?? []).map((metricRef) => ({ $kind: 'lookup' as const, metricRef, rows: [] })),
    ]
  }

  /** The task's post-normalisation score as /competition publishes it: one term per declared award. */
  private normalisedSpecs(task: FakeTask): Schema<'ScoreTerm'>[] {
    return (task.normalised ?? []).map((term): Schema<'ScoreTerm'> => {
      if (!('metric' in term)) return { $kind: 'constant', value: term.points }
      return {
        $kind: 'lookup',
        metricRef: term.metric,
        rows: term.rows.map((row) => ({ upTo: row.upTo, points: row.points })),
      }
    })
  }

  private classPhaseRecord(phase: FakeClassPhase): Schema<'PhaseDefinition'> {
    return {
      ordinal: 0,
      type: 'Preliminary',
      validity: { minRounds: 1 },
      rounds: phase.rounds,
      tasks: phase.tasks.map((task): Schema<'TaskDefinition'> => ({
        code: task.code,
        name: task.name,
        metrics: (task.metrics ?? []).map((m): Schema<'MetricDefinition'> => ({
          unit: null,
          whenNotRecorded: null,
          declaredBeforeLaunch: false,
          ...m,
        })),
        flights: task.flights ?? { $kind: 'last' },
        timing: { kind: 'Fixed', workingTime: 600, maxLaunches: task.maxLaunches ?? null },
        group: task.group ?? null,
        score: this.scoreSpecs(task),
        scoreNormalised: this.normalisedSpecs(task),
      })),
    }
  }

  private phaseRecord(phase: FakePhase, c: FakeCompetition): Schema<'Phase'> {
    return {
      type: 'Preliminary',
      ordinal: 0,
      draw: { createdAt: '2026-10-03T01:00:00Z', status: phase.status },
      warnings: phase.warnings ?? [],
      rounds: phase.rounds.map((round, r): Schema<'Round'> => ({
        ordinal: r + 1,
        taskRounds: taskRoundsOf(round).map((taskRound, t): Schema<'TaskRound'> => ({
          ordinal: t + 1,
          state: round.state ?? 'Drawn',
          taskRef: taskRound.taskRef,
          groups: taskRound.groups.map((members, g): Schema<'Group'> => {
            const id = drawnGroupId(round, r + 1, t + 1, g + 1)
            return {
              id: { value: id },
              ordinal: g + 1,
              kind: taskRound.reflightGroups?.includes(g + 1) ? 'Reflight' : 'Draw',
              competitorRefs: members.map((value) => ({ value })),
              ...(c.dummySetting && c.dummySetting !== 'Off' && g === taskRound.groups.length - 1 && c.dummySlots
                ? { dummies: c.dummySlots }
                : {}),
              spots: (taskRound.spots?.[id] ?? []).map((s): Schema<'GroupSpot'> => ({
                competitorRef: { value: s.competitorId },
                spot: s.spot,
              })),
            }
          }),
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
  private drawPhase(c: FakeCompetition, body: CommandBody<'/draw-phase'>): Response {
    if (c.phase) return refuse('drawPhase.alreadyDrawn')
    c.dummySetting = body.dummies ?? 'Off'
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
      multi ? `Round ${round}, task-round ${index + 1} ('${at(phase.tasks, index).code}')` : `Round ${round}`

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
        const tasks = multi ? [at(phase.tasks, index)] : (c.classPhase ?? FIXED_TASK).tasks
        const task = tasks.find(
          (t) => typeof t.group?.minPerGroup === 'object' && t.group.minPerGroup.param === sizing.unboundParam,
        )
        const code = task?.code ?? at(tasks, 0).code
        return refuse(
          'drawPhase.parameterUnbound',
          400,
          `${where(index, 1)} ('${code}'): parameter '${sizing.unboundParam}' has no value.`,
        )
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
        ? only
          ? [only]
          : phase.tasks.map((t, i) => ({ ordinal: i + 1, taskRef: t.code }))
        : [undefined]
      const rounds = onlyRound !== undefined ? [onlyRound] : Array.from({ length: body.rounds }, (_, r) => r + 1)
      for (const round of rounds) {
        for (const taskRound of taskRounds) warnings.push({ code, message: message(round, taskRound) })
      }
    }
    // Effective size per task-round index k (round-major): the array entry,
    // else the scalar shorthand, else the class minimum (null plan).
    const plansByK = new Array<number[] | null>(taskRoundCount).fill(null)
    if (scalar !== null && scalar < 2) {
      return refuse('drawPhase.targetGroupSizeInvalid', 400, 'Target group size must be at least 2.')
    }
    for (let k = 0; k < taskRoundCount; k++) {
      const wanted = array !== null ? (array[k] ?? null) : scalar
      if (wanted === null) continue
      const round = multi ? Math.floor(k / tasksPerRound) + 1 : k + 1
      const t = multi ? k % tasksPerRound : 0
      const sizing = at(sizings, multi ? t : 0)
      const only = multi ? { ordinal: t + 1, taskRef: at(phase.tasks, t).code } : undefined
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
            groups.push(order.slice(i, (i += at(plan, g))))
          }
          return { taskRef: chooses ? at(body.taskRefs!, r) : at((c.classPhase ?? FIXED_TASK).tasks, 0).code, groups }
        }
        const taskRounds = phase.tasks.map((task, t) => {
          const offset = (r + t) % field.length
          const order = [...field.slice(offset), ...field.slice(0, offset)]
          const minimum = at(sizings, t).minimum
          const plan =
            plansByK[r * tasksPerRound + t] ??
            (minimum === null
              ? pairPlan(order.length)
              : evenSizes(order.length, Math.max(1, Math.floor(order.length / minimum))))
          const groups: string[][] = []
          for (let i = 0, g = 0; i < order.length && g < plan.length; g++) {
            groups.push(order.slice(i, (i += at(plan, g))))
          }
          return { taskRef: task.code, groups }
        })
        const first = at(taskRounds, 0)
        return { taskRef: first.taskRef, groups: first.groups, taskRounds }
      }),
    }
    return warnings.length
      ? okWarned('/draw-phase', { value: c.id }, warnings)
      : ok('POST /draw-phase', { value: c.id })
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
  private groupSizingFor(
    c: FakeCompetition,
    tasks: FakeTask[],
  ): {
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
      const bound = [...(c.parameterBindings ?? [])].reverse().find((b) => b.parameterName === name)?.boundValue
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

  private roster(c: FakeCompetition): Schema<'CompetitionRosterView'> {
    return {
      competitionRef: { value: c.id },
      entries: [...c.competitors!]
        .sort((a, b) => a.number - b.number)
        .map((k): Schema<'CompetitionRosterEntry'> => ({
          competitorRef: { value: k.id },
          competitorNumber: k.number,
          name: this.people.find((p) => p.id === k.personId)?.name ?? `competitor #${k.number}`,
          withdrawn: k.withdrawnAt !== null,
        })),
    }
  }

  private personSummary(p: FakePerson): Schema<'PersonSummary'> {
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

  private findPeople(query: Query<'/people'>): Response {
    if (query.Email) {
      return ok(
        'GET /people',
        this.people.filter((p) => p.email === query.Email).map((p) => this.personSummary(p)),
      )
    }
    if (query.Name) {
      const name = query.Name.toLowerCase()
      return ok(
        'GET /people',
        this.people.filter((p) => p.name.toLowerCase().includes(name)).map((p) => this.personSummary(p)),
      )
    }
    return refuse('findPeople.noCriteria', 400, 'Provide an email or a name.')
  }

  private getPerson(id: string): Response {
    const person = this.people.find((p) => p.id === id)
    return person
      ? ok('GET /person', {
          id: { value: person.id },
          name: person.name,
          contact: { email: person.email },
          roles: person.roles,
          identities: person.identities ?? [],
        })
      : refuse('person.notFound', 404)
  }

  // The pairwise meeting counts for the drawn phase, as /draw-matrix gives
  // them: one entry per unordered pair that shares a group, with the summary
  // figures derived from the same counts, plus the per-task-round groups the
  // counts come from (a task-round dimension the review partitions by task).
  private drawMatrix(c: FakeCompetition): Schema<'DrawMatrixView'> {
    const field = [...(c.competitors ?? [])].sort((a, b) => a.number - b.number)
    const counts = new Map<string, number>()
    const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
    const groups: Schema<'DrawMatrixGroupView'>[] = []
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
          for (const [i, a] of group.entries()) {
            for (const b of group.slice(i + 1)) {
              const k = key(a, b)
              counts.set(k, (counts.get(k) ?? 0) + 1)
            }
          }
        })
      })
    })
    const ids = field.map((k) => k.id)
    const pairCounts: number[] = []
    for (const [i, a] of ids.entries()) {
      for (const b of ids.slice(i + 1)) {
        pairCounts.push(counts.get(key(a, b)) ?? 0)
      }
    }
    const minMeetings = pairCounts.length > 0 ? Math.min(...pairCounts) : 0
    const maxMeetings = pairCounts.length > 0 ? Math.max(...pairCounts) : 0
    const meanMeetings = pairCounts.length > 0 ? pairCounts.reduce((a, b) => a + b, 0) / pairCounts.length : 0
    const meanAbsoluteDeviation =
      pairCounts.length > 0 ? pairCounts.reduce((sum, n) => sum + Math.abs(n - meanMeetings), 0) / pairCounts.length : 0
    const distribution = Array.from(
      { length: maxMeetings + 1 },
      (_, meetings): Schema<'DrawMatrixDistributionEntry'> => ({
        meetings,
        count: pairCounts.filter((n) => n === meetings).length,
      }),
    )
    return {
      competitionRef: { value: c.id },
      phaseOrdinal: null,
      fromRound: null,
      toRound: null,
      pilots: field.map((k): Schema<'DrawMatrixPilotView'> => ({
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

  /** The engine's pairwise counts for the live draw, as /competition emits them (the same counts /draw-matrix reports). */
  private pairwise(c: FakeCompetition): Schema<'PairwiseCoOccurrenceEntry'>[] {
    return c.phase ? this.drawMatrix(c).entries : []
  }

  private createCompetition(body: CommandBody<'/create-competition'>): Response {
    if (!body.name?.trim()) {
      return refuse('competition.name.blank', 400, 'Name must not be blank.')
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
    return ok('POST /create-competition', { value: id })
  }

  private registerPerson(body: CommandBody<'/register-person'>): Response {
    if (this.people.some((p) => p.email === body.contact.email)) {
      return refuse('eventStore.uniqueConstraintViolation', 409, 'SQLite Error 19: UNIQUE…')
    }
    const id = this.id('p')
    this.people.push({ id, name: body.name, email: body.contact.email, roles: [] })
    return ok('POST /register-person', { value: id })
  }

  private bindIdentity(body: CommandBody<'/bind-identity'>): Response {
    const person = this.people.find((p) => p.id === idOf(body.personRef))
    if (!person) return refuse('person.notFound', 404)
    const link = { provider: body.provider.toLowerCase(), subject: body.subject }
    const holds = (p: FakePerson) =>
      (p.identities ?? []).some((i) => i.provider === link.provider && i.subject === link.subject)
    if (holds(person)) return refuse('person.identityAlreadyLinked')
    if (this.people.some(holds)) return refuse('eventStore.uniqueConstraintViolation', 409, 'SQLite Error 19: UNIQUE…')
    person.identities = [...(person.identities ?? []), link]
    return ok('POST /bind-identity', { value: person.id })
  }

  private registerCompetitor(c: FakeCompetition, body: CommandBody<'/register-competitor'>): Response {
    const personId = idOf(body.personId)
    if (c.phase?.status === 'accepted') {
      return refuse('competition.field.frozen', 400, 'The field is frozen.')
    }
    if (c.competitors!.some((k) => k.personId === personId)) {
      return refuse('competition.competitor.alreadyRegistered', 400)
    }
    const competitor = {
      id: this.id('k'),
      personId,
      number: c.competitors!.length + 1,
      withdrawnAt: null,
    }
    c.competitors!.push(competitor)
    return ok('POST /register-competitor', { value: competitor.id })
  }

  // Pilot groups (pilot-groups.md WI-1): the engine's order of checks and
  // codes. Commands are organiser-only; reads only need a sign-in. A group
  // belongs to one organiser: the list is filtered by the caller, and any
  // other group is refused as auth.forbidden.

  private myPilotGroups(): Schema<'PilotGroupSummary'>[] {
    return this.pilotGroups
      .filter((g) => !g.deleted && g.ownerId === this.me.id)
      .map((g) => ({
        id: { value: g.id },
        owner: { value: g.ownerId },
        name: g.name,
        members: g.memberIds.map((value) => ({ value })),
      }))
  }

  private getPilotGroup(id: string): Response {
    const g = this.pilotGroups.find((group) => group.id === id)
    if (!g || g.deleted) return refuse('pilotGroup.notFound', 404)
    if (g.ownerId !== this.me.id) return refuse('auth.forbidden', 403, 'This pilot group belongs to another organiser.')
    return ok('GET /pilot-group', {
      id: { value: g.id },
      owner: { value: g.ownerId },
      name: g.name,
      members: g.memberIds.map((personId) => ({
        personRef: { value: personId },
        name: this.people.find((p) => p.id === personId)?.name ?? personId,
      })),
    })
  }

  private createPilotGroup(body: CommandBody<'/create-pilot-group'>): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (!body.name?.trim()) return refuse('pilotGroup.name.blank')
    const members = body.members.map(idOf)
    if (members.some((personId) => !this.people.some((p) => p.id === personId))) {
      return refuse('pilotGroup.unknownPerson')
    }
    if (this.myPilotGroups().some((g) => g.name === body.name)) return refuse('pilotGroup.nameTaken', 409)
    if (new Set(members).size !== members.length) return refuse('pilotGroup.members.duplicate')
    const id = this.id('pg')
    this.pilotGroups.push({ id, ownerId: this.me.id, name: body.name, memberIds: members })
    return ok('POST /create-pilot-group', { value: id })
  }

  /** An instance command: organisers only, then found, then the caller's, then not deleted. */
  private withPilotGroup(
    id: string,
    then: (g: FakePilotGroup) => Response,
    deletedCode = 'pilotGroup.deleted',
  ): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    const g = this.pilotGroups.find((group) => group.id === id)
    if (!g) return refuse('pilotGroup.notFound', 404)
    if (g.ownerId !== this.me.id) return refuse('auth.forbidden', 403, 'This pilot group belongs to another organiser.')
    if (g.deleted) return refuse(deletedCode)
    return then(g)
  }

  // Protection groups (protection-groups.md WI-5): the
  // engine's exact request shapes and refusal codes, in the engine's gate
  // order. Defining has no phase gate; membership edits freeze while any
  // live phase exists (drawn or accepted) and reopen when a rejection
  // removes the phase.

  /** Organiser-only commands, as the engine's OrganiserPolicy requires (CommandPolicyTable.cs). */
  private organiserOnly(): Response | null {
    return this.me.roles.includes('Organiser') ? null : refuse('auth.forbidden', 403)
  }

  private defineProtectionGroup(c: FakeCompetition, body: CommandBody<'/define-protection-group'>): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (!body.name?.trim()) return refuse('defineProtectionGroup.nameBlank')
    if ((c.protectionGroups ?? []).some((g) => g.name.toLowerCase() === body.name.toLowerCase())) {
      return refuse('defineProtectionGroup.nameTaken')
    }
    const group = { id: { value: this.id('pg') }, name: body.name }
    c.protectionGroups = [...(c.protectionGroups ?? []), group]
    return ok('POST /define-protection-group', group.id)
  }

  private addProtectionGroupMember(c: FakeCompetition, body: CommandBody<'/add-protection-group-member'>): Response {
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
    return ok('POST /add-protection-group-member', { value: c.id })
  }

  private removeProtectionGroupMember(
    c: FakeCompetition,
    body: CommandBody<'/remove-protection-group-member'>,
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
    return ok('POST /remove-protection-group-member', { value: c.id })
  }

  // Scoring teams (scoring-teams.md WI-5): the engine's
  // exact request shapes and refusal codes, in the engine's decide order —
  // withdrawn is checked before existing membership. Uniqueness is within
  // the team kind only, so a protection group may share a name. A same-team
  // assign re-assigns and flips `contributes`; only a different team is
  // `competitorAlreadyAssigned`.

  private defineScoringTeam(c: FakeCompetition, body: CommandBody<'/define-scoring-team'>): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (!body.name?.trim()) return refuse('defineScoringTeam.nameBlank')
    if ((c.scoringTeams ?? []).some((t) => t.name.toLowerCase() === body.name.toLowerCase())) {
      return refuse('defineScoringTeam.nameTaken')
    }
    const team = { id: { value: this.id('st') }, name: body.name }
    c.scoringTeams = [...(c.scoringTeams ?? []), team]
    return ok('POST /define-scoring-team', team.id)
  }

  private assignScoringTeamMembership(
    c: FakeCompetition,
    body: CommandBody<'/assign-scoring-team-membership'>,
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
    return ok('POST /assign-scoring-team-membership', { value: c.id })
  }

  private clearScoringTeamMembership(
    c: FakeCompetition,
    body: CommandBody<'/clear-scoring-team-membership'>,
  ): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (!(c.scoringTeamMemberships ?? []).some((m) => m.competitorRef.value === body.competitorRef.value)) {
      return refuse('clearTeamMembership.membershipNotFound')
    }
    c.scoringTeamMemberships = (c.scoringTeamMemberships ?? []).filter(
      (m) => m.competitorRef.value !== body.competitorRef.value,
    )
    return ok('POST /clear-scoring-team-membership', { value: c.id })
  }

  // The team protection link (team-protection-link.md
  // WI-5): the engine's decide order — freeze first (even for an unknown
  // team id), then the team, then its live members. The group is found by the
  // stored link only; the derived name is cosmetic and never adopted. Live
  // members are appended one by one in competitor-number order, and nobody is
  // ever removed. A no-op still reports the same advisories, because they
  // describe the team's state, not the press's delta.
  private protectScoringTeam(c: FakeCompetition, body: CommandBody<'/protect-scoring-team'>): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (c.phase) return refuse('protectScoringTeam.drawExists')
    const team = (c.scoringTeams ?? []).find((t) => t.id.value === idOf(body.teamRef))
    if (!team) return refuse('protectScoringTeam.teamNotFound')
    const memberships = (c.scoringTeamMemberships ?? []).filter((m) => m.teamRef.value === team.id.value)
    const competitorOf = (id: string) => c.competitors!.find((k) => k.id === id)
    const live = memberships
      .map((m) => competitorOf(idOf(m.competitorRef)))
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
        ...missing.map((k): Schema<'ProtectionGroupMembership'> => ({
          competitorRef: { value: k.id },
          groupRef: group.id,
        })),
      ]
    }

    const warnings =
      c.protectWarnings ??
      memberships
        .map((m) => competitorOf(idOf(m.competitorRef)))
        .filter((k): k is FakeCompetitor => k !== undefined && k.withdrawnAt !== null)
        .filter((k) => !inGroup.has(k.id))
        .sort((a, b) => a.number - b.number)
        .map((k): Schema<'Advisory'> => ({
          code: 'protectScoringTeam.memberSkippedWithdrawn',
          message: `Competitor #${k.number} has withdrawn, so was not kept apart.`,
          subjects: [{ kind: 'competitor', id: k.id }],
        }))
    // `value` is a ProtectionGroupId, so the envelope nests the id exactly as
    // the bare response does — `{ value: { value }, warnings }`.
    return warnings.length > 0
      ? okWarned('/protect-scoring-team', group.id, warnings)
      : ok('POST /protect-scoring-team', group.id)
  }

  private configureTeamClassification(
    c: FakeCompetition,
    body: CommandBody<'/configure-team-classification'>,
  ): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (!body.by?.trim()) return refuse('configureTeamClassification.byBlank')
    c.teamClassification = { enabled: body.enabled, method: 'bestThreeScoreSum' }
    return ok('POST /configure-team-classification', { value: c.id })
  }

  private bindParameter(c: FakeCompetition, body: CommandBody<'/bind-parameter'>): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (!body.by?.trim()) return refuse('competition.parameter.byRequired')
    const param = (c.parameters ?? []).find((p) => p.name === body.parameterName)
    if (!param) return refuse('competition.parameter.notDeclared')
    if ((param.boundAt ?? 'CompetitionSetup') === 'CompetitionSetup' && c.phase?.status === 'accepted') {
      return refuse('competition.parameter.frozen')
    }
    // A round-scoped bind: the round must exist, be a PerRound parameter, and still be Drawn.
    if (body.roundOrdinal != null) {
      if (param.boundAt !== 'PerRound') return refuse('competition.parameter.roundScopeNotPermitted')
      const round = c.phase?.rounds[body.roundOrdinal - 1]
      if (!round) return refuse('competition.parameter.roundNotFound')
      if ((round.state ?? 'Drawn') !== 'Drawn') return refuse('competition.parameter.roundFrozen')
    }
    c.parameterBindings = [
      ...(c.parameterBindings ?? []),
      {
        parameterName: body.parameterName,
        boundValue: body.value,
        by: body.by,
        ...(body.roundOrdinal != null ? { phaseOrdinal: body.phaseOrdinal, roundOrdinal: body.roundOrdinal } : {}),
      },
    ]
    return ok('POST /bind-parameter', { value: c.id })
  }

  private declareInstruments(c: FakeCompetition, body: CommandBody<'/declare-instruments'>): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (c.declareRefusal) return refuse(c.declareRefusal)
    if (!body.by?.trim()) return refuse('competition.instruments.byRequired')
    if (c.declaredInstruments !== undefined) {
      return refuse('declareInstruments.alreadyDeclared')
    }
    c.declaredInstruments = body.instruments
    return ok('POST /declare-instruments', { value: c.id })
  }

  private correctInstruments(c: FakeCompetition, body: CommandBody<'/correct-instrument-declaration'>): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (c.declareRefusal) return refuse(c.declareRefusal)
    if (c.declaredInstruments === undefined) {
      return refuse('correctInstrumentDeclaration.notDeclared')
    }
    if (!body.reason?.trim()) return refuse('correctInstrumentDeclaration.reasonRequired')
    if (!body.by?.trim()) return refuse('competition.instruments.byRequired')
    c.declaredInstruments = body.instruments
    return ok('POST /correct-instrument-declaration', { value: c.id })
  }

  // The declaration freezes what the standings say now, as the engine's
  // FinaliseCompetitionHandler maps the scored result into DeclaredResults.
  private finalise(c: FakeCompetition, body: CommandBody<'/finalise-competition'>): Response {
    if (c.finaliseRefusal) return refuse(c.finaliseRefusal)
    if (!body.by?.trim()) return refuse('finalise.byRequired')
    const finalisations = c.finalisations ?? []
    const last = finalisations
      .filter((f) => f.scope === 'Competition')
      .reduce<Schema<'Finalisation'> | undefined>(
        (latest, f) => (!latest || Date.parse(f.at) > Date.parse(latest.at) ? f : latest),
        undefined,
      )
    // As the engine does (Competition.cs:2743-2758): a second declaration needs
    // a tie-break outcome strictly newer than the last one (close-re-finalise.md WI-2).
    const newerOutcome =
      last !== undefined && (c.tieBreakOutcomes ?? []).some((outcome) => Date.parse(outcome.at) > Date.parse(last.at))
    if (last && !newerOutcome) return refuse('finalise.alreadyFinalised')
    // As the engine does (finalise-below-minimum): a non-blank reason is the override
    // for a minimum unmet; with nothing unmet a reason is itself refused.
    const reason = body.belowMinimumReason?.trim() ?? ''
    let unmetMinima: Schema<'UnmetMinimum'>[] = []
    if (c.finaliseNeedsMoreRounds) {
      unmetMinima = [{ phaseOrdinal: 0, minimum: 'MinRounds', required: 4, achieved: c.finaliseRoundsFlown ?? 3 }]
      if (!reason || (c.finaliseRoundsFlown ?? 3) === 0) {
        return refuse(
          'finalise.notEnoughRounds',
          400,
          `Phase 0: ${c.finaliseRoundsFlown ?? 3} round(s) flown to a result, but the class requires 4.`,
        )
      }
    } else if (c.finaliseRequiresComplete && (c.phase?.rounds ?? []).some((r) => r.state !== 'Complete')) {
      return refuse('finalise.notEnoughRounds', 400, 'Phase 0: 0 round(s) flown to a result, but the class requires 4.')
    } else if (reason) {
      return refuse('finalise.reasonNotNeeded', 400, 'Every class minimum was met, so no reason is needed.')
    }
    c.finalisations = [
      ...finalisations,
      {
        scope: 'Competition',
        revision: finalisations.filter((f) => f.scope === 'Competition').length + 1,
        by: body.by,
        at: new Date().toISOString(),
        ...(unmetMinima.length > 0 ? { belowMinimumReason: reason, unmetMinima } : {}),
        declaredResults: (c.standings ?? []).map((s): Schema<'DeclaredResult'> => ({
          competitorRef: { value: s.competitorId },
          aggregate: s.score,
          placing: s.placing ?? 0,
          promoted: false,
        })),
      },
    ]
    return ok('POST /finalise-competition', { value: c.id })
  }

  private completeRound(c: FakeCompetition, body: CommandBody<'/complete-task-round'>): Response {
    const round = c.phase?.rounds[body.roundOrdinal - 1]
    if (!round) return refuse('completeTaskRound.taskRoundNotFound', 404)
    if (round.state === 'Complete') return refuse('completeTaskRound.alreadyComplete')
    if (round.state === 'Annulled') return refuse('completeTaskRound.annulled')
    round.state = 'Complete'
    return ok('POST /complete-task-round', { value: c.id })
  }

  // ---- Reflights (reflights.md) -------------------------------------------------
  // The engine's checks in its order (Competition.cs AppendReflightGroup,
  // AssignGroupSpots, RecordReflightRuling). Whether a reflight is permitted at
  // all is the class's rule; the fake takes any group the test drew.

  private appendReflightGroup(c: FakeCompetition, body: CommandBody<'/append-reflight-group'>): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    const stored = c.phase?.rounds[body.roundOrdinal - 1]
    const taskRound = stored && taskRoundsOf(stored)[body.taskRoundOrdinal - 1]
    if (!stored || !taskRound) return refuse('appendReflightGroup.taskRoundNotFound')
    if (stored.state === 'Annulled') return refuse('appendReflightGroup.taskRoundAnnulled')
    if (!body.reason?.trim()) return refuse('appendReflightGroup.reasonRequired')
    const members = body.members.map(idOf)
    if (members.length === 0) return refuse('appendReflightGroup.membersEmpty')
    if (new Set(members).size !== members.length) return refuse('appendReflightGroup.memberDuplicated')
    for (const id of members) {
      const competitor = c.competitors!.find((k) => k.id === id)
      if (!competitor) return refuse('appendReflightGroup.memberNotRegistered')
      if (competitor.withdrawnAt) return refuse('appendReflightGroup.memberWithdrawn')
    }
    taskRound.groups.push(members)
    taskRound.reflightGroups = [...(taskRound.reflightGroups ?? []), taskRound.groups.length]
    const id = drawnGroupId(stored, body.roundOrdinal, body.taskRoundOrdinal, taskRound.groups.length)
    return ok('POST /append-reflight-group', { value: id })
  }

  private assignGroupSpots(c: FakeCompetition, body: CommandBody<'/assign-group-spots'>): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    const stored = c.phase?.rounds[body.roundOrdinal - 1]
    const taskRound = stored && taskRoundsOf(stored)[body.taskRoundOrdinal - 1]
    if (!stored || !taskRound) return refuse('assignSpots.taskRoundNotFound')
    if (stored.state === 'Annulled') return refuse('assignSpots.taskRoundAnnulled')
    const id = idOf(body.groupRef)
    const index = taskRound.groups.findIndex(
      (_, g) => drawnGroupId(stored, body.roundOrdinal, body.taskRoundOrdinal, g + 1) === id,
    )
    if (index < 0) return refuse('assignSpots.groupNotFound')
    if (body.spots.length === 0) return refuse('assignSpots.assignmentsEmpty')
    const members = taskRound.groups[index]!
    const spots = body.spots.map((s) => ({ competitorId: idOf(s.competitorRef), spot: s.spot }))
    const competitors = new Set<string>()
    const numbers = new Set<number>()
    for (const { competitorId, spot } of spots) {
      if (!members.includes(competitorId)) return refuse('assignSpots.competitorNotInGroup')
      if (competitors.has(competitorId)) return refuse('assignSpots.competitorRepeated')
      if (numbers.has(spot)) return refuse('assignSpots.spotDuplicated')
      if (!Number.isInteger(spot) || spot < 1 || spot > members.length) return refuse('assignSpots.spotInvalid')
      competitors.add(competitorId)
      numbers.add(spot)
    }
    taskRound.spots = { ...taskRound.spots, [id]: spots }
    return ok('POST /assign-group-spots', { value: id })
  }

  private recordReflightRuling(c: FakeCompetition, body: CommandBody<'/record-reflight-ruling'>): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    const stored = c.phase?.rounds[body.roundOrdinal - 1]
    const taskRound = stored && taskRoundsOf(stored)[body.taskRoundOrdinal - 1]
    if (!stored || !taskRound) return refuse('recordReflightRuling.taskRoundNotFound')
    if (stored.state === 'Annulled') return refuse('recordReflightRuling.taskRoundAnnulled')
    const competitorId = idOf(body.competitorRef)
    if (!c.competitors!.some((k) => k.id === competitorId)) return refuse('recordReflightRuling.competitorNotFound')
    if (body.selection !== 'Replacement' && body.selection !== 'BetterOf') {
      return refuse('recordReflightRuling.selectionNotAResolution')
    }
    const taskRoundRef = `${body.roundOrdinal}.${body.taskRoundOrdinal}`
    c.reflightRulings = [
      ...(c.reflightRulings ?? []),
      { taskRound: taskRoundRef, competitorId, selection: body.selection, reason: body.reason, by: body.by },
    ]
    return ok('POST /record-reflight-ruling', { value: c.id })
  }

  // ---- Rulings (organiser-day-board.md) ----------------------------------------
  // The engine's checks in its order (Competition.cs AnnulTaskRound,
  // ReopenTaskRound, RecordPenalty, RecordTieBreakOutcome; Entry.cs AnnulEntry,
  // RecordPenalty). What a ruling does to the scores is the test's to supply.

  private reopenRound(c: FakeCompetition, body: CommandBody<'/reopen-task-round'>): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    const round = c.phase?.rounds[body.roundOrdinal - 1]
    if (!round) return refuse('reopenTaskRound.taskRoundNotFound')
    if (round.state !== 'Complete' && round.state !== 'Annulled') return refuse('reopenTaskRound.notClosed')
    if (!body.reason?.trim()) return refuse('reopenTaskRound.reasonRequired')
    round.state = 'Drawn'
    return ok('POST /reopen-task-round', { value: c.id })
  }

  private annulRound(c: FakeCompetition, body: CommandBody<'/annul-task-round'>): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    const round = c.phase?.rounds[body.roundOrdinal - 1]
    if (!round) return refuse('annulTaskRound.taskRoundNotFound')
    if (round.state === 'Annulled') return refuse('annulTaskRound.alreadyAnnulled')
    if (!body.reason?.trim()) return refuse('annulTaskRound.reasonRequired')
    round.state = 'Annulled'
    return ok('POST /annul-task-round', { value: c.id })
  }

  private annulEntry(body: CommandBody<'/annul-entry'>): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    const entry = this.competitions.flatMap((c) => c.entries!).find((e) => e.id === idOf(body.entryRef))
    if (!entry) return refuse('entry.notFound', 404)
    if (!body.reason?.trim()) return refuse('annulEntry.reasonRequired')
    if (!body.by?.trim()) return refuse('annulEntry.byRequired')
    entry.annulled = true
    entry.annulment = { reason: body.reason, by: body.by }
    return ok('POST /annul-entry', { value: entry.id })
  }

  private penaltyDefinition(c: FakeCompetition, infractionType: string) {
    return (c.classPhase?.penalties ?? []).find((d) => d.infractionType === infractionType)
  }

  private recordEntryPenalty(body: CommandBody<'/record-entry-penalty'>): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    const c = this.competitions.find((k) => k.entries!.some((e) => e.id === idOf(body.entryRef)))
    const entry = c?.entries!.find((e) => e.id === idOf(body.entryRef))
    if (!c || !entry) return refuse('entry.notFound', 404)
    if (entry.annulled) return refuse('entry.annulled')
    if (body.scope !== 'Flight' && body.scope !== 'Entry') return refuse('recordPenalty.wrongScope')
    const definition = this.penaltyDefinition(c, body.infractionType)
    if (!definition) return refuse('recordPenalty.infractionTypeNotDeclared')
    if (definition.permittedScopes && !definition.permittedScopes.includes(body.scope)) {
      return refuse('recordPenalty.scopeNotAllowed')
    }
    if (body.by !== null && !body.by.trim()) return refuse('recordPenalty.byBlank')
    entry.penalties = [
      ...(entry.penalties ?? []),
      { infractionType: body.infractionType, scope: body.scope, by: body.by ?? undefined },
    ]
    return ok('POST /record-entry-penalty', { value: entry.id })
  }

  private recordCompetitionPenalty(c: FakeCompetition, body: CommandBody<'/record-competition-penalty'>): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (body.scope !== 'TaskRound' && body.scope !== 'Competition') return refuse('recordPenalty.wrongScope')
    if (!c.competitors!.some((k) => k.id === idOf(body.competitorRef))) {
      return refuse('recordPenalty.competitorNotFound')
    }
    const definition = this.penaltyDefinition(c, body.infractionType)
    if (!definition) return refuse('recordPenalty.infractionTypeNotDeclared')
    if (definition.permittedScopes && !definition.permittedScopes.includes(body.scope)) {
      return refuse('recordPenalty.scopeNotAllowed')
    }
    const zeroes = definition.effects.some(
      (e) => e.effect === 'ZeroFlight' || e.effect === 'ZeroRound' || e.effect === 'ZeroTask',
    )
    if (zeroes && !body.taskRound) return refuse('recordPenalty.zeroEffectRequiresTaskRound')
    if (body.by !== null && !body.by.trim()) return refuse('recordPenalty.byBlank')
    c.penalties = [
      ...(c.penalties ?? []),
      {
        infractionType: body.infractionType,
        scope: body.scope,
        by: body.by,
        competitorRef: body.competitorRef,
        taskRound: body.taskRound,
      },
    ]
    return ok('POST /record-competition-penalty', { value: c.id })
  }

  /** The engine's refusals for a discretionary ruling (Competition.cs ValidateDiscretionary), in its order. */
  private recordDiscretionaryPenalty(c: FakeCompetition, body: CommandBody<'/record-discretionary-penalty'>): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (!c.competitors!.some((k) => k.id === idOf(body.competitorRef))) {
      return refuse('recordPenalty.competitorNotFound')
    }
    const { effect, points } = body.effect
    if (effect === 'ZeroFlight') return refuse('recordDiscretionaryPenalty.zeroFlightRefused')
    if (effect === 'DeductPoints') {
      if (points === null || points === undefined) return refuse('recordDiscretionaryPenalty.amountRequired')
      if (points <= 0) return refuse('recordDiscretionaryPenalty.amountNotPositive')
    } else if (points !== null && points !== undefined) {
      return refuse('recordDiscretionaryPenalty.amountForbidden')
    }
    if ((effect === 'ZeroRound' || effect === 'ZeroTask') && !body.taskRound) {
      return refuse('recordDiscretionaryPenalty.zeroEffectRequiresTaskRound')
    }
    if (!body.reason.trim()) return refuse('recordDiscretionaryPenalty.reasonRequired')
    if (body.by !== null && !body.by.trim()) return refuse('recordPenalty.byBlank')
    c.penalties = [
      ...(c.penalties ?? []),
      {
        scope: body.taskRound ? 'TaskRound' : 'Competition',
        discretionary: body.effect,
        reason: body.reason,
        by: body.by,
        competitorRef: body.competitorRef,
        taskRound: body.taskRound,
      },
    ]
    return ok('POST /record-discretionary-penalty', { value: c.id })
  }

  /** The penalty list: the competition's own, then each entry's, labelled as the event log labels people. */
  private competitionPenalties(c: FakeCompetition): Schema<'CompetitionPenaltyView'>[] {
    const roster = this.roster(c).entries
    const label = (competitorId: string | null | undefined) => {
      const found = roster.find((e) => e.competitorRef.value === competitorId)
      return found ? `${found.name} (#${found.competitorNumber})` : null
    }
    const rows: Schema<'CompetitionPenaltyView'>[] = (c.penalties ?? []).map((p) => ({
      competitorRef: { value: p.competitorRef?.value },
      taskRound: p.taskRound ?? null,
      competitor: label(p.competitorRef?.value) ?? '',
      scope: p.scope,
      flightSequence: null,
      infractionType: p.infractionType ?? null,
      effect: p.discretionary?.effect ?? null,
      amount: p.discretionary?.points ?? null,
      reason: p.reason ?? null,
      by: p.by ?? null,
    }))
    for (const entry of c.entries!) {
      for (const p of entry.penalties ?? []) {
        rows.push({
          competitorRef: { value: entry.competitorId },
          taskRound: { phaseOrdinal: 0, roundOrdinal: entry.round, taskRoundOrdinal: entry.taskRound ?? 1 },
          competitor: label(entry.competitorId) ?? '',
          scope: p.scope,
          flightSequence: null,
          infractionType: p.infractionType,
          effect: null,
          amount: null,
          reason: null,
          by: p.by ?? null,
        })
      }
    }
    return rows
  }

  private recordTieBreakOutcome(c: FakeCompetition, body: CommandBody<'/record-tie-break-outcome'>): Response {
    const forbidden = this.organiserOnly()
    if (forbidden) return forbidden
    if (body.phaseOrdinal !== 0 || !c.phase) return refuse('recordTieBreakOutcome.phaseNotFound')
    const ids = body.placings.map((p) => idOf(p.competitorRef))
    if (ids.some((id) => !c.competitors!.some((k) => k.id === id))) {
      return refuse('recordTieBreakOutcome.competitorNotFound')
    }
    // D1's shape: everyone once, places dense from 1 with skip-ahead after a tie.
    const places = body.placings.map((p) => p.placeInGroup).sort((a, b) => a - b)
    const dense = places.every((place, index) => place === index + 1 || place === places[index - 1])
    if (ids.length < 2 || new Set(ids).size !== ids.length || places[0] !== 1 || !dense) {
      return refuse('recordTieBreakOutcome.placingsMalformed')
    }
    if (!body.reason?.trim()) return refuse('recordTieBreakOutcome.reasonRequired')
    if (body.by !== null && body.by !== undefined && !body.by.trim()) return refuse('recordTieBreakOutcome.byBlank')
    c.tieBreakOutcomes = [
      ...(c.tieBreakOutcomes ?? []),
      {
        phaseOrdinal: body.phaseOrdinal,
        directive: body.directive,
        placings: body.placings,
        reason: body.reason,
        by: body.by,
        at: new Date().toISOString(),
      },
    ]
    c.pendingTies = (c.pendingTies ?? []).filter((tie) => !tie.competitorIds.every((id) => ids.includes(id)))
    return ok('POST /record-tie-break-outcome', { value: c.id })
  }
}

/** A refusal as the engine sends it: problem details titled with its stable code. */
function refuse(code: string, status = 400, detail?: string): Response {
  const problem: Schema<'ProblemDetails'> = { title: code, status, detail }
  return json(problem, status)
}

/** Every task-round's draw: the stored list, or the single task-round a single-task fixture carries. */
function taskRoundsOf(round: FakeRound): FakeTaskRound[] {
  return round.taskRounds ?? [round]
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
