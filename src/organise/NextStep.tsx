// The link at the foot of a setup page to the next one
// (organiser-single-menu.md WI-2). A shortcut only: it is always offered and
// nothing depends on following it (law 6).

import { Box } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { DIRECTOR_GROUPS } from '../shell/directorPages'
import { AnchorLink } from '../shell/links'

const [setUp, run] = DIRECTOR_GROUPS
const STEPS = [...setUp.pages, run.pages[0]]

export function NextStep({ after }: { after: (typeof setUp.pages)[number]['path'] }) {
  const { competitionId } = useParams({ strict: false })
  const next = STEPS[STEPS.findIndex((step) => step.path === after) + 1]
  if (!next || !competitionId) return null
  return (
    <Box>
      <AnchorLink to={next.to} params={{ competitionId }}>
        Next: {next.label} →
      </AnchorLink>
    </Box>
  )
}
