// The detailed results page: the competition's full matrix on its own URL,
// reached from the results page. Live while provisional, fixed once finalised
// (detailed-view-in-progress.md).

import { Stack } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useCompetitionRecord } from '../common/queries'
import { AnchorLink } from '../shell/links'
import { LoadFailed, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { usePollInterval } from '../common/queries'
import { DetailedResults } from './DetailedResults'

export function DetailedResultsPage() {
  const { competitionId } = useParams({ from: '/competitions/$competitionId/results/detailed' })
  const poll = usePollInterval()
  const record = useCompetitionRecord(competitionId)
  usePageTitle('Detailed results')

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (!record.data) return <PageLoader label="Loading the detailed results…" />

  return (
    <Stack gap="md">
      <AnchorLink to="/competitions/$competitionId/results" params={{ competitionId }} size="sm">
        ← Results
      </AnchorLink>
      <DetailedResults competitionId={competitionId} poll={poll} />
    </Stack>
  )
}
