// What the draw screens read from the competition's record
// (kanban/in-progress/draw-review.md). Everything that varies by class comes
// from the class definition the competition adopted (law 4).

import type { Schema } from '../api/client'

type Competition = Schema<'Competition'>
type Phase = Schema<'Phase'>

/**
 * The live phase, if one has been drawn. The engine holds at most one: a
 * rejected draw's phase is removed (SoarScore2 Competition.cs `ResolveSchedule`).
 */
export function livePhase(competition: Competition): Phase | undefined {
  return competition.phases.at(-1)
}

export function isAccepted(phase: Phase): boolean {
  return phase.draw.status === 'accepted'
}

/** What a draw would schedule now: the class's phase at the next position. */
export interface DrawShape {
  /** Tasks to choose from, one per round, or a single task every round. */
  tasks: { code: string; name: string }[]
  /** Whether a task is chosen for each round (`ChooseFromCatalogue`). */
  chooseTasks: boolean
  distinctTasks: boolean
  maxRounds: number | undefined
}

export function drawShape(competition: Competition): DrawShape | undefined {
  // The engine draws the class's phase at position `phases.length`, not by
  // the rulebook's own phase numbering.
  const definition = competition.adoptedRules.definition.phases[competition.phases.length]
  if (!definition) return undefined
  return {
    tasks: definition.tasks.map((task) => ({ code: task.code, name: task.name })),
    chooseTasks: definition.rounds?.kind === 'ChooseFromCatalogue',
    distinctTasks: definition.rounds?.requireDistinctTaskPerRound ?? false,
    maxRounds: definition.rounds?.maxRounds ?? undefined,
  }
}

/** A task's name from the adopted class, by its code. */
export function taskName(competition: Competition, code: string): string {
  for (const phase of competition.adoptedRules.definition.phases) {
    const task = phase.tasks.find((t) => t.code === code)
    if (task) return task.name
  }
  return code
}
