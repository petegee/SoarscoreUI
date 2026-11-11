// Penalties for the detailed view, read off the competition's event log: the
// only read that names Entry/Flight-scoped penalties (they live on entry
// streams, and no entry read projects them). Aggregate penalties ride the
// competition stream with their competitor and task-round. Display only:
// nothing here derives a score (law 3; the lint rule in eslint.config.js
// holds this folder to it).

import type { Schema } from '../api/client'
import { effectText, penaltyName } from '../common/penalties'

type EventLog = Schema<'CompetitionEventLogView'>
type PenaltyDefinition = Schema<'PenaltyDefinition'>

export interface LoggedPenalty {
  competitorId: string
  phaseOrdinal: number
  roundOrdinal: number
  taskRoundOrdinal: number
  /** False for a Competition-scoped penalty, which names no task-round. */
  atRound: boolean
  /** Null for a discretionary penalty, which the class doesn't declare. */
  infractionType: string | null
  /** The Contest Director's chosen effect on a discretionary penalty (discretionary-penalties.md WI-4). */
  discretionary: { effect: Schema<'PenaltyEffect'>; points: number | null } | null
  reason: string | null
  scope: string
  by: string | null
}

/**
 * Every recorded penalty placed at its competitor and round: entry-stream
 * penalties take the stream's entry, competition-stream ones name their own.
 * An unplaceable recording is left out rather than guessed at.
 */
export function logPenalties(log: EventLog | undefined): LoggedPenalty[] {
  const out: LoggedPenalty[] = []
  for (const stream of log?.streams ?? []) {
    const opened = streamOpened(stream)
    for (const event of stream.events) {
      if (event.name !== 'penaltyRecorded') continue
      const penalty = penaltyBody(event.payload)
      if (!penalty) continue
      const competitor = str(nestedField(penalty, 'competitorRef', 'value')) ?? opened?.competitor ?? null
      const at = taskCoordinate(penalty) ?? opened?.at ?? null
      const infraction = str(penalty['infractionType'])
      const discretionary = discretionaryOf(penalty['discretionary'])
      if (competitor === null || (infraction === null && discretionary === null)) continue
      out.push({
        competitorId: competitor,
        phaseOrdinal: at?.phaseOrdinal ?? 0,
        roundOrdinal: at?.roundOrdinal ?? 0,
        taskRoundOrdinal: at?.taskRoundOrdinal ?? 0,
        atRound: at !== null,
        infractionType: infraction,
        discretionary,
        reason: str(penalty['reason']),
        scope: str(penalty['scope']) ?? '',
        by: str(penalty['by']),
      })
    }
  }
  return out
}

interface StreamOpening {
  competitor: string
  at: { phaseOrdinal: number; roundOrdinal: number; taskRoundOrdinal: number }
}

/** An entry stream's entry: who opened it, and for which task-round. */
function streamOpened(stream: EventLog['streams'][number]): StreamOpening | null {
  for (const event of stream.events) {
    if (event.name !== 'entryOpened') continue
    const opened = obj(event.payload)
    const competitor = str(nestedField(opened, 'competitorRef', 'value'))
    const at = flatCoordinate(opened)
    if (competitor !== null && at !== null) return { competitor, at }
  }
  return null
}

function penaltyBody(payload: unknown): Record<string, unknown> | null {
  const event = obj(payload)
  if (!event) return null
  return obj(event['penalty']) ?? event
}

function nestedField(penalty: Record<string, unknown> | null, key: string, field: string): unknown {
  if (!penalty) return null
  return obj(penalty[key])?.[field] ?? null
}

function taskCoordinate(penalty: Record<string, unknown> | null): StreamOpening['at'] | null {
  return flatCoordinate(obj(penalty?.['taskRound']))
}

/** Ordinals as the engine writes them flat: a penalty's task-round, or an entry opening. */
function flatCoordinate(source: Record<string, unknown> | null): StreamOpening['at'] | null {
  if (!source) return null
  const phaseOrdinal = source['phaseOrdinal']
  const roundOrdinal = source['roundOrdinal']
  const taskRoundOrdinal = source['taskRoundOrdinal']
  if (typeof phaseOrdinal !== 'number' || typeof roundOrdinal !== 'number' || typeof taskRoundOrdinal !== 'number') {
    return null
  }
  return { phaseOrdinal, roundOrdinal, taskRoundOrdinal }
}

const EFFECTS: readonly string[] = ['DeductPoints', 'ZeroFlight', 'ZeroRound', 'ZeroTask', 'Disqualify']

/** A discretionary effect from an event payload, where the engine writes decimals as JSON strings. */
function discretionaryOf(value: unknown): LoggedPenalty['discretionary'] {
  const spec = obj(value)
  const effect = str(spec?.['effect'])
  if (!spec || effect === null || !EFFECTS.includes(effect)) return null
  const raw = spec['points']
  const points = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : null
  return {
    effect: effect as Schema<'PenaltyEffect'>,
    points: points !== null && Number.isFinite(points) ? points : null,
  }
}

function obj(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null
}

function str(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

/**
 * A penalty as people read it: "Unsafe flying (−30)", or its name alone where the class says no more.
 * A discretionary one is a conduct ruling, with the effect the Contest Director chose.
 */
export function penaltyText(
  penalty: { infractionType: string | null; discretionary?: LoggedPenalty['discretionary'] },
  definitions: Map<string, PenaltyDefinition>,
): string {
  if (penalty.infractionType === null) {
    const words = penalty.discretionary
      ? effectText({ effect: penalty.discretionary.effect, points: penalty.discretionary.points })
      : null
    return words ? `Conduct ruling (${words})` : 'Conduct ruling'
  }
  const effect = definitions.get(penalty.infractionType)?.effects[0]
  const words = effect ? effectText(effect) : null
  const name = penaltyName(penalty.infractionType)
  return words ? `${name} (${words})` : name
}
