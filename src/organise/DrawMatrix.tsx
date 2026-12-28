// Who meets who in the live draw, GliderScore-style (draw fairness): the
// engine's pairwise counts laid out as a grid. Rows and columns are the
// field in competitor-number order; each cell is how often that pair shares
// a group. The grid is the same data as the summary above it — it only lays
// it out so an organiser can see, for example, whether the same pilots keep
// meeting each other.

import { Box, Stack, Table, Text } from '@mantine/core'
import type { Schema } from '../api/client'
import { meetingLookup, pairKey } from './draw'

type Matrix = Schema<'DrawMatrixView'>

export function MeetingMatrix({
  matrix,
  label,
  tableLabel = 'Meetings per pair',
}: {
  matrix: Matrix
  /** "Tama", by competitor id, for headers, tooltips and pair lists. */
  label: (id: string | undefined) => string
  /** Accessible name for the grid; named per task where several are shown. */
  tableLabel?: string
}) {
  const pilots = [...matrix.pilots]
    .filter((pilot) => !pilot.withdrawn)
    .sort((a, b) => a.competitorNumber - b.competitorNumber)
  const lookup = meetingLookup(matrix)

  if (pilots.length < 2) {
    return (
      <Text size="sm" c="dimmed">
        Not enough competitors to compare pairs.
      </Text>
    )
  }

  const ids = pilots.map((pilot) => pilot.competitorRef.value)
  const { minMeetings, maxMeetings } = matrix
  const spread = maxMeetings - minMeetings

  const meetings = (a: string | undefined, b: string | undefined): number | null => {
    if (a === undefined || b === undefined || a === b) return null
    return lookup.get(pairKey(a, b)) ?? 0
  }

  // Pairs that meet most often, for spotting an unfair draw at a glance. The
  // grid below holds the same pairs; this list just names the standouts.
  const topPairs = [...lookup.entries()]
    .filter(([, count]) => count === maxMeetings)
    .map(([key, count]) => {
      const [a, b] = key.split('|')
      const [first, second] = label(a).localeCompare(label(b)) <= 0 ? [a, b] : [b, a]
      return { a: first, b: second, count }
    })
    .sort((x, y) => label(x.a).localeCompare(label(y.a)) || label(x.b).localeCompare(label(y.b)))
  const shownPairs = topPairs.slice(0, 10)

  return (
    <Stack gap="xs">
      <Text size="sm" fw={500}>
        Who meets who
      </Text>
      <Text size="sm" c="dimmed">
        Rows and columns are competitors; each cell is how many times that pair shares a group. Read a row to see one
        pilot&apos;s meetings.
      </Text>
      <Box style={{ overflowX: 'auto' }}>
        <Table withTableBorder verticalSpacing="3xs" horizontalSpacing="2xs" w="auto" aria-label={tableLabel}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th scope="col" style={{ position: 'sticky', left: 0, zIndex: 2 }}>
                <span className="sr-only">Competitor</span>
              </Table.Th>
              {pilots.map((pilot) => (
                <Table.Th
                  key={pilot.competitorRef.value}
                  scope="col"
                  title={label(pilot.competitorRef.value)}
                  style={{ textAlign: 'center', verticalAlign: 'bottom', maxWidth: 76 }}
                >
                  <Text size="xs" fw={600} style={{ overflowWrap: 'anywhere', textAlign: 'center', lineHeight: 1.2 }}>
                    {label(pilot.competitorRef.value)}
                  </Text>
                </Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {pilots.map((row) => (
              <Table.Tr key={row.competitorRef.value}>
                <Table.Th
                  scope="row"
                  title={label(row.competitorRef.value)}
                  style={{
                    position: 'sticky',
                    left: 0,
                    zIndex: 1,
                    whiteSpace: 'nowrap',
                    fontWeight: 500,
                  }}
                >
                  {label(row.competitorRef.value)}
                </Table.Th>
                {ids.map((columnId) => {
                  const rowId = row.competitorRef.value
                  if (rowId === columnId) {
                    return (
                      <Table.Td key={columnId ?? ''} style={{ textAlign: 'center' }} aria-label="Same competitor">
                        —
                      </Table.Td>
                    )
                  }
                  const count = meetings(rowId, columnId) ?? 0
                  const standout = spread > 0 && count === maxMeetings
                  const intensity = spread > 0 ? (count - minMeetings) / spread : 0
                  return (
                    <Table.Td
                      key={columnId ?? ''}
                      title={`${label(rowId)} and ${label(columnId)} meet ${count === 1 ? 'once' : `${count} times`}`}
                      style={{
                        textAlign: 'center',
                        fontWeight: standout ? 700 : undefined,
                        backgroundColor:
                          intensity > 0 ? `rgba(250, 176, 5, ${(0.08 + intensity * 0.3).toFixed(2)})` : undefined,
                      }}
                    >
                      {count}
                    </Table.Td>
                  )
                })}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      {spread > 0 && shownPairs.length > 0 ? (
        <Text size="sm" aria-label="Pairs meeting most often">
          Meet most often ({maxMeetings} {maxMeetings === 1 ? 'time' : 'times'}):{' '}
          {shownPairs.map(({ a, b }) => `${label(a)} and ${label(b)}`).join('; ')}
          {topPairs.length > shownPairs.length && `, and ${topPairs.length - shownPairs.length} more`}
        </Text>
      ) : (
        <Text size="sm" c="dimmed">
          Every pair meets the same number of times.
        </Text>
      )}
    </Stack>
  )
}
