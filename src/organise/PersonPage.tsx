// One person: how they sign in, and linking another sign-in to them
// (link-sign-in.md WI-2, WI-3). The engine never links a second sign-in on a
// matching email alone, so it sends the person to an organiser; this is where
// the organiser does it. One /bind-identity (law 5), asked first: it gives
// whoever holds that account this person's access, and nothing undoes it.

import { Button, Group, Stack, Text, TextInput } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useState, type SubmitEvent } from 'react'
import type { Schema } from '../api/client'
import { isApiError } from '../api/errors'
import { explainLinkSignInFailure } from '../common/explainCommand'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { InlineConfirm } from '../shell/InlineConfirm'
import { AnchorLink } from '../shell/links'
import { LoadFailed, OrganisersOnly, PageLoader, Refused } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { useBindIdentity, usePersonRecord } from './queries'
import { parseUserId, providerName, type IdentityLink } from './signIns'
import { PageTitle, SectionTitle } from '../shell/headings'

type PersonRecord = Schema<'Person'>

export function PersonPage() {
  const { personId } = useParams({ from: '/organise/people/$personId' })
  const me = usePerson()
  return (
    <Stack gap="lg" maw={560}>
      <AnchorLink to="/organise/people" size="sm">
        All people
      </AnchorLink>
      {/* Keyed, so a half-typed sign-in never carries over to someone else. */}
      {isOrganiser(me) ? <PersonDetail key={personId} personId={personId} /> : <OrganisersOnly />}
    </Stack>
  )
}

function PersonDetail({ personId }: { personId: string }) {
  const record = usePersonRecord(personId)
  usePageTitle(record.data?.name, 'People')

  if (record.isPending) return <PageLoader />
  // A failed re-read keeps the page: the organiser comes back here from Auth0
  // with an ID half typed, or a link just made.
  if (!record.data) {
    return isApiError(record.error, 'person.notFound') ? (
      <Refused title="SoarScore has no record of this person">Search for them again.</Refused>
    ) : (
      <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
    )
  }

  const person = record.data
  const signIns = person.identities ?? []
  return (
    <Stack gap="lg">
      {record.isError && <LoadFailed error={record.error} onRetry={() => void record.refetch()} />}
      <div>
        <PageTitle order={1}>{person.name}</PageTitle>
        <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
          {person.contact.email}
        </Text>
      </div>
      <Stack gap="xs">
        <SectionTitle order={2}>Sign-ins</SectionTitle>
        {signIns.length === 0 ? (
          <Text size="sm" c="dimmed">
            None yet. Their first sign-in with this email address, once verified, is linked by itself.
          </Text>
        ) : (
          <Stack gap="xs" role="list" aria-label={`Sign-ins for ${person.name}`}>
            {signIns.map((signIn) => (
              <div key={userId(signIn)} role="listitem">
                <Text size="sm" fw={500}>
                  {providerName(signIn.provider)}
                </Text>
                <Text size="xs" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
                  {userId(signIn)}
                </Text>
              </div>
            ))}
          </Stack>
        )}
      </Stack>
      <LinkSignInForm personId={personId} person={person} />
    </Stack>
  )
}

function userId(signIn: IdentityLink): string {
  return `${signIn.provider}|${signIn.subject}`
}

function LinkSignInForm({ personId, person }: { personId: string; person: PersonRecord }) {
  const bind = useBindIdentity(personId)
  const [text, setText] = useState('')
  const [problem, setProblem] = useState<string>()
  const [asking, setAsking] = useState<IdentityLink>()
  const [linked, setLinked] = useState<IdentityLink>()

  function ask(event: SubmitEvent) {
    event.preventDefault()
    const signIn = parseUserId(text)
    bind.reset()
    setLinked(undefined)
    setProblem(signIn ? undefined : 'Copy the whole user ID, including the part before the | sign.')
    setAsking(signIn)
  }

  function link(signIn: IdentityLink) {
    bind.mutate(signIn, {
      onSuccess: () => {
        setAsking(undefined)
        setText('')
        setLinked(signIn)
      },
    })
  }

  const roles = person.roles ?? []
  return (
    <Stack gap="xs">
      <SectionTitle order={2}>Link another sign-in</SectionTitle>
      {asking ? (
        <InlineConfirm
          title={`Link this ${providerName(asking.provider)} sign-in to ${person.name}?`}
          color="yellow"
          errors={[bind.isError && explainLinkSignInFailure(bind.error)]}
          confirm={{ label: 'Yes, link it' }}
          pending={bind.isPending}
          onConfirm={() => link(asking)}
          onCancel={() => setAsking(undefined)}
        >
          <Text size="sm" fw={500} style={{ overflowWrap: 'anywhere' }}>
            {userId(asking)}
          </Text>
          <Text size="sm">
            Whoever uses that account will be signed in as {person.name}
            {roles.length > 0 && `, with the ${roles.join(' and ')} ${roles.length === 1 ? 'role' : 'roles'}`}. Check
            with them that it is theirs: SoarScore can&apos;t undo this.
          </Text>
        </InlineConfirm>
      ) : (
        <form onSubmit={ask} aria-label="Link another sign-in">
          <Stack gap="xs">
            <TextInput
              label="User ID"
              description="In Auth0, open User Management, then Users, and copy the user_id of the account they tried."
              placeholder="facebook|1234567890"
              value={text}
              onChange={(event) => {
                setText(event.currentTarget.value)
                setProblem(undefined)
              }}
              error={problem}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
            <Group gap="xs">
              <Button type="submit" disabled={!text.trim()}>
                Link sign-in
              </Button>
            </Group>
          </Stack>
        </form>
      )}
      <Text size="sm" role="status">
        {linked && `Linked. ${person.name} can now sign in with ${providerName(linked.provider)}.`}
      </Text>
    </Stack>
  )
}
