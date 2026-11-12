# SoarscoreUI review checklist

Rules for the `ui-review` skill. Cite a finding by its id. CLAUDE.md is the
authority: the laws and conventions below restate it for review, and where
they differ, CLAUDE.md wins.

## Laws (CLAUDE.md "Laws")

Breaking one is a design error, so it's a `P0`.

- **L1 Never edit SoarScore2.**
  - The change writes nothing under `~/Source/SoarScore2`.
  - An engine need is an `ss_<what>.md` story in `kanban/blocked/`. Its
    "Hand-over to SoarScore2" section stands on its own: What, Verified facts
    (SoarScore2 `path:line` and the commit observed), Why it matters to the
    UI, Proposed shape, Design questions, and Acceptance.
- **L2 Pure client.**
  - No backend, BFF, proxy or serverless function, and no other API.
  - Every call goes through `useEngine()`. Lint bans `fetch` and
    `openapi-fetch` outside `src/api/`.
- **L3 No score arithmetic.**
  - Scores, totals, placings and normalisation come from engine reads,
    rendered as they arrive, and are shown through `src/shell/formatScore.ts`.
  - Look for sorting or ranking by a score, ties worked out in the client,
    sums, dropped rounds, "points behind" deltas and percentages.
  - Lint only covers `src/results/` and `src/score/EntryOutcome.tsx`. Check
    anything else that shows a score by eye.
- **L4 No class-specific logic.**
  - Nothing branches on a class code or name, or on the name of a metric,
    parameter, task, flight or penalty.
  - Labels, inputs and pickers come from `GET /class-definition`.
  - Lint catches comparisons with string literals
    (`laws/no-class-specific-logic`). Look also for maps keyed by those names,
    regexes on them, units guessed from a name, and copy written for one
    class.
- **L5 Task-based UI.**
  - One user action issues one intent command, named as the API names it.
  - Settings exception (CLAUDE.md law 5): a settings page's Save may send
    one command per *changed* setting, in turn, with each refusal shown
    against its setting. Flag a Save that sends unchanged settings or adds
    an action the organiser didn't take.
  - No button fires a batch of commands. The one composite is recording a
    flight: `open-entry` → `open-flight` → `capture-measurement`.
- **L6 Never gate on time or order.**
  - Capture is offered whenever it's structurally possible: whatever the
    clock says, and whether or not earlier rounds are in.
  - Disable only on structural refusals: not drawn, withdrawn, entry already
    open, task-round closed.
- **L7 The server is the source of truth.**
  - Every command is followed by a re-query (invalidate the keys it affects),
    and live views poll at the intervals in `docs/architecture.md` §7.
  - No copy of server state outside the query cache: no state, context or
    storage mirror of query data, and no optimistic value left standing
    without a refetch.
  - Lint bans browser storage outside the draft and sign-in files.

## Code conventions (CLAUDE.md "Code conventions")

- **C1** The engine is reached only through `useEngine()`: `query(path,
  params)` and `command(path, body?)`.
- **C2 Wire types are generated.**
  - Types come from `src/api/schema.d.ts` (`Schema<'Name'>`). It is never
    hand-written or edited.
  - An engine change means `npm run api:generate`, a fix for what `tsc`
    flags, and a green `npm run api:check`.
- **C3 Branch on `ApiError.code`**, never on `detail` or message text.
  `network.unreachable` and `http.<status>` are codes too.
- **C4 Server state lives in TanStack Query.**
  - Queries are keyed by endpoint and parameters.
  - Mutations invalidate what they affect.
  - The signed-in person comes from `useSession()` or `usePerson()`.
- **C5 Screens and links.**
  - Screens use Mantine.
  - URLs live in `src/router.tsx`.
  - Internal links use `src/shell/links.tsx`, never a bare `<a href>` or
    `window.location`.
- **C6 Access.**
  - What a person may see is decided in `src/shell/access.ts`, and only to
    show or hide.
  - The engine's `auth.*` refusal is still handled.
- **C7 Development-only code** loads behind `import.meta.env.DEV`.
- **C8 Domain vocabulary.**
  - Names, types and copy use SoarScore2's glossary terms.
  - A new domain concept is raised with the owner, not invented.
- **C9 Story citations.** Code cites `<story>.md WI-n` by filename, never by
  lane, and the story exists (`scripts/check-kanban-citations.mjs` checks it
  in `npm test`).

## React

- **R1 Derive; don't sync.** A value computable from props or query data is
  computed in render (or `useMemo`), not copied into state by an effect.
- **R2 No `useEffect` for data.**
  - Reads are `useQuery`, and commands are `useMutation`.
  - Effects are for outside systems only (focus, subscriptions), with
    cleanup.
- **R3 Keys.** List keys are stable ids from the data, such as an id or a
  flight `sequence`, never an array index for a list that can change.
- **R4 Refusals.**
  - Every mutation has a visible error path.
  - It branches on `ApiError.code` (C3).
  - `auth.notAuthenticated`, `auth.forbidden` and
    `auth.capturePolicy.denied` each get a clear message, not a crash or a
    silent no-op.
