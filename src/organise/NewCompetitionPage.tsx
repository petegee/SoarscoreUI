// Creating a competition (competition-setup.md WI-2). One
// form, one /create-competition. The new competition's setup opens next.

import { Alert, Button, Group, Select, Stack, TextInput, Title } from '@mantine/core'
import { useNavigate } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { localToday } from '../competitions/dates'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { ButtonLink } from '../shell/links'
import { LoadFailed, OrganisersOnly } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { classChoices } from './classes'
import { explainCommandFailure } from '../common/explainCommand'
import { useClassDefinitions } from '../common/queries'
import { useCreateCompetition } from './queries'

export function NewCompetitionPage() {
  const person = usePerson()
  usePageTitle('New competition')
  return (
    <Stack gap="md" maw={560}>
      <Title order={1} size="h2">
        New competition
      </Title>
      {isOrganiser(person) ? <NewCompetitionForm /> : <OrganisersOnly />}
    </Stack>
  )
}

function NewCompetitionForm() {
  const navigate = useNavigate()
  const classes = useClassDefinitions()
  const create = useCreateCompetition()
  const [name, setName] = useState('')
  const [location, setLocation] = useState('')
  const [startDate, setStartDate] = useState(localToday())
  const [endDate, setEndDate] = useState(localToday())
  const [classContentHash, setClassContentHash] = useState<string | null>(null)

  const endsBeforeStart = endDate !== '' && startDate !== '' && endDate < startDate
  const complete = name.trim() && location.trim() && startDate && endDate && classContentHash

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!complete || endsBeforeStart || !classContentHash) return
    create.mutate(
      { name: name.trim(), location: location.trim(), startDate, endDate, classContentHash },
      {
        onSuccess: ({ value }) =>
          void navigate({
            to: '/competitions/$competitionId/organise',
            params: { competitionId: value.value ?? '' },
          }),
      },
    )
  }

  return (
    <form onSubmit={submit} aria-label="New competition">
      <Stack gap="sm">
        <TextInput label="Name" required value={name} onChange={(e) => setName(e.currentTarget.value)} />
        <TextInput
          label="Location"
          required
          value={location}
          onChange={(e) => setLocation(e.currentTarget.value)}
        />
        <Group grow align="flex-start">
          <TextInput
            label="Starts"
            type="date"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.currentTarget.value)}
          />
          <TextInput
            label="Ends"
            type="date"
            required
            value={endDate}
            onChange={(e) => setEndDate(e.currentTarget.value)}
            error={endsBeforeStart ? 'Ends before it starts' : undefined}
          />
        </Group>
        {classes.isError ? (
          <LoadFailed error={classes.error} onRetry={() => void classes.refetch()} />
        ) : (
          <Select
            label="Class"
            description="The rulebook it's flown under. It can't be changed later."
            placeholder={classes.isPending ? 'Loading classes…' : 'Choose a class'}
            required
            searchable
            nothingFoundMessage="No class matches"
            data={classChoices(classes.data ?? [])}
            value={classContentHash}
            onChange={setClassContentHash}
            disabled={classes.isPending}
          />
        )}
        {create.isError && (
          <Alert color="red" title="Couldn't create it">
            {explainCommandFailure(create.error)}
          </Alert>
        )}
        <Group gap="sm">
          <Button type="submit" loading={create.isPending} disabled={!complete || endsBeforeStart}>
            Create
          </Button>
          <ButtonLink to="/organise" variant="default">
            Cancel
          </ButtonLink>
        </Group>
      </Stack>
    </form>
  )
}
