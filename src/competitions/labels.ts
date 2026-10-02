import type { Area } from '../shell/access'

// The engine's `state` is a list-view label, not a lifecycle
// (CompetitionSummary.cs: "created" | "drawn" | "accepted" | "finalised").
// It is shown, never gated on. An unknown label shows as the engine wrote it.
const STATE_LABEL: Record<string, string> = {
  created: 'Being set up',
  drawn: 'Draw proposed',
  accepted: 'Draw accepted',
  finalised: 'Finalised',
}

export function stateLabel(state: string): string {
  return STATE_LABEL[state] ?? state
}

/** Each area's route under a competition. */
export const AREA_PATH = {
  score: '/competitions/$competitionId/score',
  results: '/competitions/$competitionId/results',
  organise: '/competitions/$competitionId/organise',
} as const satisfies Record<Area, string>
