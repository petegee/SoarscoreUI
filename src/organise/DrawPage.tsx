// A competition's draw: make it, review it, then accept or reject it
// (kanban/in-progress/draw-review.md WI-2 to WI-5). Accepting is what lets
// entries open, so the organiser sees the groups, their fairness and any
// protection breaches before deciding.

import { Alert, Badge, Group, Stack, Text, Title } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import type { Schema } from '../api/client'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { AnchorLink } from '../shell/links'
import { LoadFailed, OrganisersOnly, PageLoader } from '../shell/notices'
import { DrawDecision } from './DrawDecision'
import { DrawReview } from './DrawReview'
import { isAccepted, livePhase } from './draw'
import { MakeDrawForm } from './MakeDrawForm'
import { useCompetitionRecord, useRoster } from './queries'

export function DrawPage() {
  const { competitionId } = useParams({ from: '/competitions/$competitionId/organise/draw' })
  const person = usePerson()
  if (!isOrganiser(person)) return <OrganisersOnly />
  return <Draw competitionId={competitionId} />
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
        <AnchorLink to="/competitions/$competitionId/organise" params={{ competitionId }} size="sm">
          ← Setup
        </AnchorLink>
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
        <>
          <DrawWarnings warnings={phase.warnings ?? []} />
          <DrawDecision competitionId={competitionId} phase={phase} />
          <DrawReview
            competitionId={competitionId}
            competition={competition}
            phase={phase}
            roster={roster.data}
          />
        </>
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
function DrawWarnings({ warnings }: { warnings: Schema<'DrawWarning'>[] }) {
  const operational = warnings.filter((warning) =>
    /(^|\.)(operationalGroups|targetGroupSizeTooLarge)$/.test(warning.code),
  )
  const breaches = warnings.filter(
    (warning) => !/(^|\.)(operationalGroups|targetGroupSizeTooLarge)$/.test(warning.code),
  )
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
