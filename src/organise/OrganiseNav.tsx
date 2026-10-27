// The pages of a competition's Organise area, as buttons on every one of
// them: setup, the draw, the day board and the event history. On the page,
// not in the side bar, so a phone shows them without opening the menu; the
// current page's button is filled, like the area buttons above it.

import { Group } from '@mantine/core'
import { ButtonLink } from '../shell/links'

const PAGES = [
  { to: '/competitions/$competitionId/organise', label: 'Setup', exact: true },
  { to: '/competitions/$competitionId/organise/draw', label: 'Draw', exact: false },
  { to: '/competitions/$competitionId/organise/day', label: 'Day board', exact: false },
  { to: '/competitions/$competitionId/organise/history', label: 'History', exact: false },
] as const

export function OrganiseNav({ competitionId }: { competitionId: string }) {
  return (
    <Group component="nav" aria-label="Organise" gap="xs">
      {PAGES.map((page) => (
        <ButtonLink
          key={page.to}
          to={page.to}
          params={{ competitionId }}
          size="xs"
          variant="light"
          activeOptions={{ exact: page.exact }}
          activeProps={{ variant: 'filled' }}
        >
          {page.label}
        </ButtonLink>
      ))}
    </Group>
  )
}
