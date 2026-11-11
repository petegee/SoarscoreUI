// Reopening or annulling a task-round (organiser-day-board.md WI-2;
// director-shell-run-the-day.md WI-8): each its own command with its reason,
// asked in place (law 5). The engine's rule gates which of the two is offered
// (`mayAnnul`, `mayReopen`); the task-round's state decides, never the clock
// (law 6).

import { Button, Group, Text, Textarea } from '@mantine/core'
import { useState } from 'react'
import { explainCommandFailure } from '../common/explainCommand'
import type { DrawnTaskRound } from '../common/taskRounds'
import { InlineConfirm } from '../shell/InlineConfirm'
import { mayAnnul, mayReopen } from './day'
import { useTaskRoundRuling } from './queries'

export function TaskRoundRulings({ drawn, label }: { drawn: DrawnTaskRound; label: string }) {
  const [asking, setAsking] = useState<'/reopen-task-round' | '/annul-task-round' | null>(null)
  const [reason, setReason] = useState('')
  const [missingReason, setMissingReason] = useState(false)
  const ruling = useTaskRoundRuling(drawn.ref.competitionId)
  const state = drawn.taskRound.state

  const ask = (command: '/reopen-task-round' | '/annul-task-round') => {
    ruling.reset()
    setMissingReason(false)
    setReason('')
    setAsking(command)
  }

  if (asking === null) {
    if (!mayAnnul(state) && !mayReopen(state)) return null
    return (
      <Group gap="xs">
        {mayReopen(state) && (
          <Button size="xs" variant="light" onClick={() => ask('/reopen-task-round')} aria-label={`Reopen ${label}`}>
            Reopen…
          </Button>
        )}
        {mayAnnul(state) && (
          <Button
            size="xs"
            variant="light"
            color="red"
            onClick={() => ask('/annul-task-round')}
            aria-label={`Annul ${label}`}
          >
            Annul…
          </Button>
        )}
      </Group>
    )
  }

  const reopening = asking === '/reopen-task-round'
  const confirm = () => {
    if (!reason.trim()) {
      setMissingReason(true)
      return
    }
    setMissingReason(false)
    ruling.mutate({ command: asking, target: drawn.ref, reason: reason.trim() }, { onSuccess: () => setAsking(null) })
  }

  return (
    <InlineConfirm
      title={reopening ? `Reopen ${label}?` : `Annul ${label}?`}
      color={reopening ? 'blue' : 'red'}
      errors={[
        missingReason && 'Say why. The reason is kept as the ruling.',
        ruling.isError && explainCommandFailure(ruling.error),
      ]}
      confirm={{ label: reopening ? 'Yes, reopen' : 'Yes, annul', color: reopening ? undefined : 'red' }}
      pending={ruling.isPending}
      onConfirm={confirm}
      onCancel={() => setAsking(null)}
    >
      <Text size="sm">
        {reopening
          ? 'It goes back to drawn, so pilots can be entered again. Scores already entered stay as they are.'
          : 'It then counts for nothing in the results, and not towards dropped rounds or finalising. Scores entered stay on the record, and it can be reopened later.'}
      </Text>
      <Textarea
        label="Reason"
        description="Kept with the ruling"
        value={reason}
        onChange={(event) => setReason(event.currentTarget.value)}
        autosize
        minRows={2}
      />
    </InlineConfirm>
  )
}
