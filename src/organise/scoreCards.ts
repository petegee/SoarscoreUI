// Paper score cards (score-cards-print.md WI-1): one card per competitor per
// drawn task-round, as pure functions over the engine's /competition record
// and roster. Everything that varies by class comes from the adopted class
// definition (law 4): columns from the task's metrics, rows from its flight
// rule, targets from its declared target values. Nothing here is a score
// (law 3); a card is blank boxes for the scorer to write in.

import type { Schema } from '../api/client'
import { formatFlightTime, metricLabel } from '../common/metricDisplay'
import { drawAccepted, drawnTaskRounds, groupOf, taskDefinition, type TaskDefinition } from '../common/taskRounds'
import { bindingFor, roundBindingFor } from './parameters'

type Competition = Schema<'Competition'>
type RosterEntry = Schema<'CompetitionRosterEntry'>

/** Blank rows for a task that sets no flight count and no launch limit. */
export const OPEN_ROWS = 6
/** The most rows a card prints, so one task can't overflow its card. */
export const MAX_ROWS = 10

export interface CardColumn {
  /** The metric's name, as the engine declares it. */
  name: string
  label: string
  /** A number is written in; a flag is circled yes or no. */
  input: 'write' | 'yesNo'
  /** Declared before launch (a target time chosen up front), so filled in before the flight. */
  beforeLaunch: boolean
}

export interface CardRow {
  flight: number
  /** The target time for this flight, where the task declares one. */
  target?: string
}

/** The route params of the pilot's capture screen for this card's task-round. */
export interface CardPlace {
  competitionId: string
  phase: string
  round: string
  taskRound: string
  competitorId: string
}

export interface ScoreCard {
  key: string
  competitorNumber: number
  name: string
  roundOrdinal: number
  taskRoundOrdinal: number
  /** Whether the round has more than one task-round, so the card names the task-round too. */
  multiTask: boolean
  groupOrdinal: number
  spot: number | undefined
  taskName: string
  /** What the class declares about the task, in words: working time, launches, flights. */
  taskLines: string[]
  columns: CardColumn[]
  rows: CardRow[]
  /** Whether the rows carry a target column. */
  hasTargets: boolean
  place: CardPlace
}

/** One competition's cards, with the facts the card header shows. */
export interface CardSet {
  competitionName: string
  /** The class's designation as the engine gives it ("F3K"), where the class has one. */
  classDesignation: string | undefined
  location: string
  startDate: string
  endDate: string
  cards: ScoreCard[]
}

// ---- Numbers and parameters ---------------------------------------------------

/**
 * A `NumberOrParam` as a number: a bare number is itself; `{param}` is the
 * round's binding, else the competition's, else the class default. Nothing
 * when it is bound to nothing.
 */
export function resolveNumber(
  competition: Competition,
  value: unknown,
  phaseOrdinal: number,
  roundOrdinal: number,
): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value !== 'object' || value === null || !('param' in value) || typeof value.param !== 'string') {
    return undefined
  }
  const name = value.param
  const bound =
    roundBindingFor(competition, name, phaseOrdinal, roundOrdinal)?.boundValue ??
    bindingFor(competition, name)?.boundValue ??
    (competition.adoptedRules.definition.parameters ?? []).find((p) => p.name === name)?.defaultValue
  return bound?.kind === 'Number' && typeof bound.number === 'number' ? bound.number : undefined
}

function minutes(seconds: number): string {
  return formatFlightTime(seconds)
}

// ---- A task as a card needs it ------------------------------------------------

/** Rows by the task's flight rule: what the class declares, then room for the launches it allows. */
export function cardRowCount(competition: Competition, task: TaskDefinition, phase: number, round: number): number {
  const selection = task.flights as { count?: number }
  const count = typeof selection.count === 'number' && selection.count > 0 ? selection.count : undefined
  const max = resolveNumber(competition, task.timing.maxLaunches, phase, round)
  let rows: number
  switch (task.flights.$kind) {
    case 'all':
      rows = max ?? OPEN_ROWS
      break
    case 'exactlyN':
    case 'ladder':
      rows = count ?? 1
      break
    case 'bestN':
    case 'lastN':
      rows = Math.max(count ?? 1, max ?? 0)
      break
    case 'last':
    case 'single':
    case undefined:
      // One flight counts; room for more only where the class limits launches.
      rows = max ?? 1
  }
  return Math.min(Math.max(rows, 1), MAX_ROWS)
}

