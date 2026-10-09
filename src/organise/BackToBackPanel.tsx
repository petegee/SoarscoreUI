// Whether the draw may fly pilots back-to-back: the last group of one
// round and the first group of the next
// (kanban/in-progress/back-to-back-policy.md WI-1). Choosing is local; the
// page's one Save sends one /configure-back-to-back-policy (law 5).

import { Alert, Checkbox, Stack, Text, Title } from '@mantine/core'
import type { Schema } from '../api/client'
import { livePhase } from './draw'
import { explainCommandFailure } from './explainCommand'

export function BackToBackPanel({
  competition,
  prevent,
  saveError,
  onChange,
}: {
  competition: Schema<'Competition'>
  /** The draft: true keeps pilots out of back-to-back flying. */
  prevent: boolean
  saveError: unknown
  onChange: (prevent: boolean) => void
}) {
  const phase = livePhase(competition)

  if (phase !== undefined) {
    const saved = competition.allowBackToBacks ?? false
    return (
      <Stack gap="md">
        <Title order={2} size="h3">
          Back-to-back flights
        </Title>
        <Text size="sm">{saved ? 'Allowed.' : 'Prevented.'}</Text>
        <Text size="sm" c="dimmed">
          The draw has been made, so this choice would only shape the next draw. Reject the draw to draw
          again with a different choice.
        </Text>
      </Stack>
    )
  }

  return (
    <Stack gap="md">
      <Title order={2} size="h3">
        Back-to-back flights
      </Title>

      <Checkbox
        label="Prevent back-to-back flights"
        description="The draw keeps pilots out of the last group of one round and the first group of the next, where it can. Where it can't be avoided, the draw says so."
        checked={prevent}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />

      {saveError !== undefined && saveError !== null && (
        <Alert color="red" title="Couldn't save">
          {explainCommandFailure(saveError)}
        </Alert>
      )}
    </Stack>
  )
}
