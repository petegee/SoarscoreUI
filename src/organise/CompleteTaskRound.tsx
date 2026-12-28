// Completing one task-round (the organiser's act, moved to Run the day by
// director-shell-run-the-day.md WI-9). Sent only after confirming: afterwards
// no new pilots can be entered until an organiser reopens it. The competition
// re-read settles the badge (law 7).

import { Button, Text } from '@mantine/core'
import { useState } from 'react'
import { explainCommandFailure } from '../common/explainCommand'
import type { TaskRoundRef } from '../common/taskRounds'
import { InlineConfirm } from '../shell/InlineConfirm'
import { useCompleteTaskRound } from './queries'

export function CompleteTaskRound({ target, label }: { target: TaskRoundRef; label: string }) {
  const [confirming, setConfirming] = useState(false)
  const complete = useCompleteTaskRound(target.competitionId)

  if (!confirming) {
    return (
      // Its own width in the actions column (screen-polish.md WI-5).
      <Button size="xs" variant="light" onClick={() => setConfirming(true)} style={{ alignSelf: 'flex-start' }}>
        Complete…
      </Button>
    )
  }

  return (
    <InlineConfirm
      title={`Complete ${label}?`}
      errors={[complete.isError && explainCommandFailure(complete.error)]}
      confirm={{ label: 'Yes, complete' }}
      pending={complete.isPending}
      onConfirm={() => complete.mutate(target, { onSuccess: () => setConfirming(false) })}
      onCancel={() => setConfirming(false)}
    >
      <Text size="sm">No new pilots can be entered for it afterwards. Scores already entered stay as they are.</Text>
    </InlineConfirm>
  )
}
