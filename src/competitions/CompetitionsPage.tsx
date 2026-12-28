// The competitions, with a way into each area the person may use
// (app-shell-and-navigation.md WI-4): the person's own to begin with, every one
// on request (my-competitions-by-default.md WI-2). Filtered and paged in the
// client (competitions-paging-and-filtering.md WI-2) — the list query takes no
// criteria.

import {
  Alert,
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
} from '@mantine/core'
import { useId, useMemo, useState, type ChangeEvent } from 'react'
import { usePerson } from '../session/person'
import { AREA_LABEL, areasFor, isOrganiser, type Area, type CompetitionSummary } from '../shell/access'
import { ButtonLink } from '../shell/links'
import { LoadFailed, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { formatDates, localToday, orderCompetitions, whenIs } from './dates'
import { classOptions, filterCompetitions, filtersActive, isOpen, NO_FILTERS, type CompetitionFilters } from './filters'
import { AREA_PATH, classFilterLabel, competitionClassLabel, stateLabel } from './labels'
import { competitionIdOf, isOrganisedBy, useEnteredIn, useTodaysOwnEntries } from './myCompetitions'
import { useCompetitions } from './useCompetitions'
import { useClassDefinitions } from '../common/queries'
import { PageTitle, SectionTitle } from '../shell/headings'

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
  const [showAll, setShowAll] = useState(false)
  const [openOnly, setOpenOnly] = useState(false)
  // Only an organiser is offered these two; for anyone else both stay on.
  const [showEntered, setShowEntered] = useState(true)
  const [showOrganised, setShowOrganised] = useState(true)
  const filtersId = useId()
  // The list cannot know its provenance (the competitor frame links to the
  // same `/competitions` URL), so the condition is the person: a competitor
  // (or any phone user) gets the filter bar folded, an organiser keeps it open
  // (competitor-shell.md WI-10). It stays open while any filter is active.
  const foldFilters = !isOrganiser(person)
  const showFilters = !foldFilters || filtersOpen || filtersActive(filters)

  const { own } = useTodaysOwnEntries()
  const enterOwnIds = new Set(own.map(competitionIdOf))
  const personId = person.personId?.value

  const matching = useMemo(() => {
    const base = competitions.data ?? []
    return orderCompetitions(filterCompetitions(openOnly ? base.filter(isOpen) : base, filters))
  }, [competitions.data, filters, openOnly])
  const enteredIn = useEnteredIn()
  // Whether the list on show depends on which competitions the person is in.
  const needsEntered = !showAll && showEntered
  const ordered = showAll
    ? matching
    : matching.filter(
        (c) => (showOrganised && isOrganisedBy(c, personId)) || (showEntered && enteredIn.ids.has(competitionIdOf(c))),
      )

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

  // Why the list is empty, claiming no more than is known: whose competitions
  // were looked for, and what narrowed them.
  function nothingShown(): string | null {
    if (!showAll && !showEntered && !showOrganised) {
      return "Turn on Competitions I'm in or Competitions I organise to see yours."
    }
    // The alert above already says so, and no claim about the list would be
    // true (screen-polish.md WI-2).
    if (needsEntered && enteredIn.failed) return null
    const which = showAll
      ? 'No competitions'
      : !showOrganised
        ? "None of the competitions you're in"
        : !showEntered
          ? 'None of the competitions you organise'
          : 'None of your competitions'
    if (filtersActive(filters)) return `${which} match those filters${openOnly ? ' and are open' : ''}.`
    if (openOnly) return `${which} are open.`
    return !showOrganised
      ? "You aren't in any competitions."
      : !showEntered
        ? "You don't organise any competitions."
        : 'You have no competitions yet.'
  }

  function flip(set: (on: boolean) => void) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      set(event.currentTarget.checked)
      setPage(1)
    }
  }

  const emptyReason = shown.length === 0 ? nothingShown() : null

  return (
    <Stack gap="md">
      <Group justify="space-between" align="center">
        <PageTitle order={1}>Competitions</PageTitle>
        {isOrganiser(person) && <ButtonLink to="/organise/new-competition">New competition</ButtonLink>}
      </Group>
      <Group gap="md" role="group" aria-label="Which competitions to show">
        <Switch label="Show all competitions" checked={showAll} onChange={flip(setShowAll)} />
        {isOrganiser(person) && !showAll && (
          <>
            <Switch label="Competitions I'm in" checked={showEntered} onChange={flip(setShowEntered)} />
            <Switch label="Competitions I organise" checked={showOrganised} onChange={flip(setShowOrganised)} />
          </>
        )}
        <Switch label="Only open competitions" checked={openOnly} onChange={flip(setOpenOnly)} />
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
          {needsEntered && enteredIn.failed && (
            <Alert color="yellow" title="Some competitions may be missing">
              <Stack gap="sm" align="flex-start">
                <Text size="sm">We couldn't check which competitions you're in.</Text>
                <Button size="xs" variant="light" color="yellow" onClick={enteredIn.retry}>
                  {enteredIn.retrying ? 'Trying again…' : 'Try again'}
                </Button>
              </Stack>
            </Alert>
          )}
          {needsEntered && enteredIn.pending ? (
            <PageLoader label="Finding your competitions…" />
          ) : shown.length === 0 ? (
            <Stack gap="xs" align="flex-start">
              {emptyReason && <Text c="dimmed">{emptyReason}</Text>}
              <Group gap="xs">
                {filtersActive(filters) && (
                  <Button variant="light" size="compact-sm" onClick={() => changeFilters(NO_FILTERS)}>
                    Clear filters
                  </Button>
                )}
                {!showAll && (
                  <Button
                    variant="light"
                    size="compact-sm"
                    onClick={() => {
                      setShowAll(true)
                      setPage(1)
                    }}
                  >
                    Show all competitions
                  </Button>
                )}
              </Group>
            </Stack>
          ) : (
            <>
              {shown.map((competition) => (
                <CompetitionCard
                  key={competition.id.value ?? competition.name}
                  competition={competition}
                  classText={competitionClassLabel(competition, classes.data)}
                  areas={areasFor(person, competition)}
                  today={whenIs(competition, localToday()) === 'today'}
                  enterOwn={enterOwnIds.has(competitionIdOf(competition))}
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
      {filtersActive(filters) && (
        <Button variant="subtle" size="compact-sm" mt="sm" onClick={() => onChange(NO_FILTERS)}>
          Clear filters
        </Button>
      )}
    </Fieldset>
  )
}

function CompetitionCard({
  competition,
  classText,
  areas,
  today,
  enterOwn,
}: {
  competition: CompetitionSummary
  classText: string
  areas: Area[]
  today: boolean
  /** Whether it is one of today's the person is offered their own entries in. */
  enterOwn: boolean
}) {
  const headingId = useId()
  const competitionId = competition.id.value ?? ''
  // Enter leads to their own entries, which link on to other pilots' scores,
  // so Enter scores beside it would read as the same thing twice.
  const shownAreas = enterOwn ? areas.filter((area) => area !== 'score') : areas

  return (
    <Card component="article" aria-labelledby={headingId} withBorder radius="md" padding="md">
      <Stack gap="2xs">
        {/* The badges take their own line before they'd be cut short. */}
        <Group justify="space-between" align="flex-start" gap="xs">
          <SectionTitle order={2} id={headingId}>
            {competition.name}
          </SectionTitle>
          <Group gap="2xs" wrap="nowrap">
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
        <Group gap="xs" mt="2xs">
          {enterOwn && (
            <ButtonLink to="/competitions/$competitionId/enter" params={{ competitionId }} size="sm">
              Enter
            </ButtonLink>
          )}
          {shownAreas.map((area, index) => (
            <ButtonLink
              key={area}
              to={AREA_PATH[area]}
              params={{ competitionId }}
              size="sm"
              variant={index === 0 && !enterOwn ? 'filled' : 'light'}
            >
              {AREA_LABEL[area]}
            </ButtonLink>
          ))}
        </Group>
      </Stack>
    </Card>
  )
}
