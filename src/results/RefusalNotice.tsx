// A score read refused by design, as the state it is (D5): what the results
// are waiting on for everyone, and for organisers what to do, with the way to
// Organise. The screens that do it come with kanban/backlog/organiser-day-board.md.

import { Alert, Stack, Text } from '@mantine/core'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { ButtonLink } from '../shell/links'
import type { ScoreRefusal } from './refusals'

export function RefusalNotice({ refusal, competitionId }: { refusal: ScoreRefusal; competitionId: string }) {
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
                SoarScore says: {refusal.detail}
              </Text>
            )}
            <ButtonLink to="/competitions/$competitionId/organise" params={{ competitionId }} size="xs" variant="light">
              Open Organise
            </ButtonLink>
          </>
        )}
      </Stack>
    </Alert>
  )
}
