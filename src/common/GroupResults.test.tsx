import { MantineProvider } from '@mantine/core'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { GroupResults } from './GroupResults'

type Result = Schema<'CompetitorTaskResultView'>

const result = (competitor: string, over: Partial<Result> = {}): Result => ({
  competitorRef: { value: competitor },
  role: 'Original',
  state: 'Valid',
  rawScore: 1000,
  preNormalisationScore: 16,
  awaitingCapture: [],
  flights: [],
  warnings: [],
  referenceOnly: false,
  ...over,
})

function show(scores: Schema<'GroupScoreView'>) {
  const byId = new Map([
    [
      'k-joe',
      { competitorRef: { value: 'k-joe' }, name: 'Joe', number: 77 } as unknown as Schema<'CompetitionRosterEntry'>,
    ],
  ])
  render(
    <MantineProvider>
      <GroupResults
        title="Group 6"
        members={['k-joe']}
        scores={scores}
        byId={byId}
        task={undefined}
        metrics={[]}
        metricRefs={[]}
      />
    </MantineProvider>,
  )
}

describe('a group with a dummy', () => {
  it('shows the dummy last, labelled and reference only, and flags the group while it waits', () => {
    show({
      groupRef: { value: 'g-6' },
      winnerRef: { value: 'k-joe' },
      validCount: 1,
      isAnnulled: false,
      awaitingDummy: true,
      results: [
        result('k-joe'),
        result('', { label: 'Dummy A', referenceOnly: true, rawScore: 437.5, preNormalisationScore: 7 }),
      ],
    })

    const rows = screen.getAllByRole('row')
    expect(rows).toHaveLength(3) // header, Joe, the dummy
    expect(rows[2]).toHaveTextContent('Dummy A')
    expect(rows[2]).toHaveTextContent('Reference only')
    expect(rows[1]).not.toHaveTextContent('Reference only')
    expect(screen.getByText("Waiting for the dummy's flight")).toBeInTheDocument()
  })

  it('does not flag a group whose dummy has flown', () => {
    show({
      groupRef: { value: 'g-6' },
      winnerRef: null,
      validCount: 1,
      isAnnulled: false,
      awaitingDummy: false,
      results: [result('k-joe')],
    })
    expect(screen.queryByText("Waiting for the dummy's flight")).not.toBeInTheDocument()
  })
})
