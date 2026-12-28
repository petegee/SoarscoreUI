// The draw's warnings, those of one code together (draw-warnings-grouped.md
// WI-2): the first as the engine wrote it, the rest a press away. Used by the
// draw review and by its accept step.

import { Box, Button, Collapse, Stack, Text } from '@mantine/core'
import { useId, useState } from 'react'
import type { Schema } from '../api/client'
import { groupByCode } from './draw'

export function WarningList({ warnings }: { warnings: Schema<'Advisory'>[] }) {
  return (
    <Stack gap="xs">
      {groupByCode(warnings).map((group) => (
        <WarningGroup key={group[0]?.code} warnings={group} />
      ))}
    </Stack>
  )
}

/** Warnings of one code. */
function WarningGroup({ warnings }: { warnings: Schema<'Advisory'>[] }) {
  const [open, setOpen] = useState(false)
  const firstId = useId()
  const restId = useId()
  const [first, ...rest] = warnings
  if (!first) return null
  return (
    <Box>
      <Text id={firstId} size="sm">
        {first.message}
      </Text>
      {rest.length > 0 && (
        <>
          <Collapse expanded={open} keepMounted={false} id={restId}>
            <Stack gap="2xs" mt="2xs">
              {/* A fixed list for this phase; the position disambiguates repeats. */}
              {rest.map((warning, index) => (
                <Text key={index} size="sm">
                  {warning.message}
                </Text>
              ))}
            </Stack>
          </Collapse>
          <Button
            mt="2xs"
            size="compact-sm"
            variant="default"
            aria-expanded={open}
            aria-controls={restId}
            aria-describedby={firstId}
            onClick={() => setOpen(!open)}
          >
            {open ? 'Show fewer' : `Show ${rest.length} more like this`}
          </Button>
        </>
      )}
    </Box>
  )
}
