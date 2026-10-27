// The pages of a competition's Organise area, on every one of them: setup,
// the draw, the day board and the event history. On the page as well as in
// the side menu, so a phone shows them without opening the menu. They're
// tabs, not buttons: plain text over a rule, the current page underlined, so
// they read as the level below the area buttons above them.

import { Group } from '@mantine/core'
import { ButtonLink } from '../shell/links'
import { ORGANISE_PAGES } from '../shell/organisePages'

const TAB = {
  borderRadius: 0,
  borderBottom: '2px solid transparent',
  marginBottom: -1,
  paddingInline: 'var(--mantine-spacing-xs)',
} as const

export function OrganiseNav({ competitionId }: { competitionId: string }) {
  return (
    <Group
      component="nav"
      aria-label="Organise"
      gap={0}
      wrap="wrap"
      style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}
    >
      {ORGANISE_PAGES.map((page) => (
        <ButtonLink
          key={page.to}
          to={page.to}
          params={{ competitionId }}
          size="sm"
          variant="subtle"
          color="gray"
          fw={500}
          style={TAB}
          activeOptions={{ exact: true }}
          activeProps={{
            color: 'blue',
            fw: 700,
            style: { ...TAB, borderBottomColor: 'var(--mantine-primary-color-filled)' },
          }}
        >
          {page.label}
        </ButtonLink>
      ))}
    </Group>
  )
}
