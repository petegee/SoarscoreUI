// Accepting or rejecting the draw (draw-review.md WI-5).
// Each is one command, sent only after the organiser confirms.

import { Button, Group, Stack, Text, Textarea } from '@mantine/core'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { isAccepted, isOperationalNote } from './draw'
import { explainCommandFailure } from '../common/explainCommand'
import { InlineConfirm } from '../shell/InlineConfirm'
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
      <InlineConfirm
        title="Accept this draw?"
        errors={[accept.isError && explainCommandFailure(accept.error)]}
        confirm={{ label: 'Yes, accept' }}
        pending={accept.isPending}
        onConfirm={() => accept.mutate(undefined, { onSuccess: () => setStep('idle') })}
        onCancel={() => setStep('idle')}
      >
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
      </InlineConfirm>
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
        <InlineConfirm
          title="Reject this draw?"
          color="red"
          errors={[reject.isError && explainCommandFailure(reject.error)]}
          confirm={{ label: 'Reject the draw', color: 'red' }}
          cancelLabel="Keep it"
          submit
          disabled={!reason.trim()}
          pending={reject.isPending}
          onCancel={() => setStep('idle')}
        >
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
        </InlineConfirm>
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
