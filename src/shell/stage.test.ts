// The stage marker's derivation (director-shell-run-the-day.md WI-2): pure,
// from the engine's /competition shape. It names a stage and gates nothing.

import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { competitionStage, STAGE_LABEL, STAGE_STEPS } from './stage'

type Competition = Schema<'Competition'>
type Finalisation = Schema<'Finalisation'>
type Phase = Schema<'Phase'>

function phase(status: 'drawn' | 'accepted'): Phase {
  return {
    type: 'Preliminary',
    ordinal: 0,
    draw: { createdAt: '2026-10-03T01:00:00Z', status },
    warnings: [],
    rounds: [],
  }
}

function competition(overrides: Partial<Competition> = {}): Competition {
  return {
    id: { value: 'c-1' },
    name: 'Club day',
    location: 'Taupō',
    startDate: '2026-10-03',
    endDate: '2026-10-03',
    evaluatorVersion: '1',
    competitors: [],
    phases: [],
    adoptedRules: {
      definition: {
        name: '',
        version: '',
        reflight: { entitledScores: 'BetterOf', othersScore: 'BetterOf' },
        phases: [],
        parameters: [],
        penalties: [],
      },
      sourceClassId: '',
      sourceVersion: '',
      adoptedAt: '',
    },
    parameterBindings: [],
    declaredInstruments: null,
    protectionGroups: [],
    scoringTeams: [],
    scoringTeamMemberships: [],
    teamClassification: null,
    protectionGroupMemberships: [],
    capturePolicy: null,
    allowBackToBacks: false,
    finalisations: [],
    penalties: [],
    ...overrides,
  }
}

const finalisation = (scope: Finalisation['scope']): Finalisation => ({
  scope,
  revision: 1,
  by: 'Pete',
  at: '2026-10-04T05:00:00Z',
  declaredResults: [],
})

describe('competitionStage', () => {
  it('prepares before any phase is drawn', () => {
    expect(competitionStage(competition())).toBe('prepare')
  })

  it('draws while the live phase’s draw is not accepted', () => {
    expect(competitionStage(competition({ phases: [phase('drawn')] }))).toBe('draw')
  })

  it('flies from draw acceptance', () => {
    expect(competitionStage(competition({ phases: [phase('accepted')] }))).toBe('fly')
  })

  it('closes on a competition-scope finalisation, whatever the draw says', () => {
    expect(
      competitionStage(competition({ phases: [phase('accepted')], finalisations: [finalisation('Competition')] })),
    ).toBe('close')
  })

  it('ignores a phase-scope finalisation', () => {
    expect(competitionStage(competition({ phases: [phase('accepted')], finalisations: [finalisation('Phase')] }))).toBe(
      'fly',
    )
  })

  it('draws a later phase while the latest one waits to be accepted', () => {
    // The engine holds one phase and removes a rejected one; a flyoff's draw
    // is the live phase, so a drawn flyoff reads as draw, not fly.
    expect(competitionStage(competition({ phases: [phase('accepted'), phase('drawn')] }))).toBe('draw')
  })
})

describe('the marker’s words and steps', () => {
  it('names every stage and orders the four steps', () => {
    expect(STAGE_LABEL).toEqual({ prepare: 'Prepare', draw: 'Draw', fly: 'Fly', close: 'Close' })
    expect(STAGE_STEPS).toEqual(['prepare', 'draw', 'fly', 'close'])
  })
})
