// Completing one task-round (the organiser's act on that task-round's
// results page). Sent only after confirming: afterwards no new pilots can
// be entered until an organiser reopens it. The competition re-read
// settles the badge (law 7).

import { Alert, Button, Group, Stack, Text } from '@mantine/core'
import { useState } from 'react'
import { explainCommandFailure } from '../common/explainCommand'
import type { TaskRoundRef } from '../common/taskRounds'
import { useCompleteTaskRound } from './queries'

export function CompleteTaskRound({ target, label }: { target: TaskRoundRef; label: string }) {
  const [confirming, setConfirming] = useState(false)
  const complete = useCompleteTaskRound(target.competitionId)

  if (!confirming) {
    return (
      <Button size="xs" variant="light" onClick={() => setConfirming(true)}>
        Complete…
      </Button>
    )
  }

  return (
    <Alert color="blue" title={`Complete ${label}?`} role="group">
      <Stack gap="sm">
        <Text size="sm">
          No new pilots can be entered for it afterwards. Scores already entered stay as they are.
        </Text>
        {complete.isError && (
          <Text size="sm" c="red" role="alert">
            {explainCommandFailure(complete.error)}
          </Text>
        )}
        <Group gap="xs">
          <Button
            loading={complete.isPending}
            onClick={() => complete.mutate(target, { onSuccess: () => setConfirming(false) })}
          >
            Yes, complete
          </Button>
          <Button variant="default" onClick={() => setConfirming(false)}>
            No
          </Button>
        </Group>
      </Stack>
    </Alert>
  )
}
