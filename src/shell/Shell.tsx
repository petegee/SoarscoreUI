// The frame around every signed-in page (app-shell-and-navigation.md WI-3).
// Which navigation depends on the person's hat (competitor-shell.md WI-4,
// persona-viewports.md): a person who is own-first for the competition in the
// URL gets a phone-first competitor frame — a bottom tab bar and no burger; an
// organiser (and anyone else) gets the side-navigation frame. Inside a
// competition, an organiser also finds its Organise pages under it.
//
// One AppShell serves both, with a stable key on `<AppShell.Main>`: switching
// hats must not remount the page (and lose a half-typed form) while the
// competition's record loads.

import { AppShell, Burger, Button, Group, Menu, NavLink, Stack, Text, VisuallyHidden } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { Outlet, useParams, useRouterState } from '@tanstack/react-router'
import { useState } from 'react'
import { useCompetitionRecord } from '../common/queries'
import { countDrafts } from '../drafts/store'
import { usePerson, useSignOut } from '../session/person'
import type { Person } from '../session/useSession'
import { isOrganiser, ownFirst } from './access'
import { BUILD, buildLabel } from './buildId'
import { CompetitorTabs } from './CompetitorTabs'
import { AnchorLink, NavLinkLink } from './links'
import { Logo } from './Logo'
import { ORGANISE_PAGES } from './organisePages'
import { useDocumentTitle } from './pageTitle'

export function Shell() {
  const person = usePerson()
  const signOut = useSignOut({ discardDrafts: true })
  const [navOpen, nav] = useDisclosure(false)
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const { competitionId } = useParams({ strict: false })
  // The `/competitions` summary carries no competitor list, so deciding which
  // frame needs the full record (the same cached key the competition's pages
  // read; the payload cost is in kanban/tech-debt.md).
  const record = useCompetitionRecord(competitionId ?? '', { enabled: competitionId !== undefined })
  const competition = record.data?.competition
  const competitor = competitionId !== undefined && competition !== undefined && ownFirst(person, competition)

  return (
    <AppShell
      header={{ height: 56 }}
      navbar={competitor ? undefined : { width: 220, breakpoint: 'sm', collapsed: { mobile: !navOpen } }}
      footer={competitor ? { height: 64 } : undefined}
      padding="md"
    >
      <AppShell.Header key="header">
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            {!competitor && (
              <Burger
                opened={navOpen}
                onClick={nav.toggle}
                hiddenFrom="sm"
                size="sm"
                aria-label={navOpen ? 'Close navigation' : 'Open navigation'}
              />
            )}
            <AnchorLink to="/competitions" fw={700} c="inherit" underline="never" onClick={nav.close}>
              <Group gap="xs" wrap="nowrap">
                <Logo size={28} />
                SoarScore
              </Group>
            </AnchorLink>
          </Group>
          <PersonMenu person={person} onSignOut={signOut} />
        </Group>
      </AppShell.Header>

      {!competitor && (
        <AppShell.Navbar key="navbar" p="xs" aria-label="Main">
          <NavLinkLink
            to="/competitions"
            label="Competitions"
            active={pathname === '/' || pathname.startsWith('/competitions')}
            onClick={nav.close}
          />
          {competitionId && isOrganiser(person) && (
            <CompetitionOrganiseNav competitionId={competitionId} pathname={pathname} onChoose={nav.close} />
          )}
          {isOrganiser(person) && (
            <NavLinkLink
              to="/organise"
              label="Organise"
              active={pathname.startsWith('/organise')}
              onClick={nav.close}
            />
          )}
        </AppShell.Navbar>
      )}

      <AppShell.Main key="main">
        <Outlet />
      </AppShell.Main>

      {competitor && (
        <AppShell.Footer key="footer">
          <CompetitorTabs competitionId={competitionId} />
        </AppShell.Footer>
      )}

      <RouteAnnouncer pathname={pathname} />
    </AppShell>
  )
}

/** The competition being looked at, by name, with its Organise pages under it. */
function CompetitionOrganiseNav({
  competitionId,
  pathname,
  onChoose,
}: {
  competitionId: string
  pathname: string
  onChoose: () => void
}) {
  // The competition's page reads the same record, so this is the cache's copy.
  const name = useCompetitionRecord(competitionId).data?.competition.name
  const base = `/competitions/${competitionId}/`
  return (
    <NavLink label={name ?? 'This competition'} defaultOpened childrenOffset="sm">
      {ORGANISE_PAGES.map((page) => (
        <NavLinkLink
          key={page.to}
          to={page.to}
          params={{ competitionId }}
          label={page.label}
          active={pathname === base + page.path}
          // Setup's path prefixes the others: only the page itself counts.
          activeOptions={{ exact: true }}
          onClick={onChoose}
        />
      ))}
    </NavLink>
  )
}

// After a navigation, a screen reader hears the new page's title
// (engineering-rigour.md WI-8). Focus stays where the person left it, and the
// first page load announces nothing: the browser already reads that title.
// The new page sets its title after it renders (later still for a lazy
// route), so the title as it stood when the path changed is the old page's,
// and is never announced.
function RouteAnnouncer({ pathname }: { pathname: string }) {
  const title = useDocumentTitle()
  const [at, setAt] = useState<{ pathname: string; staleTitle: string | null }>({ pathname, staleTitle: null })
  if (pathname !== at.pathname) setAt({ pathname, staleTitle: title })
  const announce = at.staleTitle !== null && title !== at.staleTitle
  return <VisuallyHidden role="status">{announce ? title : ''}</VisuallyHidden>
}

// Signing out discards this device's unsaved drafts (src/drafts/store.ts),
// so when there are any it asks first, saying how many. The menu ends with the
// build id, so a report from the field can name the version
// (engineering-rigour.md WI-9).
function PersonMenu({ person, onSignOut }: { person: Person; onSignOut: () => void }) {
  const roles = person.roles.length > 0 ? person.roles.join(', ') : 'No role yet'
  const [unsaved, setUnsaved] = useState(0)
  return (
    <Menu position="bottom-end" width={220} onClose={() => setUnsaved(0)}>
      <Menu.Target>
        <Button variant="subtle" size="compact-md" maw={180}>
          <Text truncate="end" inherit>
            {person.name ?? 'You'}
          </Text>
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>{roles}</Menu.Label>
        {unsaved > 0 ? (
          <Stack gap={4} p="xs">
            <Text size="xs" c="dimmed">
              {unsaved === 1
                ? 'Signing out discards 1 unsaved entry on this device.'
                : `Signing out discards ${unsaved} unsaved entries on this device.`}
            </Text>
            <Group gap={4} wrap="nowrap">
              <Button size="compact-sm" color="red" onClick={onSignOut}>
                Yes, sign out
              </Button>
              <Button size="compact-sm" variant="default" onClick={() => setUnsaved(0)}>
                No
              </Button>
            </Group>
          </Stack>
        ) : (
          <Menu.Item
            closeMenuOnClick={false}
            onClick={() => {
              const count = countDrafts()
              if (count > 0) setUnsaved(count)
              else onSignOut()
            }}
          >
            Sign out
          </Menu.Item>
        )}
        <Menu.Divider />
        <Text component="div" size="xs" c="dimmed" px="sm" py={4}>
          {buildLabel(BUILD)}
        </Text>
      </Menu.Dropdown>
    </Menu>
  )
}
