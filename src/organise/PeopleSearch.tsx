// Finding people, and registering someone who isn't there yet
// (competition-setup.md WI-3). Registering is its own
// action and its own command (law 5). Whatever the caller offers for each
// person found (entering them, listing them) is a separate one.

import { Alert, Button, Group, Loader, Paper, Stack, Text, TextInput } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import type { Schema } from '../api/client'
import { isApiError } from '../api/errors'
import { LoadFailed } from '../shell/notices'
import { explainCommandFailure } from '../common/explainCommand'
import { usePeopleSearch, useRegisterPerson } from './queries'
import type { PeopleCriterion } from '../common/queries'

export type PersonSummary = Schema<'PersonSummary'>

export function PeopleSearch({
  label = 'Find a person',
  renderAction,
  hiddenIds,
  hiddenNotice = 'Already added.',
}: {
  label?: string
  /** What to offer beside each person found. */
  renderAction?: (person: PersonSummary) => ReactNode
  /** People to leave out of the results, e.g. already picked. */
  hiddenIds?: ReadonlySet<string | undefined>
  /** Shown when everyone found is hidden. */
  hiddenNotice?: string
}) {
  const [text, setText] = useState('')
  const [explicit, setExplicit] = useState<PeopleCriterion>()
  const [registering, setRegistering] = useState(false)
  const [debouncedText] = useDebouncedValue(text, 300)

  // Look-ahead: search as letters are typed, so the organiser doesn't need
  // the full name. The engine matches a name anywhere, ignoring case.
  // The debounced text drives the query; an explicit Search just skips the
  // wait (and allows a single letter) until the next keystroke resumes
  // look-ahead.
  const autoCriterion = useMemo<PeopleCriterion | undefined>(() => {
    const query = debouncedText.trim()
    if (query.length < 2) return undefined
    return query.includes('@') ? { Email: query } : { Name: query }
  }, [debouncedText])
  const criterion =
    explicit && text.trim() === criterionText(explicit) ? explicit : autoCriterion
  const people = usePeopleSearch(criterion)

  // Picked people leave the list, so it stays actionable. When everyone
  // found is hidden, say so instead of offering to register them again.
  const visible = (people.data ?? []).filter((person) => !hiddenIds?.has(person.id.value))
  const allHidden = !people.isFetching && (people.data?.length ?? 0) > 0 && visible.length === 0

  function search(event: FormEvent) {
    event.preventDefault()
    const query = text.trim()
    if (!query) return
    setRegistering(false)
    // The engine matches an email exactly and a name anywhere, ignoring case.
    setExplicit(query.includes('@') ? { Email: query } : { Name: query })
  }

  function registered(email: string) {
    setRegistering(false)
    setText(email)
    setExplicit({ Email: email })
  }

  return (
    <Stack gap="sm">
      <form onSubmit={search}>
        <Group align="flex-end" gap="xs" wrap="nowrap">
          <TextInput
            label={label}
            description="Start typing a name — results appear as you type — or an exact email address"
            value={text}
            onChange={(event) => setText(event.currentTarget.value)}
            rightSection={people.isFetching ? <Loader size="xs" aria-label="Searching" /> : null}
            style={{ flex: 1 }}
          />
          <Button type="submit" variant="light" disabled={!text.trim()}>
            Search
          </Button>
        </Group>
      </form>

      {people.isError && <LoadFailed error={people.error} onRetry={() => void people.refetch()} />}

      {people.isFetching && !people.data && (
        <Text size="sm" c="dimmed" role="status">
          Searching…
        </Text>
      )}

      {visible.length > 0 && (
        <Stack gap={4} role="list" aria-label="People found">
          {visible.map((person) => (
            <Group
              key={person.id.value}
              role="listitem"
              justify="space-between"
              wrap="nowrap"
              gap="xs"
            >
              {renderAction ? (
                <button
                  type="button"
                  className="person-pick"
                  onClick={(event) => pressAction(event.currentTarget)}
                >
                  <PersonText person={person} />
                </button>
              ) : (
                <PersonText person={person} />
              )}
              {renderAction?.(person)}
            </Group>
          ))}
        </Stack>
      )}

      {allHidden && !registering && (
        <Text size="sm" c="dimmed">
          {hiddenNotice}
        </Text>
      )}

      {people.data && people.data.length === 0 && !registering && !people.isFetching && (
        <Group gap="xs">
          <Text size="sm" c="dimmed">
            No one found.
          </Text>
          <Button size="compact-sm" variant="light" onClick={() => setRegistering(true)}>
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

function criterionText(criterion: PeopleCriterion): string {
  return 'Email' in criterion ? criterion.Email : criterion.Name
}

function PersonText({ person }: { person: PersonSummary }) {
  return (
    <div>
      <Text size="sm" fw={500}>
        {person.name}
      </Text>
      <Text size="xs" c="dimmed">
        {[person.email, person.clubName].filter(Boolean).join(' · ')}
      </Text>
    </div>
  )
}

/**
 * Clicking the person presses their row's action button (Enter, List), so
 * the organiser doesn't have to aim for the button on the other side. The
 * button stays as the real action, keeping its loading and error states;
 * rows without one (a badge, or no action at all) do nothing.
 */
function pressAction(nameButton: HTMLButtonElement) {
  const buttons = nameButton
    .closest('[role="listitem"]')
    ?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
  const action = Array.from(buttons ?? []).find((button) => button !== nameButton)
  action?.click()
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
