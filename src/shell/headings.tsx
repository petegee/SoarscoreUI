// One look for each role a heading plays, whatever its level in the outline
// (shared-status-and-headings.md WI-2). The screen's own title leads; the
// competition name above it (CompetitionLayout) is context, and smaller.

import { Group, Stack, Title } from '@mantine/core'
import type { ReactNode } from 'react'

/** A screen's own title: level 1 outside a competition, level 2 inside one. */
export function PageTitle({ order = 2, children }: { order?: 1 | 2; children: ReactNode }) {
  return (
    <Title order={order} size="h3">
      {children}
    </Title>
  )
}

/** A part of a screen; `sub` for a part of such a part. `order` is its place in the outline. */
export function SectionTitle({
  order = 3,
  sub = false,
  id,
  children,
}: {
  order?: 2 | 3 | 4 | 5
  sub?: boolean
  id?: string
  children: ReactNode
}) {
  return (
    <Title order={order} size={sub ? 'h5' : 'h4'} id={id}>
      {children}
    </Title>
  )
}

/** The page title with what sits around it: the way back, a status, a line or two below. */
export function PageHeader({
  title,
  order,
  back,
  aside,
  children,
}: {
  title: ReactNode
  order?: 1 | 2
  back?: ReactNode
  /** Beside the title, at the right: a status badge. */
  aside?: ReactNode
  children?: ReactNode
}) {
  const heading = <PageTitle order={order}>{title}</PageTitle>
  return (
    <Stack gap="2xs">
      {back}
      {aside ? (
        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
          {heading}
          {aside}
        </Group>
      ) : (
        heading
      )}
      {children}
    </Stack>
  )
}
