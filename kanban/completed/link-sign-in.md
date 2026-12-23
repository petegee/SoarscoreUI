# Story — Link a sign-in to a person (Organise)

**Status:** Complete, built 2026-12-24 · **Raised:** 2026-12-24 (owner, after Facebook
sign-in was refused for an existing registration)

## What

Someone who already signs in to SoarScore one way, then tries another (say
Facebook), is told: "Ask an organiser to link this sign-in to it"
(`auth.signIn.explicitLinkRequired`). The organiser has nowhere to do that.

This adds the first of the People admin screens in `docs/architecture.md` §4:
find a person, see how they sign in, and link another sign-in to them with
`/bind-identity`.

## Why it matters

Without it, everyone who tries a second sign-in is stuck, and so is the
organiser they ask.

**Serves:** Organiser. No job in `docs/jobs-to-be-done.md` covers people's
sign-ins; O2 (register the field) is the nearest. The owner asked for the
screen directly. Whether to add a job is the owner's call.

## Before starting

Engine facts, read-only on 2026-12-24 (SoarScore2 `master` at `1ada242`):

- `/bind-identity` takes `personRef`, `provider` and `subject`, and is
  organiser-only (`CommandPolicyTable.cs:36`).
- An Auth0 user ID is `provider|subject`, split at the first `|`
  (`HttpCurrentUser.cs:46`).
- Refusals: `person.identity.blank`, `person.identityAlreadyLinked` (already
  this person's), and `eventStore.uniqueConstraintViolation` (another
  person's).
- **Nothing unlinks a sign-in**, so a wrong link can't be put right in
  SoarScore (SoarScore2's `unlink-identity-and-account-recovery` story).

## Plan

- **WI-1 People page** (`/organise/people`, organisers only): the shared
  people search, each person opening their own page. A "People" link joins the
  global navigation for organisers.
- **WI-2 Person page** (`/organise/people/$personId`): the person's name and
  email, and the sign-ins linked to them, from `/person`.
- **WI-3 Link a sign-in**: paste the user ID from Auth0, then confirm. One
  `/bind-identity` (law 5). Because it can't be undone and hands over the
  person's access, the confirm step names the sign-in, the person and their
  roles.
- **WI-4 Refusals**: each in words, beside the form.

**End-to-end:** new spec `e2e/link-sign-in.spec.ts`, because the refusal for a
sign-in that is someone else's comes from the engine's unique index, which
the fake engine only imitates.

## As built

- "Yes" sends the one command, and "No" is off while it is in flight. That is
  now so for every `InlineConfirm`, since a sent command can't be cancelled.
- The person is re-read whether or not the link was refused, so one whose
  answer was lost still shows. A failed re-read keeps the page and the typed
  ID.
- The end-to-end guards found `InlineConfirm`'s red refusal text below 4.5:1 on
  its tinted panel. It now takes the panel's text colour, in bold, on every
  screen that uses it.

## Verification

- Checked at 1280 px and 375 px against the local engine: no sideways scroll,
  every action reachable.
- `ui-reviewer` found no law breaks; every finding is fixed.
- Lint, format check, build, `npm test` and `npm run e2e` pass.

## Out of scope

- Roles, contact details and unlinking.
- Showing the refused person their own user ID, so an organiser without
  Auth0 access can link it: `sign-in-failure-recovery.md`.
