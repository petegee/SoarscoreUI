// The e2e `test`: every spec imports it from here instead of
// '@playwright/test' (e2e-foundations.md WI-1, WI-5). It adds
// - `drawnCompetition`, which seeds a competition to an accepted draw by
//   sending engine commands directly, so a journey that is about something
//   else starts where it needs to;
// - the guards that run for every test (e2e/guards.ts): no page error, no
//   console error, no engine 5xx, no engine 4xx the test did not declare
//   with `expectRefusal`, and no serious axe violation;
// - `expectRefusal`, to declare a refusal the journey is about.
// competition-day.spec.ts keeps setting up through the UI, so the Prepare and
// Draw screens stay covered.

import { test as base, expect } from '@playwright/test'
import type { Schema } from '../src/api/client'
import { engineAs } from './engine-api'
import { attachGuards, finishGuards, newGuardState, scan, type GuardState } from './guards'
import type { Persona } from './personas'

type MeasuredValue = Schema<'MeasuredValue'>
type CapturePolicyMode = Schema<'CapturePolicyMode'>

export interface DrawnCompetitionOptions {
  /**
   * The class, as the engine's class list names it: matched against the
   * FAI designation, else the start of the name, else the content hash.
   * Looked up, never branched on (law 4).
   */
  classCode: string
  /**
   * The class's content hash, to pick one exactly where several classes share
   * a designation or a name prefix. Wins over `classCode`'s lookup
   * (e2e-every-class.md WI-1).
   */
  classContentHash?: string
  /** The people to enter, by name as the people search finds them. */
  pilots: string[]
  /** Who may capture. Unset leaves the engine's default (organisers only). */
  policy?: CapturePolicyMode
  /** Rounds to draw. Default 1. */
  rounds?: number
  /**
   * Values for the class's CD-chosen parameters, by parameter name. Any
   * parameter not named here is bound generically (see `valueFor`).
   */
  parameters?: Record<string, number | boolean>
  /**
   * The task for each round, by task code, for a class whose rounds are chosen
   * from a catalogue. Default: the catalogue in order.
   */
  taskRefs?: string[]
  /** The competition's name. Default: the class code and the project. */
  name?: string
  /** Who seeds it. Default Pete, the organiser. */
  as?: Persona
  /**
   * Stop before the draw: the competition, its field, policy and bound values
   * only. Default true (draw and accept).
   */
  draw?: boolean
}

export interface DrawnCompetition {
  /** `/competitions/<id>`, the path every screen of it hangs off. */
  path: string
  id: string
  name: string
}

/**
 * A value for a parameter the class leaves to the CD, from what the class
 * definition says about it: an allowed value, else a flag cleared, else a
 * number as large as the field. This is a generic choice, valid for a field
 * of any size; it is not what a real CD would pick for any one class.
 */
export function valueFor(
  param: Schema<'Parameter'>,
  field: number,
  chosen: Record<string, number | boolean>,
): MeasuredValue {
  const named = chosen[param.name]
  if (typeof named === 'boolean') return { kind: 'Flag', flag: named }
  if (typeof named === 'number') return { kind: 'Number', number: named }
  const allowed = param.allowedValues?.[0]
  if (allowed) return allowed
  if (param.kind === 'Flag') return { kind: 'Flag', flag: false }
  return { kind: 'Number', number: field }
}

interface Fixtures {
  /** Seeds a competition to an accepted draw. */
  drawnCompetition: (options: DrawnCompetitionOptions) => Promise<DrawnCompetition>
  /** Declares that the test expects the engine to refuse with `code` (a 4xx). */
  expectRefusal: (code: string) => void
  guards: GuardState
}

export const test = base.extend<Fixtures>({
  guards: [
    async ({ context }, run, testInfo) => {
      const state = newGuardState(testInfo)
      attachGuards(context, state)
      await run(state)
      // The state each page ended in is a page the journey reached too.
      for (const page of context.pages()) await scan(page, state)
      await finishGuards(state, testInfo)
    },
    { auto: true },
  ],

  expectRefusal: async ({ guards }, run) => {
    await run((code) => guards.declared.add(code))
  },

  // eslint-disable-next-line no-empty-pattern
  drawnCompetition: async ({}, run, testInfo) => {
    await run(async (options) => {
      const as = options.as ?? 'Pete'
      const engine = engineAs(as)
      const name =
        options.name ?? `E2E ${options.classCode} (${testInfo.project.name}, ${testInfo.title})`.slice(0, 120)

      const classes = await engine.query('/class-definitions', { ActiveOnly: true })
      // An explicit `classContentHash` wins; otherwise `classCode` may itself be
      // a content hash, a designation or a name prefix.
      const summary = options.classContentHash
        ? classes.find((c) => c.contentHash === options.classContentHash)
        : (classes.find((c) => c.contentHash === options.classCode) ??
          classes.find((c) => c.faiDesignation === options.classCode) ??
          classes.find((c) => c.name.startsWith(options.classCode)))
      if (!summary) throw new Error(`no class "${options.classCode}" in the engine's class list`)
      const definition = await engine.query('/class-definition', { ContentHash: summary.contentHash })

      const today = new Date().toLocaleDateString('en-CA')
      const created = await engine.command('/create-competition', {
        name,
        location: 'Taupō',
        startDate: today,
        endDate: today,
        classContentHash: summary.contentHash,
      })
      const id = created.value.value ?? ''
      const competitionRef = { value: id }

      for (const pilot of options.pilots) {
        const found = await engine.query('/people', { Name: pilot })
        const person = found.find((p) => p.name === pilot) ?? found[0]
        if (!person) throw new Error(`nobody called "${pilot}" in the engine's people`)
        await engine.command('/register-competitor', { competitionId: competitionRef, personId: person.id })
      }

      if (options.policy) {
        await engine.command('/configure-capture-policy', {
          competitionRef,
          policy: { mode: options.policy, capturers: [] },
        })
      }

      // The values the class leaves to the CD: whatever the definition
      // declares with no default, bound before flying.
      const chosen = options.parameters ?? {}
      for (const param of definition.parameters ?? []) {
        if (param.boundAt === 'PerRound' || param.defaultValue) continue
        await engine.command('/bind-parameter', {
          competitionRef,
          parameterName: param.name,
          value: valueFor(param, options.pilots.length, chosen),
          by: as,
        })
      }

      if (options.draw === false) return { path: `/competitions/${id}`, id, name }

      // A class whose rounds are chosen from a catalogue needs a task named for
      // every round: the catalogue in order, one per round, which also meets a
      // rule that tasks be distinct. Read from the definition (law 4).
      const rounds = options.rounds ?? 1
      const phase = definition.phases[0]
      const catalogue = phase?.rounds?.kind === 'ChooseFromCatalogue' ? phase.tasks : []
      const taskRefs =
        options.taskRefs ??
        (catalogue.length > 0
          ? Array.from({ length: rounds }, (_, i) => catalogue[i % catalogue.length]?.code ?? '')
          : undefined)
      await engine.command('/draw-phase', {
        competitionId: competitionRef,
        rounds,
        taskRefs,
        targetGroupSize: options.pilots.length,
      })
      await engine.command('/accept-draw', { competitionId: competitionRef })

      return { path: `/competitions/${id}`, id, name }
    })
  },
})

export { expect }
