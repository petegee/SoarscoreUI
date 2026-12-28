// The competitor's bottom tab bar inside a competition (competitor-shell.md
// WI-4; competitor-draw-and-standings.md WI-8): the phone-first navigation
// replacing the side menu. Large, high-contrast targets for a phone outdoors
// (docs/jobs-to-be-done.md, Competitor: 375 px, in sun and wind). **Results**
// opens the Results page (`/results`), and **My draw** their draw.

import { Button, Group } from '@mantine/core'
import { ButtonLink } from '../shell/links'

/**
 * `hasDraw` is false for an organiser who isn't a live competitor here: they
 * have no draw of their own, so My draw is shown greyed out, not a link.
 */
export function CompetitorTabs({ competitionId, hasDraw = true }: { competitionId: string; hasDraw?: boolean }) {
  return (
    <Group component="nav" aria-label="Competition" grow gap={0} wrap="nowrap" h="100%">
      <ButtonLink
        to="/competitions/$competitionId/enter"
        params={{ competitionId }}
        size="md"
        px="3xs"
        styles={{ label: { overflow: 'visible' } }}
        variant="subtle"
        activeProps={{ variant: 'light' }}
      >
        Enter
      </ButtonLink>
      {hasDraw ? (
        <ButtonLink
          to="/competitions/$competitionId/my-draw"
          params={{ competitionId }}
          size="md"
          px="3xs"
          styles={{ label: { overflow: 'visible' } }}
          variant="subtle"
          activeProps={{ variant: 'light' }}
        >
          My draw
        </ButtonLink>
      ) : (
        <Button size="md" px="3xs" variant="subtle" disabled styles={{ label: { overflow: 'visible' } }}>
          My draw
        </Button>
      )}
      <ButtonLink
        to="/competitions/$competitionId/results"
        params={{ competitionId }}
        size="md"
        px="3xs"
        styles={{ label: { overflow: 'visible' } }}
        variant="subtle"
        activeProps={{ variant: 'light' }}
      >
        Results
      </ButtonLink>
    </Group>
  )
}
