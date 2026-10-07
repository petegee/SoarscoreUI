// Landing-tape setup shared by the setup form: what the class scores a tape
// against, and a catalogue tape copied into a declaration field-for-field
// (kanban/in-progress/class-parameters-and-instruments.md WI-3).

import type { Schema } from '../api/client'

type Competition = Schema<'Competition'>
export type TapeView = Schema<'TapeView'>
export type DeclaredInstrument = Schema<'DeclaredInstrument'>

/**
 * Number metrics a lookup table scores, wherever the term sits — the same
 * reach the engine composes a tape against. A tape only changes what a
 * landing table awards, so anything else is never offered.
 */
export function landingMetrics(competition: Competition): string[] {
  const refs = new Set<string>()
  const visit = (term: Schema<'ScoreTerm'>) => {
    if (term.$kind === 'lookup') refs.add(term.metricRef)
    else if (term.$kind === 'conditional') {
      visit(term.then)
      if (term.else) visit(term.else)
    }
  }
  for (const phase of competition.adoptedRules.definition.phases) {
    for (const task of phase.tasks) {
      for (const term of task.score) visit(term)
      for (const term of task.scoreNormalised ?? []) visit(term)
    }
  }
  const names = new Set<string>()
  for (const phase of competition.adoptedRules.definition.phases) {
    for (const task of phase.tasks) {
      for (const metric of task.metrics) {
        if (metric.kind === 'Number' && refs.has(metric.name)) names.add(metric.name)
      }
    }
  }
  return [...names]
}

/** A catalogue tape copied into a declaration, field-for-field. */
export function asDeclaredInstrument(tape: TapeView, metric: string): DeclaredInstrument {
  return {
    instrument: tape.displayName,
    metric,
    scale: {
      unit: tape.unit,
      marks: tape.marks.map((m) => ({ upTo: m.upTo, reading: m.reading })),
      offScaleReading: tape.offTapeReading,
    },
  }
}

export function tapeLabel(tape: TapeView): string {
  return `${tape.displayName} — ${tape.marks.length} marks in ${tape.unit}`
}
