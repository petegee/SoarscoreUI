// The competitor's bottom tab bar inside a competition (competitor-shell.md
// WI-4): the phone-first navigation replacing the side menu. Large,
// high-contrast targets for a phone outdoors (docs/jobs-to-be-done.md,
// Competitor: 375 px, in sun and wind). **Standings** opens today's Results;
// **My draw** arrives with `competitor-draw-and-standings.md` and is absent
// until then.

import { Group } from '@mantine/core'
import { ButtonLink } from '../shell/links'

export function CompetitorTabs({ competitionId }: { competitionId: string }) {
  return (
    <Group component="nav" aria-label="Competition" grow gap={0} h="100%">
      <ButtonLink
        to="/competitions/$competitionId/enter"
        params={{ competitionId }}
        size="md"
        variant="subtle"
        activeProps={{ variant: 'light' }}
      >
        Enter
      </ButtonLink>
      <ButtonLink
        to="/competitions/$competitionId/results"
        params={{ competitionId }}
        size="md"
        variant="subtle"
        activeProps={{ variant: 'light' }}
      >
        Standings
      </ButtonLink>
    </Group>
  )
}