- **R5 Every query has its states:** loading, empty and failed
  (`PageLoader` and `LoadFailed` in `src/shell/notices.tsx`).
- **R6 Unsaved input survives.** A form whose loss would hurt a scorer keeps
  a draft (`src/score/useDraft.ts`).

## TypeScript

- **T1** No `any`, explicit or implied, and no `@ts-ignore` or
  `@ts-expect-error` without a reason.
- **T2** No `as` on wire data (responses, `ApiError.defects`, parsed JSON).
  Narrow it with checks, or use the schema type. `as const` is fine.
- **T3** No hand-written wire types (C2).
- **T4** No non-null assertions (`!`) on engine data. Optional fields stay
  optional. Id `value` is optional in the schema (`kanban/tech-debt.md`), so
  use the existing fallback.
- **T5** A switch on an engine enum is exhaustive (a `never` check), so a
  new value fails `tsc`.

## Tests

- **Q1** Behaviour is tested through the screen, with Testing Library role
  queries (`getByRole` and `findByRole` with a `name`), not test ids or
  CSS.
- **Q2** Interactions use `userEvent`, not `fireEvent`.
- **Q3 Refusal paths are tested.**
  - Each refusal the screen handles has a test: `auth.*`, the structural
    refusals, and replay or concurrency conflicts.
  - Each one uses the engine's real code.
- **Q4 `FakeEngine` speaks the schema.**
  - `src/test/fakeEngine.ts` responses are typed from `schema.d.ts`, without
    casts.
  - Codes are the engine's.
- **Q5** A command is asserted by its name and body. Where it matters, so is
  the re-query that follows it.
- **Q6** Tests have no sleeps: use `findBy*` and `waitFor`.
- **Q7 End-to-end is decided.**
  - The story's plan has an **End-to-end** line (kanban skill, "Start a
    story"), and the diff meets it.
  - Behaviour that depends on the real engine (computed values, policy
    refusals, one person's action showing for another, a new wire shape) is
    covered in `e2e/`, or the line says why not.
  - A diff that changes a screen an e2e journey drives records an
    `npm run e2e` pass. A read-only review reports it as unverified.

## Usability and accessibility

- **U1 Viewport by persona.**
  - Competitor, Scorer and Results screens are designed at 375 px; Organiser
    and Contest Director screens at about 1280 px.
  - Every screen touched works at 375 px: no sideways scroll, and every
    control is reachable. Organiser and Contest Director screens are also
    checked at about 1280 px.
  - It's checked in the browser (CLAUDE.md "Browser checks"), and the story
    records that check.
  - A read-only review reports it as unverified.
- **U2 Touch targets.** Primary actions on field screens are easy to hit with
  a thumb: aim for 44 × 44 px (WCAG 2.5.5), and never go below 24 × 24 px
  (WCAG 2.5.8).
- **U3 Labelled controls.**
  - Every input and button has an accessible name (`label` or
    `aria-label`).
  - Number inputs set `inputMode`.
  - Errors are tied to their field.
- **U4 Announced outcomes.**
  - Save confirmations and failures are announced: `role="status"`,
    `role="alert"` or a live region, not only a colour change.
  - Focus lands somewhere sensible afterwards.
- **U5 Copy** uses the domain's words and says what to do next. The
  engine's `detail` is shown raw only where that is the designed fallback.
- **U6 Colour** is never the only signal.
- **U7 Persona and job** (`docs/jobs-to-be-done.md`).
  - The change serves a named job, on that persona's device and in their
    situation.
  - It doesn't add steps to a frequent job (`C1`).
  - It doesn't slow a screen's primary persona down for a secondary one.
  - It doesn't rely on anything listed under "What the app does not know".

## Security

- **S1** No `dangerouslySetInnerHTML`, `innerHTML`, `eval` or
  `new Function`.
- **S2 Tokens.**
  - Tokens stay in memory (LADR-0001).
  - None go into storage, logs, URLs or error text.
  - No `console.log` of auth state.
- **S3 Development-only code.**
  - The development sign-in and persona tokens are behind
    `import.meta.env.DEV`.
  - `npm run build`'s bundle check passes.
- **S4** Configuration holds only public `VITE_*` values: no secret in the
  SPA.
- **S5** External links carry `rel="noopener noreferrer"`.

## Board (when reviewing a story; see the `kanban` skill)

- **B1** The story's lane and its `**Status:**` header agree, and code was
  written while it sat in `in-progress/`.
- **B2 Reconciled inventories.**
  - Every debt the work identified or deferred is a `[ ]` entry in
    `kanban/tech-debt.md`.
  - What it discharged is ticked.
  - A settled non-decision is in `kanban/deferred-decisions.md`.
- **B3** Scope that grew is a new `backlog/` stub, not a silent addition.
- **B4** No story in `kanban/completed/` was edited, and none was deleted.
