// Print score cards (score-cards-print.md WI-3): one card per pilot per drawn
// task-round, laid out for A4 landscape and printed from the browser. Read-only:
// it issues no command (law 5), and shows only what the engine's reads say
// (laws 3 and 4). For the Organiser and Contest Director, on a laptop (D-jobs
// in docs/jobs-to-be-done.md).

import { Alert, Button, Group, Select, SegmentedControl, Stack, Text } from '@mantine/core'
import { useParams, useRouter } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { useCompetitionRecord, useRoster } from '../common/queries'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { LoadFailed, OrganisersOnly, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { ScoreCardView } from './ScoreCardView'
import { buildCards, paginate, type CardPlace } from './scoreCards'
import { PageTitle } from '../shell/headings'
import { NextStep } from './NextStep'
import './scoreCards.css'

const ENTRY_ROUTE = '/competitions/$competitionId/score/$phase/$round/$taskRound/$competitorId' as const

export function ScoreCardsPage() {
  const { competitionId } = useParams({ from: '/competitions/$competitionId/organise/cards' })
  const person = usePerson()
  usePageTitle('Score cards')
  if (!isOrganiser(person)) return <OrganisersOnly />
  return (
    <Stack gap="lg">
      <ScoreCards competitionId={competitionId} />
      <NextStep after="organise/cards" />
    </Stack>
  )
}

/** "14 to 15 March 2026", or one day alone. */
function dates(start: string, end: string): string {
  const format = (iso: string) =>
    new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
  return start === end ? format(start) : `${format(start)} to ${format(end)}`
}

function ScoreCards({ competitionId }: { competitionId: string }) {
  const record = useCompetitionRecord(competitionId)
  const roster = useRoster(competitionId)
  const router = useRouter()
  const [pilot, setPilot] = useState<string | null>(null)
  const [perSheet, setPerSheet] = useState<'4' | '8'>('4')

  const set = useMemo(
    () => (record.data && roster.data ? buildCards(record.data.competition, roster.data.entries) : undefined),
    [record.data, roster.data],
  )

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (!set) return <PageLoader label="Loading the cards…" />

  const pilots = [...new Map(set.cards.map((c) => [c.place.competitorId, `${c.competitorNumber} ${c.name}`]))].map(
    ([value, label]) => ({ value, label }),
  )
  const shown = pilot ? set.cards.filter((c) => c.place.competitorId === pilot) : set.cards
  const sheets = paginate(shown, Number(perSheet))
  const header = {
    line: [set.competitionName, set.classDesignation, set.location, dates(set.startDate, set.endDate)]
      .filter(Boolean)
      .join(' · '),
  }
  const urlOf = (place: CardPlace) =>
    `${window.location.origin}${router.buildLocation({ to: ENTRY_ROUTE, params: place }).href}`

  return (
    <Stack gap="lg">
      <Stack gap="2xs">
        <PageTitle>Score cards</PageTitle>
        <Text size="sm" c="dimmed">
          One card for each pilot in each task-round, to give to the people timing. The QR code on a card opens that
          pilot's entry on the scorer's phone.
        </Text>
      </Stack>

      {set.cards.length === 0 ? (
        <Alert color="gray" title="No cards yet">
          Cards are made from an accepted draw. Make and accept the draw first.
        </Alert>
      ) : (
        <>
          <Group align="flex-end" gap="md" wrap="wrap">
            <Select
              label="Pilot"
              data={pilots}
              value={pilot}
              onChange={setPilot}
              placeholder="All pilots"
              clearable
              searchable
              w={280}
            />
            <Stack gap="2xs">
              <Text size="sm" fw={500}>
                Cards on each sheet
              </Text>
              <SegmentedControl
                aria-label="Cards on each sheet"
                value={perSheet}
                onChange={(value) => setPerSheet(value === '8' ? '8' : '4')}
                data={[
                  { value: '4', label: '4 (2 × 2)' },
                  { value: '8', label: '8 (4 × 2)' },
                ]}
              />
            </Stack>
            <Button onClick={() => window.print()}>
              Print {shown.length === 1 ? 'card' : `${shown.length} cards`}
            </Button>
          </Group>
          <Text size="sm" c="dimmed">
            {shown.length} {shown.length === 1 ? 'card' : 'cards'} on {sheets.length}{' '}
            {sheets.length === 1 ? 'sheet' : 'sheets'} of A4 landscape. Print at 100% with no margins added; the dashed
            lines are the cut lines.
          </Text>

          <div className="score-sheets-scroll">
            <div className="score-sheets">
              {sheets.map((cards, index) => (
                <section
                  key={cards[0]?.key ?? index}
                  className={`score-sheet${perSheet === '8' ? ' score-sheet--eight' : ''}`}
                  aria-label={`Sheet ${index + 1}`}
                >
                  {cards.map((card) => (
                    <ScoreCardView key={card.key} card={card} header={header} url={urlOf(card.place)} />
                  ))}
                </section>
              ))}
            </div>
          </div>
        </>
      )}
    </Stack>
  )
}
