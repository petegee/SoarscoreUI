// The frame around every signed-in page
// (kanban/in-progress/app-shell-and-navigation.md WI-3). Phone first: on a
// small screen the navigation folds behind the menu button and closes once a
// link is chosen.

import { AppShell, Burger, Button, Group, Menu, Text } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { Outlet, useRouterState } from '@tanstack/react-router'
import { usePerson, useSignOut } from '../session/person'
import type { Person } from '../session/useSession'
import { isOrganiser } from './access'
import { AnchorLink, NavLinkLink } from './links'
import { Logo } from './Logo'

export function Shell() {
  const person = usePerson()
  const signOut = useSignOut()
  const [navOpen, nav] = useDisclosure(false)
  const pathname = useRouterState({ select: (state) => state.location.pathname })

  return (
    <AppShell
      header={{ height: 56 }}
      navbar={{ width: 220, breakpoint: 'sm', collapsed: { mobile: !navOpen } }}
      padding="md"
    >
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <Burger
              opened={navOpen}
              onClick={nav.toggle}
              hiddenFrom="sm"
              size="sm"
              aria-label={navOpen ? 'Close navigation' : 'Open navigation'}
            />
            <AnchorLink to="/" fw={700} c="inherit" underline="never" onClick={nav.close}>
              <Group gap="xs" wrap="nowrap">
                <Logo size={28} />
                SoarScore
              </Group>
            </AnchorLink>
          </Group>
          <PersonMenu person={person} onSignOut={signOut} />
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="xs" aria-label="Main">
        <NavLinkLink
          to="/"
          label="Competitions"
          active={pathname === '/' || pathname.startsWith('/competitions/')}
          onClick={nav.close}
        />
        {isOrganiser(person) && (
          <NavLinkLink
            to="/organise"
            label="Organise"
            active={pathname.startsWith('/organise')}
            onClick={nav.close}
          />
        )}
      </AppShell.Navbar>

      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  )
}

function PersonMenu({ person, onSignOut }: { person: Person; onSignOut: () => void }) {
  const roles = person.roles.length > 0 ? person.roles.join(', ') : 'No role yet'
  return (
    <Menu position="bottom-end" width={200}>
      <Menu.Target>
        <Button variant="subtle" size="compact-md" maw={180}>
          <Text truncate="end" inherit>
            {person.name ?? 'You'}
          </Text>
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>{roles}</Menu.Label>
        <Menu.Item onClick={onSignOut}>Sign out</Menu.Item>
      </Menu.Dropdown>
    </Menu>
  )
}
