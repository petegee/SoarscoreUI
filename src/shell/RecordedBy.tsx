// Who a ruling is recorded as (organiser-day-board.md): the signed-in
// person's name, or a name typed in when the sign-in carries none, as
// FinaliseCompetition does. The engine keeps it with the ruling.

import { Text, TextInput } from '@mantine/core'
import { useState } from 'react'

/** The name a ruling is recorded as, and the field that shows or asks for it. */
export function useRecordedBy(personName: string | null | undefined) {
  const [typed, setTyped] = useState('')
  const by = (personName ?? typed).trim()
  const field = personName ? (
    <Text size="sm" c="dimmed">
      {`Recorded as ${personName}.`}
    </Text>
  ) : (
    <TextInput
      label="Your name"
      description="Kept with the ruling"
      value={typed}
      onChange={(event) => setTyped(event.currentTarget.value)}
      maw={280}
    />
  )
  return { by, field, reset: () => setTyped('') }
}
