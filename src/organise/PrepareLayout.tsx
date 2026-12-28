// The Prepare section's frame (director-prepare-and-draw.md WI-1): a sub-menu
// of its pages on the left, the page itself on the right. It is a pathless
// layout route, so Draw, Run the day, Close and History stay direct children
// of the competition and do not carry this sub-menu.
//
// At `md` and up the sub-menu sits beside the page; on a phone it stacks above
// it. The pages set their own titles; this layout titles nothing.

import { Grid, Stack } from '@mantine/core'
import { Outlet, useParams, useRouterState } from '@tanstack/react-router'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { NavLinkLink } from '../shell/links'
import { OrganisersOnly } from '../shell/notices'
import { PREPARE_PAGES } from './preparePages'

export function PrepareLayout() {
  const person = usePerson()
  const { competitionId } = useParams({ strict: false })
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  if (!isOrganiser(person)) return <OrganisersOnly />

  const id = competitionId ?? ''
  const base = `/competitions/${id}/`
  return (
    <Grid gap="lg">
      <Grid.Col span={{ base: 12, md: 3 }}>
        <Stack gap={0} component="nav" aria-label="Prepare">
          {PREPARE_PAGES.map((page) => (
            <NavLinkLink
              key={page.to}
              to={page.to}
              params={{ competitionId: id }}
              label={page.label}
              active={pathname === base + page.path}
              // The router marks a link current by prefix unless told not to,
              // and Details & settings is a prefix of the others
              // (screen-polish.md WI-1).
              activeOptions={{ exact: true }}
            />
          ))}
        </Stack>
      </Grid.Col>
      <Grid.Col span={{ base: 12, md: 9 }}>
        <Outlet />
      </Grid.Col>
    </Grid>
  )
}
