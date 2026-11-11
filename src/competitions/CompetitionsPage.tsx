// Every competition, with a way into each area the person may use
// (app-shell-and-navigation.md WI-4), filtered and paged
// in the client (competitions-paging-and-filtering.md
// WI-2) — the list query takes no criteria.

import {
  Badge,
  Button,
  Card,
  Collapse,
  Fieldset,
  Group,
  Pagination,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  TextInput,
  Title,
} from '@mantine/core'
import { useId, useMemo, useState } from 'react'
import { usePerson } from '../session/person'
import { AREA_LABEL, areasFor, isOrganiser, type Area, type CompetitionSummary } from '../shell/access'
import { ButtonLink } from '../shell/links'
import { LoadFailed, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { formatDates, localToday, orderCompetitions, whenIs } from './dates'
import { classOptions, filterCompetitions, filtersActive, NO_FILTERS, type CompetitionFilters } from './filters'
import { AREA_PATH, classFilterLabel, competitionClassLabel, stateLabel } from './labels'
import { useCompetitions } from './useCompetitions'
import { useClassDefinitions } from '../common/queries'

/** Cards per page: enough to scan, few enough to stay phone-length. */
const PAGE_SIZE = 10

const CONTROL_LABEL = {
  first: 'First page',
  previous: 'Previous page',
  next: 'Next page',
  last: 'Last page',
} as const

export function CompetitionsPage() {
  usePageTitle('Competitions')
  const person = usePerson()
  const competitions = useCompetitions()
  const classes = useClassDefinitions({ enabled: (competitions.data?.length ?? 0) > 0 })

  const [filters, setFilters] = useState<CompetitionFilters>(NO_FILTERS)
  const [page, setPage] = useState(1)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const filtersId = useId()
  // The list cannot know its provenance (the competitor frame links to the
  // same `/competitions` URL), so the condition is the person: a competitor
  // (or any phone user) gets the filter bar folded, an organiser keeps it open
  // (competitor-shell.md WI-10). It stays open while any filter is active.
  const foldFilters = !isOrganiser(person)
  const showFilters = !foldFilters || filtersOpen || filtersActive(filters)

  const organiserId = person.personId?.value
  const ordered = useMemo(() => {
    const visible = filterCompetitions(competitions.data ?? [], filters, organiserId)
    return orderCompetitions(visible)
  }, [competitions.data, filters, organiserId])

  // Filtering can shrink the list under the page being read; the clamp keeps
  // the page honest without an extra state.
  const pageCount = Math.max(1, Math.ceil(ordered.length / PAGE_SIZE))
  const current = Math.min(page, pageCount)
  const shown = ordered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)

  // Any change of criteria reopens the list at its first page.
  function changeFilters(next: CompetitionFilters) {
    setFilters(next)
    setPage(1)
  }

  return (
    <Stack gap="md">
      <Group justify="space-between" align="center">
        <Title order={1} size="h2">
          Competitions
        </Title>
        {isOrganiser(person) && <ButtonLink to="/organise/new-competition">New competition</ButtonLink>}
      </Group>
      {competitions.isPending ? (
        <PageLoader label="Loading competitions…" />
      ) : competitions.isError ? (
        <LoadFailed error={competitions.error} onRetry={() => void competitions.refetch()} />
      ) : competitions.data.length === 0 ? (
        <Stack gap="sm" align="flex-start">
          <Text c="dimmed">No competitions yet.</Text>
          {isOrganiser(person) && <ButtonLink to="/organise/new-competition">New competition</ButtonLink>}
        </Stack>
      ) : (
        <>
          {foldFilters && (
            <Button
              variant="default"
              onClick={() => setFiltersOpen((open) => !open)}
              aria-expanded={showFilters}
              aria-controls={filtersId}
              style={{ alignSelf: 'flex-start' }}
            >
              Filter
            </Button>
          )}
          <Collapse expanded={showFilters} keepMounted={false} id={filtersId}>
            <FilterBar
              filters={filters}
              classes={classOptions(competitions.data)}
              classDefinitions={classes.data}
              onChange={changeFilters}
            />
          </Collapse>
          {shown.length === 0 ? (
            <Text c="dimmed">
              No competitions match those filters.{' '}
              <Button variant="light" size="compact-sm" onClick={() => changeFilters(NO_FILTERS)}>
                Clear filters
              </Button>
            </Text>
          ) : (
            <>
              {shown.map((competition) => (
                <CompetitionCard
                  key={competition.id.value ?? competition.name}
                  competition={competition}
                  classText={competitionClassLabel(competition, classes.data)}
                  areas={areasFor(person, competition)}
                  today={whenIs(competition, localToday()) === 'today'}
                />
              ))}
              {pageCount > 1 && (
                <Pagination
                  total={pageCount}
                  value={current}
                  onChange={setPage}
                  aria-label="Competitions pages"
                  getItemProps={(item) => ({
                    'aria-label': item === current ? `Page ${item}, current` : `Page ${item}`,
                  })}
                  getControlProps={(control) => ({ 'aria-label': CONTROL_LABEL[control] })}
                />
              )}
            </>
          )}
        </>
      )}
    </Stack>
  )
}