/** The target times the task declares, per flight, as M:SS; none when it declares none. */
export function cardTargets(task: TaskDefinition): string[] {
  const flights = task.flights
  if (flights.$kind === 'ladder') {
    return Array.from({ length: flights.count }, (_, i) => minutes(flights.startTarget + flights.step * i))
  }
  if (
    (flights.$kind === 'exactlyN' || flights.$kind === 'bestN') &&
    flights.targets !== 'None' &&
    flights.targets !== undefined &&
    flights.targetValues !== undefined
  ) {
    return flights.targetValues.map(minutes)
  }
  return []
}

/** Declared facts about the task, in words. No rule prose: the class definition has none (law 4). */
export function taskLines(competition: Competition, task: TaskDefinition, phase: number, round: number): string[] {
  const timing = task.timing
  const lines: string[] = []
  if (timing.kind === 'Fixed') {
    const working = resolveNumber(competition, timing.workingTime, phase, round)
    lines.push(working === undefined ? 'Working time set per competition' : `Working time ${minutes(working)}`)
  } else {
    lines.push('Until all flights are complete')
    const prep = resolveNumber(competition, timing.preparationTime, phase, round)
    if (prep !== undefined) lines.push(`Preparation time ${minutes(prep)}`)
  }
  const max = resolveNumber(competition, timing.maxLaunches, phase, round)
  if (max !== undefined) lines.push(max === 1 ? 'One launch' : `Up to ${max} launches`)
  return lines
}

function columnsOf(task: TaskDefinition): CardColumn[] {
  return task.metrics.map((metric) => ({
    name: metric.name,
    label: metricLabel(metric),
    input: metric.kind === 'Flag' ? 'yesNo' : 'write',
    beforeLaunch: metric.declaredBeforeLaunch === true,
  }))
}

// ---- Cards ---------------------------------------------------------------------

/**
 * Every card for the competition: each competitor still in it, in competitor
 * number order, with a card for each drawn task-round that holds them, in
 * draw order. Only phases with an accepted draw give cards (capture can't
 * start before that); annulled task-rounds are left out. A task the adopted
 * rules don't define is left out, as there is nothing to print.
 */
export function buildCards(competition: Competition, roster: readonly RosterEntry[]): CardSet {
  const names = new Map(roster.map((entry) => [entry.competitorRef.value ?? '', entry.name]))
  const competitors = [...(competition.competitors ?? [])]
    .filter((competitor) => !competitor.withdrawnAt)
    .sort((a, b) => a.competitorNumber - b.competitorNumber)
  const drawn = drawnTaskRounds(competition).filter(
    (d) => drawAccepted(competition, d.ref.phaseOrdinal) && d.taskRound.state !== 'Annulled',
  )

  const cards = competitors.flatMap((competitor) => {
    const competitorId = competitor.id.value ?? ''
    return drawn.flatMap((d): ScoreCard[] => {
      const group = groupOf(d.taskRound, competitorId)
      const task = taskDefinition(competition, d.taskRound.taskRef)
      if (!group || !task) return []
      const { phaseOrdinal, roundOrdinal, taskRoundOrdinal } = d.ref
      const targets = cardTargets(task)
      const count = cardRowCount(competition, task, phaseOrdinal, roundOrdinal)
      return [
        {
          key: `${competitorId}/${phaseOrdinal}/${roundOrdinal}/${taskRoundOrdinal}`,
          competitorNumber: competitor.competitorNumber,
          name: names.get(competitorId) ?? `Competitor ${competitor.competitorNumber}`,
          roundOrdinal,
          taskRoundOrdinal,
          multiTask: d.multiTask,
          groupOrdinal: group.ordinal,
          spot: group.spots?.find((s) => s.competitorRef.value === competitorId)?.spot,
          taskName: task.name,
          taskLines: taskLines(competition, task, phaseOrdinal, roundOrdinal),
          columns: columnsOf(task),
          rows: Array.from({ length: count }, (_, i) => ({ flight: i + 1, target: targets[i] })),
          hasTargets: targets.length > 0,
          place: {
            competitionId: d.ref.competitionId,
            phase: String(phaseOrdinal),
            round: String(roundOrdinal),
            taskRound: String(taskRoundOrdinal),
            competitorId,
          },
        },
      ]
    })
  })

  return {
    competitionName: competition.name,
    classDesignation: competition.adoptedRules.definition.faiDesignation?.trim() || undefined,
    location: competition.location,
    startDate: competition.startDate,
    endDate: competition.endDate,
    cards,
  }
}

/** Cards grouped into printed sheets of `perSheet`, keeping the order. */
export function paginate<T>(items: readonly T[], perSheet: number): T[][] {
  const sheets: T[][] = []
  for (let i = 0; i < items.length; i += perSheet) sheets.push(items.slice(i, i + perSheet))
  return sheets
}
