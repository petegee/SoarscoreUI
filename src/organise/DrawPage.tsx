// A competition's draw: make it, review it, then accept or reject it
// (draw-review.md WI-2 to WI-5). Accepting is what lets
// entries open, so the organiser sees the groups, their fairness and any
// protection breaches before deciding.

import { Alert, Badge, Box, Grid, Group, Stack, Text, Title } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import type { Schema } from '../api/client'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { LoadFailed, OrganisersOnly, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { DrawDecision } from './DrawDecision'
import { DrawReview } from './DrawReview'
import { isAccepted, isOperationalNote, livePhase } from './draw'
import { MakeDrawForm } from './MakeDrawForm'
import { useCompetitionRecord, useRoster } from '../common/queries'

export function DrawPage() {
  const { competitionId } = useParams({ from: '/competitions/$competitionId/organise/draw' })
  const person = usePerson()
  usePageTitle('Draw')
  if (!isOrganiser(person)) return <OrganisersOnly />
  return (
    <Stack gap="lg">
      <Draw competitionId={competitionId} />
    </Stack>
  )
}

function Draw({ competitionId }: { competitionId: string }) {
  const record = useCompetitionRecord(competitionId)
  const roster = useRoster(competitionId)

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (record.isPending || roster.isPending) return <PageLoader label="Loading the draw…" />

  const { competition } = record.data
  const phase = livePhase(competition)

  return (
    <Stack gap="lg">
      <Stack gap={4}>
        <Group justify="space-between" wrap="nowrap">
          <Title order={2} size="h3">
            Draw
          </Title>
          {phase &&
            (isAccepted(phase) ? (
              <Badge color="green">Accepted</Badge>
            ) : (
              <Badge color="yellow">Waiting for your decision</Badge>
            ))}
        </Group>
      </Stack>

      {!phase ? (
        <MakeDrawForm competitionId={competitionId} competition={competition} />
      ) : (
        // At `md` and up the evidence fills the width and the decision rail
        // sits beside it; on a phone the rail comes first, then the evidence
        // below, so every action is reachable without sideways scroll.
        <Grid gap="lg">
          <Grid.Col span={{ base: 12, md: 8 }} order={{ base: 2, md: 1 }}>
            <DrawReview competitionId={competitionId} competition={competition} phase={phase} roster={roster.data} />
          </Grid.Col>
          <Grid.Col span={{ base: 12, md: 4 }} order={{ base: 1, md: 2 }}>
            <Box pos="sticky" top={72}>
              <Stack gap="md">
                <DrawWarnings warnings={phase.warnings ?? []} />
                <DrawDecision competitionId={competitionId} phase={phase} />
              </Stack>
            </Box>
          </Grid.Col>
        </Grid>
      )}
    </Stack>
  )
}

/**
 * The draw's warnings, split by kind. Breaches of a class minimum — and
 * boundaries where back-to-back flying could not be avoided
 * (`drawPhase.backToBackUnavoidable`) — stay amber: accepting keeps them on
 * the record, so the accept step names them again. Operational notes (an
 * individually-scored class split for flying order, or a size larger than
 * the field drawing as one group) are blue information. The UI branches on
 * the code's suffix — the draw commands share them — never on the message.
 */
function DrawWarnings({ warnings }: { warnings: Schema<'Advisory'>[] }) {
  const operational = warnings.filter((warning) => isOperationalNote(warning.code))
  const breaches = warnings.filter((warning) => !isOperationalNote(warning.code))
  return (
    <>
      {breaches.length > 0 && (
        <Alert color="yellow" title="SoarScore drew this with warnings">
          <Stack gap={4}>
            {breaches.map((warning, index) => (
              <Text key={index} size="sm">
                {warning.message}
              </Text>
            ))}
          </Stack>
        </Alert>
      )}
      {operational.length > 0 && (
        <Alert color="blue" title="About these groups">
          <Stack gap={4}>
            {operational.map((warning, index) => (
              <Text key={index} size="sm">
                {warning.message}
              </Text>
            ))}
          </Stack>
        </Alert>
      )}
    </>
  )
}
