# Story — Competition setup (Organise)

**Status:** Complete, built and verified 2026-10-03 · **Raised:** 2026-10-02 (LADR-0001)

## What

The organiser's setup screens:

- **Create competition.** A class picker groups `/class-definitions` versions
  by name and designation, latest `publishedAt` first.
- **People and competitors.** Search `/people` (always with a criterion),
  `/register-person`, `/register-competitor`, `/withdraw-competitor`.
- **Parameters** (`/bind-parameter`) and **instruments**
  (`/declare-instruments`), driven by the class definition.
- **Capture policy** (`/configure-capture-policy`). Default to
  `AnyRegisteredPerson` for own-device scorers, but let the organiser choose.
- **Teams and protection groups** (optional for v1).

## Why it matters

Nothing can be drawn, captured or scored until a competition exists with its
field and configuration. An unset capture policy means only organisers can
enter scores.

## Before starting

- **Depends on** `generated-api-client.md` and `sign-in-and-identity.md`.
- Read integrators guide §5, Phase A, for the order and the freeze rules:
  - registration closes at draw acceptance (`competition.field.frozen`);
  - competition-setup parameters freeze then too;
  - protection-group edits are refused while a live draw exists.
- Parameters and instruments come from the class definition only (law 4).

## Plan, as built

**Scope.** This story is what a club needs before a draw:
- the competition itself;
- its field;
- who may enter scores.

Two parts of What became their own stories:
- **parameters and instruments** (`backlog/class-parameters-and-instruments.md`).
  16 of the 17 seeded classes declare parameters, bound at `CompetitionSetup`,
  `BeforeFlying` or `PerRound`. Instruments need a reading-scale editor. Both
  are class-driven forms (law 4) and deserve their own care.
- **teams and protection groups** (`backlog/teams-and-protection-groups.md`),
  optional for v1 as written.

**Engine facts** (SoarScore2 `be4899e`, checked against a local engine):
- **Refusals carry stable codes.** For example:
  - `competition.name.blank`;
  - `createCompetition.classDefinitionNotFound`;
  - `person.email.invalid`;
  - `competition.competitor.alreadyRegistered`;
  - `findPeople.noCriteria`;
  - `competition.field.frozen`.
- **A duplicate person email** comes back as a generic
  `eventStore.uniqueConstraintViolation` (409) with SQLite text in `detail`.
  The UI explains it in its own words.
- **The field freezes** once any phase's draw is `accepted` (`Competition.cs`).
  `/withdraw-competitor` never closes.
- **Every command here is Organiser-only** (`CommandPolicyTable.cs`). None
  needs `by`.

- **WI-1, setup data.** `GET /competition` is the competition's full
  record: its competitors, phases and capture policy. `GET /competition-roster`
  gives names. Each command is one mutation, which then invalidates what it
  touched: the competition, its roster, `/competitions`, and the people
  search (law 7).
- **WI-2, create a competition** (`/organise/new-competition`). Name,
  location, start and end dates (native date inputs, so phones get their own
  pickers), and the class.
  - The class picker groups `/class-definitions` by name and designation,
    latest `publishedAt` first. Superseded versions are kept out of the way,
    not hidden from the choice.
  - On success it opens the new competition's Organise area.
- **WI-3, the field.** The competition's Organise area lists its competitors:
  number, name, and whether they've withdrawn.
  - **Add a competitor:** search people by name or email (`/people` always
    with a criterion), then add one with `/register-competitor`.
  - **Not found:** register them first with `/register-person` (name, email;
    phone, home city and club optional), then add them as a second, separate
    action (law 5).
  - **Withdraw** asks for confirmation, then sends `/withdraw-competitor`.
  - **Frozen field:** adding is closed with the reason shown. Withdrawing
    stays open.
- **WI-4, capture policy.** Choose who may enter scores:
  - organisers only;
  - anyone registered;
  - listed people, chosen with the same people search.

  Until it is set, a notice explains that only organisers can enter scores,
  and suggests "anyone registered" for scorers on their own phones. One save
  is one `/configure-capture-policy`.
- **WI-5, the organiser's home** (`/organise`). A way to create a
  competition, and a people search to check who is registered.
- **WI-6, tests:**
  - each form's commands and bodies, with invalidation then a re-query;
  - the engine's refusals shown in plain words;
  - the frozen field;
  - the class picker's grouping;
  - the policy round trip.
- **WI-7, verify and ship:** set up a competition end to end in a browser
  against a local engine, at phone width, then deploy.

**Added while building:** the organiser's screens load lazily, through
TanStack Router `lazyRouteComponent`. That keeps the start-up chunk where it
was (`kanban/tech-debt.md`, bundle size).

## Verification

- **Tests:** `npm test` passes 78. New ones cover:
  - the class picker's grouping;
  - creating a competition, then landing in its setup;
  - earlier class versions offered under their own heading;
  - organisers only;
  - the field listed by number and name;
  - entering a person found by name;
  - registering someone new, then entering them, as two commands in that
    order (the exact `/register-person` body is checked);
  - a duplicate email explained in the UI's own words;
  - withdrawing only after confirming;
  - entries closed after an accepted draw, with withdrawal still open;
  - the unset policy starting on "anyone registered" and saving in one
    command;
  - an allow-list saved, and a saved one named from the roster and
    `/person`;
  - the organiser home.

  They run against a small stateful fake engine (`src/test/fakeEngine.ts`)
  that answers with the engine's own codes.
- **Build:**
  - `npm run build` passes, and its bundle check finds no development code
    across 7 files;
  - the start-up chunk is unchanged at 770 kB (234 kB gzipped); the
    organiser's chunks add about 66 kB (22 kB gzipped) on first use;
  - lint is clean, and `api:check` is clean.
- **In a browser at 375 px, as Pete, against a local engine at SoarScore2
  `be4899e` in `mock` mode:**
  1. created "Autumn cup" (F5J) and landed in its setup;
  2. entered Tama, found by name;
  3. searched "Kiri Rawiri", found no one, registered her, then entered her
     (#2);
  4. withdrew Tama after confirming, giving "1 entered, 1 withdrawn";
  5. saved "Anyone registered" ("Not chosen yet" cleared, then "Saved.").

  A reload showed the same state, read back from the engine. A fresh tab had
  a clean console; the one error seen in the working tab came from
  hot-reloading during the edits.
