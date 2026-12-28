// The frame around every signed-in page (app-shell-and-navigation.md WI-3).
// Which navigation depends on the person's hat (competitor-shell.md WI-4,
// director-shell-run-the-day.md WI-3, persona-viewports.md): a person who is
// own-first for the competition in the URL gets a phone-first competitor frame
// — a bottom tab bar and no burger; an organiser inside a competition gets the
// director frame — a laptop-first left sidebar shaped by the competition's
// lifecycle, a stage marker in the header, and, on a phone, the same bottom bar a competitor gets (the burger holds the rest); and
// everyone else gets the side-navigation frame.
//
// One AppShell serves all three, with a stable key on `<AppShell.Main>`:
// switching hats must not remount the page (and lose a half-typed form) while
// the competition's record loads.

import { AppShell, Box, Burger, Button, Group, Menu, NavLink, Stack, Text, VisuallyHidden } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { Outlet, useParams, useRouterState } from '@tanstack/react-router'
import { useState } from 'react'
import { useCompetitionRecord } from '../common/queries'
import { countDrafts } from '../drafts/store'
import { usePerson, useSignOut } from '../session/person'
import type { Person } from '../session/useSession'
import { isLiveCompetitor, isOrganiser, ownFirst } from './access'
import { BUILD, buildLabel } from './buildId'
import { CompetitorTabs } from './CompetitorTabs'
import { DIRECTOR_AREAS, DIRECTOR_SECTIONS, GLOBAL_PAGES } from './directorPages'
import { AnchorLink, NavLinkLink } from './links'
import { Logo } from './Logo'
import { useDocumentTitle } from './pageTitle'
import { StageMarker } from './StageMarker'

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
  const director = competitionId !== undefined && isOrganiser(person)
  const organiser = isOrganiser(person)

  return (
    <AppShell
      header={{ height: 56 }}
      navbar={competitor ? undefined : { width: 220, breakpoint: 'sm', collapsed: { mobile: !navOpen } }}
      // The competitor bar shows at every width; the director bar is a phone
      // bar only, so above `sm` its reserved height collapses to zero — else
      // `hiddenFrom="sm"` leaves a dead band the height still reserves.
      footer={competitor ? { height: 64 } : director ? { height: { base: 64, sm: 0 } } : undefined}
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
          {director && competitionId && (
            <Box visibleFrom="sm">
              <StageMarker competitionId={competitionId} />
            </Box>
          )}
          <PersonMenu person={person} onSignOut={signOut} />
        </Group>
      </AppShell.Header>

      {!competitor && (
        <AppShell.Navbar key="navbar" p="xs" aria-label="Main">
          {GLOBAL_PAGES.filter((page) => organiser || !page.path.startsWith('organise/')).map((page) => (
            <NavLinkLink
              key={page.to}
              to={page.to}
              label={page.label}
              // The landing route '/' renders the same list as '/competitions',
              // so the one exact global page reads as current on both.
              active={page.exact ? pathname === page.to || pathname === '/' : globalPageActive(pathname, page.path)}
              activeOptions={{ exact: page.exact }}
              onClick={nav.close}
            />
          ))}
          {director && competitionId && (
            <CompetitionDirectorNav
              competitionId={competitionId}
              competitionName={competition?.name}
              pathname={pathname}
              onChoose={nav.close}
            />
          )}
        </AppShell.Navbar>
      )}

      <AppShell.Main key="main">
        <Outlet />
      </AppShell.Main>

      {competitor && competitionId && (
        <AppShell.Footer key="footer">
          <CompetitorTabs competitionId={competitionId} />
        </AppShell.Footer>
      )}

      {director && competitionId && (
        <AppShell.Footer key="footer" hiddenFrom="sm">
          <CompetitorTabs
            competitionId={competitionId}
            hasDraw={competition !== undefined && isLiveCompetitor(person, competition)}
          />
        </AppShell.Footer>
      )}

      <RouteAnnouncer pathname={pathname} />
    </AppShell>
  )
}

/** Whether a global page's link reads as current: its own URL, or one beneath it. */
function globalPageActive(pathname: string, path: string): boolean {
  return pathname === `/${path}` || pathname.startsWith(`/${path}/`)
}

/** The competition being looked at, by name: its director sections, then its shared areas. */
function CompetitionDirectorNav({
  competitionId,
  competitionName,
  pathname,
  onChoose,
}: {
  competitionId: string
  competitionName: string | undefined
  pathname: string
  onChoose: () => void
}) {
  // The competition's page reads the same record, so this is the cache's copy.
  const record = useCompetitionRecord(competitionId)
  const name = competitionName ?? record.data?.competition.name
  const base = `/competitions/${competitionId}/`
  // The Prepare section spans its own sub-pages; Run the day keeps its detail
  // route under it; the rest match exactly (they don't prefix each other).
  const preparePaths = ['organise', 'organise/field', 'organise/teams']
  const sectionActive = (path: string) =>
    path === 'organise'
      ? preparePaths.some((sub) => pathname === base + sub)
      : path === 'organise/day'
        ? pathname === base + path || pathname.startsWith(`${base + path}/`)
        : pathname === base + path
  return (
    <>
      {/* A disclosure, not a link: Mantine 9.9 gives a NavLink with children aria-expanded, which an href-less <a> may not carry. */}
      <NavLink component="button" label={name ?? 'This competition'} defaultOpened childrenOffset="sm">
        {DIRECTOR_SECTIONS.map((section) => (
          <NavLinkLink
            key={section.to}
            to={section.to}
            params={{ competitionId }}
            label={section.label}
            active={sectionActive(section.path)}
            // Run the day keeps the detail route under it; the rest don't prefix each other.
            activeOptions={{ exact: section.path !== 'organise/day' }}
            onClick={onChoose}
          />
        ))}
      </NavLink>
      {DIRECTOR_AREAS.map((area) => (
        <NavLinkLink
          key={area.to}
          to={area.to}
          params={{ competitionId }}
          label={area.label}
          active={pathname === base + area.path || pathname.startsWith(`${base + area.path}/`)}
          onClick={onChoose}
        />
      ))}
    </>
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
          <Stack gap="2xs" p="xs">
            <Text size="xs" c="dimmed">
              {unsaved === 1
                ? 'Signing out discards 1 unsaved entry on this device.'
                : `Signing out discards ${unsaved} unsaved entries on this device.`}
            </Text>
            <Group gap="2xs" wrap="nowrap">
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
        <Text component="div" size="xs" c="dimmed" px="sm" py="2xs">
          {buildLabel(BUILD)}
        </Text>
      </Menu.Dropdown>
    </Menu>
  )
}
