// The competitor's bottom tab bar inside a competition (competitor-shell.md
// WI-4; competitor-draw-and-standings.md WI-8): the phone-first navigation
// replacing the side menu. Large, high-contrast targets for a phone outdoors
// (docs/jobs-to-be-done.md, Competitor: 375 px, in sun and wind). **Standings**
// opens the competitor's own Standings (`/standings`, centred on them), and
// **My draw** their draw; the shared Results area stays one tap away on each.

import { Group } from '@mantine/core'
import { ButtonLink } from '../shell/links'

export function CompetitorTabs({ competitionId }: { competitionId: string }) {
  return (
    <Group component="nav" aria-label="Competition" grow gap={0} wrap="nowrap" h="100%">
      <ButtonLink
        to="/competitions/$competitionId/enter"
        params={{ competitionId }}
        size="md"
        px={4}
        styles={{ label: { overflow: 'visible' } }}
        variant="subtle"
        activeProps={{ variant: 'light' }}
      >
        Enter
      </ButtonLink>
      <ButtonLink
        to="/competitions/$competitionId/my-draw"
        params={{ competitionId }}
        size="md"
        px={4}
        styles={{ label: { overflow: 'visible' } }}
        variant="subtle"
        activeProps={{ variant: 'light' }}
      >
        My draw
      </ButtonLink>
      <ButtonLink
        to="/competitions/$competitionId/standings"
        params={{ competitionId }}
        size="md"
        px={4}
        styles={{ label: { overflow: 'visible' } }}
        variant="subtle"
        activeProps={{ variant: 'light' }}
      >
        Standings
      </ButtonLink>
    </Group>
  )
}
