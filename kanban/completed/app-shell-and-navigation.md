# Story — App shell and role-aware navigation

**Status:** Complete, built and verified 2026-10-03 · **Raised:** 2026-10-02 (split from
`sign-in-and-identity.md`, which had no areas to navigate to)

## What

The frame every area lives in:
- TanStack Router routes for Organise, Score and Results;
- the Mantine UI kit, with a phone-first layout;
- navigation that shows each person what they may use:
  - Organise for `Organiser`;
  - Score for competitions whose capture policy admits them (organisers
    always pass);
  - Results for everyone signed in.

## Why it matters

Each area story (`competition-setup.md`, `score-capture.md`,
`results-and-standings.md`) needs a place to live and a way in. Roles come
from `/who-am-i` and capture policy from `/competitions`, never from the
token (`docs/architecture.md` §6).

## Before starting

- **Builds on** `sign-in-and-identity.md`, which provides the session (the
  person, their roles and sign-out).
- Read `docs/architecture.md` §4 (areas) and §6.
- **Laws 5 and 6:** navigation never gates on time or order. It hides only
  what policy refuses.

## Plan, as built

**Who sees what, mirroring the engine.**
- `canScore` follows the engine's capture rule (D10,
  `SoarScore2/src/Soarscore.Application/Auth/Policies/CapturePolicyPolicy.cs`),
  in its order:
  1. an organiser always passes;
  2. no policy, or `OrganisersOnly`, refuses;
  3. an identity with no person refuses;
  4. `AnyRegisteredPerson` admits;
  5. `AllowList` admits the people it lists.
- The engine stays the authority. These rules only decide what to show.

- **WI-1, access rules** (`src/shell/access.ts`). Pure functions:
  - `isOrganiser`;
  - `canScore`;
  - `areasFor(person, competition)`: Score where `canScore`, Results always,
    Organise for organisers.
- **WI-2, routes** (`src/router.tsx`). TanStack Router, code-based and typed:
  - `/`: the competitions;
  - `/competitions/$competitionId`: redirects to `results`, the area
    everyone may use;
  - `/competitions/$competitionId/score`, `/results` and `/organise`;
  - `/organise`: the organiser's home;
  - a not-found page.

  `createAppRouter({ history })` lets tests use a memory history.
- **WI-3, layout** (`src/shell/`). A Mantine `AppShell`, phone-first.
  - **Header:** a menu button on phones, the app name linking home, and the
    person (name, roles, sign-out).
  - **Navbar:** Competitions, plus Organise for organisers. On a phone it
    closes when you choose a link.
  - **A competition's page:** its name, class, location and dates, plus tabs
    for the person's areas.
  - **A refused area** reached by its URL explains why (capture policy or
    role) instead of showing a 404.
  - The sign-in screens move to Mantine.
- **WI-4, competitions** (`src/competitions/`). `GET /competitions`, ordered:
  - today's first, then upcoming (soonest first), then past (latest first),
    so the default is "today's" (architecture §4, scorer flow);
  - each competition offers buttons for the areas the person may use;
  - the engine's `state` label shows as a badge.
- **WI-5, area placeholders.** Score, Results and Organise say what's coming.
  Their stories replace them: `score-capture.md`,
  `results-and-standings.md`, `competition-setup.md`, `draw-review.md` and
  `organiser-day-board.md`.
- **WI-6, tests:**
  - the access rules case by case against D10;
  - navigation and tabs for an organiser, and for a competitor under each
    policy;
  - refused areas;
  - not found;
  - ordering;
  - the existing sign-in screens.
- **WI-7, verify and ship:**
  - a local engine in `mock` mode, with competitions under all three
    policies, as Pete and as Tama, at phone and desktop widths;
  - the production image;
  - deploy.

**Out of scope:** installing the app to a phone's home screen
(`backlog/installable-app.md`).

## Verification

- **Tests:** `npm test` passes 63. New ones cover:
  - the access rules, case by case against the engine's D10;
  - navigation and area links for an organiser, and for a competitor under
    each policy;
  - refusals reached by URL (Score, a competition's Organise, `/organise`);
  - a missing competition and a missing page;
  - a failed competitions load, then retry;
  - ordering, with dates still correct under `TZ=America/Los_Angeles`.

  The sign-in tests now run through the shell.
- **Build:**
  - `npm run build` passes, and its bundle check finds no development code;
  - lint is clean, and `api:check` is clean;
  - the bundle measured by source map is recorded in `kanban/tech-debt.md`.
- **In a browser, against a local engine at SoarScore2 `be4899e` in `mock`
  mode** (started with the README's command as written), with four
  competitions:
  - no policy, today;
  - `AnyRegisteredPerson`, today;
  - `AllowList` naming Tama, upcoming;
  - `OrganisersOnly`, past.

  What was checked:
  - **Tama (Competitor), 375 px wide:**
    - Score shows on the open and allow-list competitions only;
    - the menu button opens the navigation (no Organise) and choosing a link
      closes it;
    - a competition's page shows the Score placeholder;
    - the no-policy competition's Score URL and `/organise` both explain the
      refusal;
    - sign-out works from the person menu.
  - **Pete (Organiser), 1280 px wide:**
    - every competition offers Score, Results and Organise, in the order
      today, upcoming, past;
    - the sidebar shows Organise;
    - signing in returned him to the page he was on.
  - No console errors.
