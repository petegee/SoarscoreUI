// The detailed results page: the competition's full matrix on its own URL,
// reached from the results page. Live while provisional, fixed once finalised
// (detailed-view-in-progress.md).

import { Badge, Group, Stack, Text } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useCompetitionRecord } from '../common/queries'
import { AnchorLink } from '../shell/links'
import { LoadFailed, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { usePollInterval } from '../common/queries'
import { DetailedResults } from './DetailedResults'
import { allRoundsClosed } from '../common/taskRounds'
import { latestFinalisation } from '../common/standings'

export function DetailedResultsPage() {
  const { competitionId } = useParams({ from: '/competitions/$competitionId/results/detailed' })
  const poll = usePollInterval()
  const record = useCompetitionRecord(competitionId)
  usePageTitle('Detailed results')

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (!record.data) return <PageLoader label="Loading the detailed results…" />

  const finalisation = latestFinalisation(record.data.competition.finalisations)
  const allClosed = allRoundsClosed(record.data.competition)
  return (
    <Stack gap="md">
      <AnchorLink to="/competitions/$competitionId/results" params={{ competitionId }} size="sm">
        ← Standings
      </AnchorLink>
      {!finalisation && (
        <Group gap={6}>
          <Badge color="orange" variant="light">
            Provisional
          </Badge>
          {!allClosed && <Text size="sm">As recorded so far. Results change as scores come in.</Text>}
        </Group>
      )}
      <DetailedResults competitionId={competitionId} poll={poll} />
    </Stack>
  )
}
