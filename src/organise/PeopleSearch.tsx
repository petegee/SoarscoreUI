// Finding people, and registering someone who isn't there yet
// (kanban/in-progress/competition-setup.md WI-3). Registering is its own
// action and its own command (law 5). Whatever the caller offers for each
// person found (entering them, listing them) is a separate one.

import { Alert, Button, Group, Paper, Stack, Text, TextInput } from '@mantine/core'
import { useState, type FormEvent, type ReactNode } from 'react'
import type { Schema } from '../api/client'
import { isApiError } from '../api/errors'
import { LoadFailed } from '../shell/notices'
import { explainCommandFailure } from './explainCommand'
import { usePeopleSearch, useRegisterPerson, type PeopleCriterion } from './queries'

export type PersonSummary = Schema<'PersonSummary'>

export function PeopleSearch({
  label = 'Find a person',
  renderAction,
}: {
  label?: string
  /** What to offer beside each person found. */
  renderAction?: (person: PersonSummary) => ReactNode
}) {
  const [text, setText] = useState('')
  const [criterion, setCriterion] = useState<PeopleCriterion>()
  const [registering, setRegistering] = useState(false)
  const people = usePeopleSearch(criterion)

  function search(event: FormEvent) {
    event.preventDefault()
    const query = text.trim()
    if (!query) return
    setRegistering(false)
    // The engine matches an email exactly and a name anywhere, ignoring case.
    setCriterion(query.includes('@') ? { Email: query } : { Name: query })
  }

  function registered(email: string) {
    setRegistering(false)
    setText(email)
    setCriterion({ Email: email })
  }

  return (
    <Stack gap="sm">
      <form onSubmit={search}>
        <Group align="flex-end" gap="xs" wrap="nowrap">
          <TextInput
            label={label}
            description="A name, or an exact email address"
            value={text}
            onChange={(event) => setText(event.currentTarget.value)}
            style={{ flex: 1 }}
          />
          <Button type="submit" variant="light" disabled={!text.trim()}>
            Search
          </Button>
        </Group>
      </form>

      {people.isError && <LoadFailed error={people.error} onRetry={() => void people.refetch()} />}

      {people.data && people.data.length > 0 && (
        <Stack gap={4} role="list" aria-label="People found">
          {people.data.map((person) => (
            <Group
              key={person.id.value}
              role="listitem"
              justify="space-between"
              wrap="nowrap"
              gap="xs"
            >
              <div>
                <Text size="sm" fw={500}>
                  {person.name}
                </Text>
                <Text size="xs" c="dimmed">
                  {[person.email, person.clubName].filter(Boolean).join(' · ')}
                </Text>
              </div>
              {renderAction?.(person)}
            </Group>
          ))}
        </Stack>
      )}

      {people.data && people.data.length === 0 && !registering && (
        <Group gap="xs">
          <Text size="sm" c="dimmed">
            No one found.
          </Text>
          <Button size="compact-sm" variant="subtle" onClick={() => setRegistering(true)}>
            Register a new person
          </Button>
        </Group>
      )}

      {registering && (
        <RegisterPersonForm
          initial={text.includes('@') ? { email: text.trim() } : { name: text.trim() }}
          onRegistered={registered}
          onCancel={() => setRegistering(false)}
        />
      )}
    </Stack>
  )
}

function RegisterPersonForm({
  initial,
  onRegistered,
  onCancel,
}: {
  initial: { name?: string; email?: string }
  onRegistered: (email: string) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(initial.name ?? '')
  const [email, setEmail] = useState(initial.email ?? '')
  const [phone, setPhone] = useState('')
  const [homeCity, setHomeCity] = useState('')
  const [clubName, setClubName] = useState('')
  const register = useRegisterPerson()

  function submit(event: FormEvent) {
    event.preventDefault()
    register.mutate(
      {
        name: name.trim(),
        contact: {
          email: email.trim(),
          phone: phone.trim() || null,
          homeCity: homeCity.trim() || null,
        },
        club: clubName.trim() ? { clubName: clubName.trim(), membershipNumber: null } : null,
      },
      { onSuccess: () => onRegistered(email.trim()) },
    )
  }

  return (
    <Paper withBorder p="md" radius="md">
      <form onSubmit={submit} aria-label="Register a new person">
        <Stack gap="sm">
          <Text fw={500}>Register a new person</Text>
          <TextInput label="Name" required value={name} onChange={(e) => setName(e.currentTarget.value)} />
          <TextInput
            label="Email"
            type="email"
            required
            description="How they'll sign in: it links their sign-in to this record."
            value={email}
            onChange={(e) => setEmail(e.currentTarget.value)}
          />
          <TextInput label="Phone" value={phone} onChange={(e) => setPhone(e.currentTarget.value)} />
          <TextInput
            label="Home town or city"
            value={homeCity}
            onChange={(e) => setHomeCity(e.currentTarget.value)}
          />
          <TextInput label="Club" value={clubName} onChange={(e) => setClubName(e.currentTarget.value)} />
          {register.isError && (
            <Alert color="red" title="Couldn't register them">
              {isApiError(register.error, 'eventStore.uniqueConstraintViolation')
                ? 'Someone is already registered with that email address. Search for it instead.'
                : explainCommandFailure(register.error)}
            </Alert>
          )}
          <Group gap="xs">
            <Button type="submit" loading={register.isPending} disabled={!name.trim() || !email.trim()}>
              Register
            </Button>
            <Button variant="default" onClick={onCancel}>
              Cancel
            </Button>
          </Group>
        </Stack>
      </form>
    </Paper>
  )
}
