// A one-line summary of a task, for the competitor's entries list and the
// own-entry form header (competitor-shell.md WI-8; jobs-to-be-done C4).
// Everything comes from the adopted class definition (law 4): the UI never
// names a class, and a parameter-bound value carries the class's own label.
// Plain words, never a score (law 3).

import type { Schema } from '../api/client'
import { metricName } from './metricDisplay'
import { parameterLabel } from './parameterLabels'
import { resolveNumberOrParam, type ResolvedNumber } from './parameters'
import type { TaskDefinition, TaskRoundRef } from './taskRounds'

type Competition = Schema<'Competition'>

/**
 * The task as one line: its working time, its launch allowance and what it
 * measures, in that order. "Working time 10 min · up to 3 launches · Flight
 * time, Landing distance". A value bound to a class parameter is named with
 * that parameter's own label; nothing is hard-coded per class (law 4).
 */
export function taskSummary(task: TaskDefinition, competition: Competition, ref: TaskRoundRef): string {
  const parts: string[] = []
  const timing = task.timing
  if (timing.kind === 'Fixed') {
    const working = resolveNumberOrParam(competition, ref, timing.workingTime)
    if (working) parts.push(`${label(working, 'Working time')} ${duration(working.number)}`)
  } else {
    parts.push('Working time ends when the last flight lands')
  }
  const launches = resolveNumberOrParam(competition, ref, timing.maxLaunches)
  if (launches) parts.push(launches.number === 1 ? 'one launch' : `up to ${number(launches.number)} launches`)
  if (task.metrics.length > 0) parts.push(task.metrics.map((metric) => metricName(metric.name)).join(', '))
  return parts.join(' · ')
}

/** The class's own label where the value was bound to a parameter, else the plain phrase. */
function label(resolved: ResolvedNumber, plain: string): string {
  return resolved.parameter ? parameterLabel(resolved.parameter) : plain
}

/** Seconds as the engine stores working time, in words: "10 min", "7 min 30 s". */
function duration(seconds: number): string {
  if (seconds < 60) return `${number(seconds)} s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return rest === 0 ? `${number(minutes)} min` : `${number(minutes)} min ${number(rest)} s`
}

function number(value: number): string {
  return String(value)
}