function FilterBar({
  filters,
  classes,
  classDefinitions,
  onChange,
}: {
  filters: CompetitionFilters
  classes: string[]
  classDefinitions?: readonly { name: string; faiDesignation: string | null }[]
  onChange: (next: CompetitionFilters) => void
}) {
  const set = (part: Partial<CompetitionFilters>) => onChange({ ...filters, ...part })

  return (
    <Fieldset legend="Filter competitions" radius="md">
      <SimpleGrid cols={{ base: 1, xs: 2, sm: 4 }} spacing="sm">
        <TextInput
          label="Location"
          placeholder="Any location"
          value={filters.location}
          onChange={(event) => set({ location: event.currentTarget.value })}
        />
        <TextInput
          label="From"
          type="date"
          value={filters.from}
          onChange={(event) => set({ from: event.currentTarget.value })}
        />
        <TextInput
          label="To"
          type="date"
          value={filters.to}
          onChange={(event) => set({ to: event.currentTarget.value })}
        />
        <Select
          label="Class"
          data={[
            { value: '', label: 'All classes' },
            ...classes.map((name) => ({ value: name, label: classFilterLabel(name, classDefinitions) })),
          ]}
          value={filters.className}
          onChange={(value) => set({ className: value ?? '' })}
        />
      </SimpleGrid>
      <Group justify="space-between" mt="sm" wrap="nowrap" gap="xs">
        <Switch
          label="Competitions I organise"
          checked={filters.organisedByMe}
          onChange={(event) => set({ organisedByMe: event.currentTarget.checked })}
        />
        {filtersActive(filters) && (
          <Button variant="subtle" size="compact-sm" onClick={() => onChange(NO_FILTERS)}>
            Clear filters
          </Button>
        )}
      </Group>
    </Fieldset>
  )
}

function CompetitionCard({
  competition,
  classText,
  areas,
  today,
}: {
  competition: CompetitionSummary
  classText: string
  areas: Area[]
  today: boolean
}) {
  const headingId = useId()
  const competitionId = competition.id.value ?? ''

  return (
    <Card component="article" aria-labelledby={headingId} withBorder radius="md" padding="md">
      <Stack gap={6}>
        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
          <Title order={2} size="h4" id={headingId}>
            {competition.name}
          </Title>
          <Group gap={4} wrap="nowrap">
            {today && <Badge>Today</Badge>}
            <Badge variant="light" color="gray">
              {stateLabel(competition.state)}
            </Badge>
          </Group>
        </Group>
        <Text size="sm" c="dimmed">
          {classText} · {competition.location}
        </Text>
        <Text size="sm">{formatDates(competition.startDate, competition.endDate)}</Text>
        <Group gap="xs" mt={6}>
          {areas.map((area, index) => (
            <ButtonLink
              key={area}
              to={AREA_PATH[area]}
              params={{ competitionId }}
              size="sm"
              variant={index === 0 ? 'filled' : 'light'}
            >
              {AREA_LABEL[area]}
            </ButtonLink>
          ))}
        </Group>
      </Stack>
    </Card>
  )
}
