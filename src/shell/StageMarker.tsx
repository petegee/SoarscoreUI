// The header's stage marker (director-shell-run-the-day.md WI-2): the four
// steps, with the current one named. It reads `/competition` and reports what
// it says — a label, never a gate (law 6). Shown for an organiser inside a
// competition; it renders nothing while the record loads.

import { Group, Text } from '@mantine/core'
import { Fragment } from 'react'
import { useCompetitionRecord } from '../common/queries'
import { competitionStage, STAGE_LABEL, STAGE_STEPS } from './stage'

export function StageMarker({ competitionId }: { competitionId: string }) {
  const record = useCompetitionRecord(competitionId)
  const competition = record.data?.competition
  if (!competition) return null
  const stage = competitionStage(competition)

  return (
    <Group gap="2xs" wrap="nowrap" component="nav" aria-label="Competition stage">
      <Text size="xs" c="dimmed">
        Stage
      </Text>
      {STAGE_STEPS.map((step, index) => (
        <Fragment key={step}>
          {index > 0 && (
            <Text size="xs" c="dimmed" aria-hidden>
              ›
            </Text>
          )}
          <Text
            size="sm"
            fw={step === stage ? 700 : undefined}
            c={step === stage ? undefined : 'dimmed'}
            aria-current={step === stage ? 'step' : undefined}
          >
            {STAGE_LABEL[step]}
          </Text>
        </Fragment>
      ))}
    </Group>
  )
}
