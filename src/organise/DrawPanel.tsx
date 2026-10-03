// The draw's state on the setup page, with the way to the Draw page
// (kanban/in-progress/draw-review.md WI-2).

import { Stack, Text, Title } from '@mantine/core'
import type { Schema } from '../api/client'
import { ButtonLink } from '../shell/links'
import { isAccepted, livePhase } from './draw'

export function DrawPanel({ competitionId, competition }: { competitionId: string; competition: Schema<'Competition'> }) {
  const phase = livePhase(competition)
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
      <ButtonLink to="/competitions/$competitionId/organise/draw" params={{ competitionId }} size="sm" variant="light">
        {action}
      </ButtonLink>
    </Stack>
  )
}
