// The draw's state on the setup page, with the way to the Draw page
// (draw-review.md WI-2).

import { Stack, Text, Title } from '@mantine/core'
import type { Schema } from '../api/client'
import { ButtonLink } from '../shell/links'
import { isAccepted, livePhase } from './draw'
import { parameterLabel } from '../common/parameterLabels'
import { unboundSetupParameters, withoutValidDrafts } from './parameters'

export function DrawPanel({
  competitionId,
  competition,
  drafts,
}: {
  competitionId: string
  competition: Schema<'Competition'>
  /** The typed drafts, so the note agrees with the class values warning. */
  drafts?: Record<string, string>
}) {
  const phase = livePhase(competition)
  const setupMissing = !phase
    ? withoutValidDrafts(competition, unboundSetupParameters(competition), drafts)
    : []
  const [state, action] = !phase
    ? ['Not drawn yet. Enter the field first: entries close when the draw is accepted.', 'Make the draw']
    : isAccepted(phase)
      ? ['Accepted. Scores can be entered.', 'See the draw']
      : ['Drawn, waiting for you to accept or reject it.', 'Review the draw']

  return (
    <Stack gap="sm" align="flex-start">
      <Title order={2} size="h3">
        Draw
      </Title>
      <Text size="sm">{state}</Text>
      {setupMissing.length > 0 && (
        <Text size="sm" c="orange">
          {setupMissing.length === 1 ? 'A class value still' : 'Some class values still'} need choosing above (
          {setupMissing.map((p) => parameterLabel(p)).join(', ')}) before the draw can go ahead.
        </Text>
      )}
      <ButtonLink to="/competitions/$competitionId/organise/draw" params={{ competitionId }} size="sm" variant="light">
        {action}
      </ButtonLink>
    </Stack>
  )
}
