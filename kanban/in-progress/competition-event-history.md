# Story — Competition event history (Organise)

**Status:** In progress — reviewed and browser-checked 2026-10-23, ready to complete on the owner's sign-off · **Raised:** 2026-10-20

## What

The organiser's audit view of one competition: every event the engine recorded,
read from `GET /competition-event-log` and shown as the engine groups it.

- The competition stream first, then each entry stream in contest order.
- One line per event: the engine's `name`, its human `summary`, and the
  append-time actor.
- A filter over stream labels, event names and summaries.
- An opt-in payload switch (`IncludePayload`) that reveals the engine's raw
  event JSON.

## Why it matters

The log is the trust model's audit surface: it answers questions the
`/competition` fold cannot, such as why a draw was rejected (`DrawRejected` is
invisible to the fold). Organisers currently have no way to read it.

## Event times (engine landed 2026-10-21)

Each card shows `recordedAt`, the engine's append time, in the viewer's local
time (`formatRecordedAt` in `src/organise/eventHistory.ts`; a `<time>` element
carries the instant). The engine delivered it as
`completed/ss_event-log-timestamps.md`. The page still shows the engine's
per-stream grouping: no interleaved timeline yet, which is a separate story if
wanted.

## Before starting

- The engine endpoint is read-only and open to any signed-in caller
  (`SoarScore2/src/Soarscore.Application/Auth/CommandPolicyTable.cs:114`);
  the page is still gated to Organisers in the UI, as the Organise area is.
- The log has **no cross-stream timeline** — entry-scoped events carry no
  timestamp — so the UI keeps the engine's stream grouping and never pretends
  to a global order.
- The page is display-only: no parsing of summaries and no arithmetic (laws 3
  and 7).

## Plan, as built

- **WI-1, reads** (`src/organise/queries.ts`): `useCompetitionEventLog()`,
  keyed by competition and the payload choice, because the engine omits
  payloads by default; `usePersonNames()`, which resolves the log's actor ids
  through `/person` (shared `keys.person` cache). The log carries only a
  `personId`; the engine leaves name resolution to the client.
  `src/results/queries.ts`'s payload read keeps its own key so the shapes
  never share a cache entry.
- **WI-2, wording** (`src/organise/eventHistory.ts`): pure helpers. Event
  names read as titles ("Penalty recorded"); actors are keyed by person id;
  events with no named person (no actor, system, machine, anonymous) share
  one "no named person" key. An id is never shown: a person whose name can't
  be read says so.
- **WI-3, page** (`src/organise/EventHistoryPage.tsx`): organisers-only
  guard. Every event is a card of one shape: title and version, the engine's
  summary, then who did it. Stream accordion (competition open first), a text
  search that also matches names, a "Done by" person filter (with counts) and
  the opt-in payload switch.
- **WI-4, route and entry point** (`src/router.tsx`,
  `src/organise/CompetitionSetupPage.tsx`):
  `/competitions/$competitionId/organise/history`, lazy-loaded, linked from
  Setup.
- **WI-5, fake and tests** (`src/test/fakeEngine.ts`,
  `src/organise/eventHistory.test.tsx`): the fake honours `IncludePayload`,
  labels entry streams and can emit unattributed and unresolvable actors.

## Verification

- `npm test`, `npm run lint`, `npx tsc -b`: clean (11 tests in
  `eventHistory.test.tsx`: cards with names, no ids shown, person filter and
  its picker counts, name search, payload opt-in, organiser gate, helpers).
- Against a rebuilt local engine (2026-10-21): Club day showed old events as
  "Who did this wasn't recorded." and new ones `By Pete`; the picker offered
  Everyone / Pete (4) / No named person (2) and both filters narrowed
  correctly. No console errors, no horizontal overflow.
- The engine omits `actor` (rather than sending `null`) for events from before
  attribution; the helpers accept both.
- Not done (as built): a screenshot or a true 375 px pass (the desktop window
  wasn't visible to the browser tool).
- **375 px browser check, 2026-10-23**, as Pete against the running local
  engine and the dev UI, on "EventHisttory1" (32 events): heading, Refresh,
  Search, "Done by" (Everyone / Pete (32)), the payload switch and the
  competition stream's cards all fit with no sideways scroll. With payloads
  on, each payload block scrolls inside its card and the page stays 375 px
  wide. Times showed in local time.

## Review (2026-10-23)

`ui-reviewer` over the story's code (ec76e18). No law breaks, nothing at P0
or P1. Findings and what was done:

- **P2, fixed.** No test covered a refused log read or a failing `/person`
  lookup. Added: the log refused with `auth.forbidden` shows "Couldn't load
  this" with Try again; a `/person` failure shows "Who did this couldn't be
  read." and never an id.
- **P2, left to `engineering-rigour.md` WI-6.** The fake's `eventLog()`
  builds untyped streams and events; typing `fakeEngine.ts` against the
  schema is that work item.
- **P3, fixed.** The page header said the log "has cross-stream timeline";
  it now says "no". The page and route cite the right work items (WI-3, WI-4).
- **P3, fixed.** Two or more people whose names can't be read now show as
  "Unknown person 1", "Unknown person 2" in "Done by", never as identical
  labels. Tested.
- **P3, fixed.** Only the first load waits for names. A later read that
  brings a new actor (Refresh, the payload switch) keeps the page and its
  filters in place.
- **P3, noted.** The in-progress lane is wide; this story is ready to leave
  it.

`npm run lint`, `npm run build` and `npm test` pass after the fixes.
