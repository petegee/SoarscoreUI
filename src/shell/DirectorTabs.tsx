// The director's phone bottom bar (director-shell-run-the-day.md WI-3): the
// three screens a Contest Director needs away from the field table — Score,
// Results and the Run the day board. Shown only below `sm`; at `sm` and up the
// sidebar carries the whole competition (docs/jobs-to-be-done.md, Contest
// Director: a laptop at the table, a phone away from it).

import { Group } from '@mantine/core'
import { ButtonLink } from './links'

export function DirectorTabs({ competitionId }: { competitionId: string }) {
  return (
    <Group component="nav" aria-label="Director" grow gap={0} h="100%">
      <ButtonLink
        to="/competitions/$competitionId/score"
        params={{ competitionId }}
        size="md"
        variant="subtle"
        activeProps={{ variant: 'light' }}
      >
        Score
      </ButtonLink>
      <ButtonLink
        to="/competitions/$competitionId/results"
        params={{ competitionId }}
        size="md"
        variant="subtle"
        activeProps={{ variant: 'light' }}
      >
        Results
      </ButtonLink>
      <ButtonLink
        to="/competitions/$competitionId/organise/day"
        params={{ competitionId }}
        size="md"
        variant="subtle"
        activeProps={{ variant: 'light' }}
      >
        Run the day
      </ButtonLink>
    </Group>
  )
}
