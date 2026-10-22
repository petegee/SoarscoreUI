// Accepting or rejecting the draw (kanban/in-progress/draw-review.md WI-5).
// Each is one command, sent only after the organiser confirms.

import { Alert, Button, Group, Stack, Text, Textarea } from '@mantine/core'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { isAccepted, isOperationalNote } from './draw'
import { explainCommandFailure } from './explainCommand'
import { useAcceptDraw, useRejectDraw } from './queries'

type Step = 'idle' | 'accepting' | 'rejecting'

export function DrawDecision({ competitionId, phase }: { competitionId: string; phase: Schema<'Phase'> }) {
  const [step, setStep] = useState<Step>('idle')
  const [reason, setReason] = useState('')
  const accept = useAcceptDraw(competitionId)
  const reject = useRejectDraw(competitionId)
  const accepted = isAccepted(phase)

  if (step === 'accepting') {
    // Only breaches are kept on the record as warnings; the blue operational
    // notes are information (draw-group-size review, 2026-10-23).
    const warnings = (phase.warnings ?? []).filter((warning) => !isOperationalNote(warning.code))
    return (
      <Alert color="blue" title="Accept this draw?" role="group">
        <Stack gap="sm">
          <Text size="sm">
            Scores can be entered once it's accepted. Entries close: no one else can be entered,
            though competitors can still withdraw.
          </Text>
          {warnings.length > 0 && (
            <Stack gap={4}>
              <Text size="sm">
                This draw carries {warnings.length} {warnings.length === 1 ? 'warning' : 'warnings'} —
                accepting keeps {warnings.length === 1 ? 'it' : 'them'} on the record:
              </Text>
              {/* A fixed list for this phase; the position disambiguates repeats. */}
              {warnings.map((warning, index) => (
                <Text key={`${warning.code}|${index}`} size="sm">
                  {warning.message}
                </Text>
              ))}
            </Stack>
          )}
          {accept.isError && (
            <Text size="sm" c="red" role="alert">
              {explainCommandFailure(accept.error)}
            </Text>
          )}
          <Group gap="xs">
            <Button
              loading={accept.isPending}
              onClick={() => accept.mutate(undefined, { onSuccess: () => setStep('idle') })}
            >
              Yes, accept
            </Button>
            <Button variant="default" onClick={() => setStep('idle')}>
              No
            </Button>
          </Group>
        </Stack>
      </Alert>
    )
  }

  if (step === 'rejecting') {
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!reason.trim()) return
          reject.mutate(reason.trim(), {
            onSuccess: () => {
              setReason('')
              setStep('idle')
            },
          })
        }}
      >
        <Alert color="red" title="Reject this draw?" role="group">
          <Stack gap="sm">
            <Text size="sm">
              The draw is discarded{accepted && ' and entries reopen'}. You can then draw again.
            </Text>
            <Textarea
              label="Why"
              description="Kept with the competition's record"
              required
              autosize
              minRows={2}
              value={reason}
              onChange={(event) => setReason(event.currentTarget.value)}
            />
            {reject.isError && (
              <Text size="sm" c="red" role="alert">
                {explainCommandFailure(reject.error)}
              </Text>
            )}
            <Group gap="xs">
              <Button type="submit" color="red" disabled={!reason.trim()} loading={reject.isPending}>
                Reject the draw
              </Button>
              <Button variant="default" onClick={() => setStep('idle')}>
                Keep it
              </Button>
            </Group>
          </Stack>
        </Alert>
      </form>
    )
  }

  return (
    <Stack gap="xs">
      {accepted ? (
        <Text size="sm">
          This draw is accepted, so scores can be entered against it. It can still be rejected
          until the first score is entered.
        </Text>
      ) : (
        <Text size="sm">Review the groups below, then accept the draw or reject it and draw again.</Text>
      )}
      <Group gap="xs">
        {!accepted && <Button onClick={() => setStep('accepting')}>Accept…</Button>}
        <Button variant={accepted ? 'light' : 'default'} color="red" onClick={() => setStep('rejecting')}>
          Reject…
        </Button>
      </Group>
    </Stack>
  )
}
