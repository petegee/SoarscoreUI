// A score read refused by design, as the state it is (D5): what the results
// are waiting on for everyone, and for organisers what to do, with a link to
// the screen where it's done (organiser-day-board.md WI-7).

import { Alert, Stack, Text } from '@mantine/core'
import { withParameterLabels, type ClassParameter } from '../common/parameterLabels'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { ButtonLink } from '../shell/links'
import type { ScoreRefusal } from './refusals'

export function RefusalNotice({
  refusal,
  competitionId,
  params,
}: {
  refusal: ScoreRefusal
  competitionId: string
  /** The adopted class definition's parameters, so engine details name labels, not slugs. */
  params?: readonly ClassParameter[]
}) {
  const person = usePerson()
  return (
    <Alert color="yellow" title={refusal.title} role="group">
      <Stack gap="xs" align="flex-start">
        <Text size="sm">{refusal.waiting}</Text>
        {isOrganiser(person) && (
          <>
            <Text size="sm">
              <strong>To fix it:</strong> {refusal.fix}
            </Text>
            {refusal.detail && (
              <Text size="sm" c="dimmed">
                SoarScore says: {withParameterLabels(refusal.detail, params)}
              </Text>
            )}
            <FixLink fixAt={refusal.fixAt} competitionId={competitionId} />
          </>
        )}
      </Stack>
    </Alert>
  )
}

function FixLink({ fixAt, competitionId }: { fixAt: ScoreRefusal['fixAt']; competitionId: string }) {
  switch (fixAt) {
    case 'day':
      return (
        <ButtonLink to="/competitions/$competitionId/organise/day" params={{ competitionId }} size="xs" variant="light">
          Open the day board
        </ButtonLink>
      )
    case 'score':
      return (
        <ButtonLink to="/competitions/$competitionId/score" params={{ competitionId }} size="xs" variant="light">
          Open Score
        </ButtonLink>
      )
    case 'setup':
      return (
        <ButtonLink to="/competitions/$competitionId/organise" params={{ competitionId }} size="xs" variant="light">
          Open Organise
        </ButtonLink>
      )
  }
}
