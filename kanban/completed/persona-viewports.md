# Story — Viewport rule by persona (Shell)

**Status:** Complete, built 2026-11-12 · **Raised:** 2026-11-11 (UX review against
`docs/jobs-to-be-done.md`)

## What

Replace "Phone first: check every screen at 375 px wide" with a rule by
persona:

- **Competitor, Scorer and Results screens** are designed at 375 px; that is
  their main check.
- **Organiser and Contest Director screens** are designed at about 1280 px.
  At 375 px they must still be usable: no sideways page scroll, every action
  reachable.

Update CLAUDE.md ("Code conventions", "Definition of done"), the `ui-review`
checklist (`U1`), and `docs/architecture.md` §4 to match.

## Why it matters

`docs/jobs-to-be-done.md`: competitors almost always use a phone; organisers
and CDs mostly a laptop. One phone-first rule makes the director's screens
phone-shaped (the Day board is a stack of cards) and gives them no reason to
use a laptop's width for D1–D8 and O2–O6.

## Before starting

- **Owner approval.** CLAUDE.md and `docs/` change; the owner agrees the
  wording first.
- **Lands before** `director-shell-run-the-day.md` and
  `director-prepare-and-draw.md`, which are checked against it.
- **Related:** `installable-app.md` (home-screen install for C1), worth
  taking with `competitor-shell.md`.

## Plan

A conventions story: it changes the rule and every place that states it, and
no screen. `docs/jobs-to-be-done.md` already grounds the rule (competitor,
scorer and results viewers on phones; organiser and Contest Director on
laptops) and needs no edit; the engine (`SoarScore2`'s `docs/users.md`,
NFR-3) makes no device assumption, so nothing there conflicts. The owner
approved the wording below (2026-11-11), which covers the `CLAUDE.md` edit and clears the `docs/` edit
(`.claude/settings.json` asks the owner first, but only under `docs/**` and
`kanban/completed/**`, not `CLAUDE.md`). The Organiser and Contest Director
design width, "about 1280 px", is a laptop width; `docs/architecture.md` §7's
"big screen" (a viewport at least 1200 px wide) is a results-polling
breakpoint, not a design width, so the two are different things and don't
conflict.

### Before starting, settled

- **Owner approval** — given for this wording. The story can proceed.
- **Lands before** `director-shell-run-the-day.md` and
  `director-prepare-and-draw.md` — they build the laptop-shaped screens and
  already name this rule as their dependency. This story sets the rule; they
  follow it. No edit to those files here.
- **Related `installable-app.md`** — out of scope; it stays its own story, to
  be taken with `competitor-shell.md`. No stub raised: it exists.
- **End-to-end** — settled as **none** (line below). It changes conventions,
  not screens, so no journey's behaviour changes. The open check — whether
  the e2e `phone` project needs a `desktop` counterpart for director
  journeys — resolves to no: `playwright.config.ts` runs every spec under
  both the `phone` and `desktop` projects, so `e2e/organiser-day.spec.ts`
  already drives the director journey at a desktop width.

**End-to-end:** none, because it changes conventions, not screens; the
`desktop` Playwright project already drives the director journey
(`e2e/organiser-day.spec.ts`).

### WI-1 — CLAUDE.md "Code conventions": state the rule

File `CLAUDE.md`, "Code conventions", the `Screens use Mantine` bullet.

Replace:

```
  - Phone first: check every screen at 375 px wide.
```

with:

```
  - Viewport by persona (`docs/jobs-to-be-done.md`): design Competitor,
    Scorer and Results screens at 375 px; design Organiser and Contest
    Director screens at about 1280 px. Every screen still works at 375 px:
    no sideways page scroll, every action reachable.
```

### WI-2 — CLAUDE.md "Definition of done": the check

File `CLAUDE.md`, "Definition of done", the viewport bullet.

Replace:

```
- every screen it touched has had its 375 px check;
```

with:

```
- every screen it touched has had its persona's viewport check (CLAUDE.md
  "Code conventions"): 375 px on every screen, and about 1280 px on Organiser
  and Contest Director screens;
```

### WI-3 — CLAUDE.md "Browser checks": the width to open

File `CLAUDE.md`, "Browser checks against the local engine", the last bullet.
This is the same rule where the check is actually made; leaving it would
contradict WI-1. Beyond the three spots the story names, so flagged for the
owner with the rest.

Replace:

```
- **The UI** is the `dev` configuration in `.claude/launch.json`
  (preview_start). Check at 375 px, and reset the viewport afterwards.
```

with:

```
- **The UI** is the `dev` configuration in `.claude/launch.json`
  (preview_start). Check at the persona's design width (CLAUDE.md "Code
  conventions"), and reset the viewport afterwards.
```

### WI-4 — ui-review checklist U1

File `.claude/skills/ui-review/references/checklist.md`, "Usability and
accessibility", item U1.

Replace:

```
- **U1 375 px.**
  - Every screen touched works at phone width: no sideways scroll, and every
    control is reachable.
  - It's checked in the browser (CLAUDE.md "Browser checks"), and the story
    records that check.
  - A read-only review reports it as unverified.
```

with:

```
- **U1 Viewport by persona.**
  - Competitor, Scorer and Results screens are designed at 375 px; Organiser
    and Contest Director screens at about 1280 px.
  - Every screen touched works at 375 px: no sideways scroll, and every
    control is reachable. Organiser and Contest Director screens are also
    checked at about 1280 px.
  - It's checked in the browser (CLAUDE.md "Browser checks"), and the story
    records that check.
  - A read-only review reports it as unverified.
```

### WI-5 — ui-review skill prose: the review's own words

File `.claude/skills/ui-review/SKILL.md`. Two places restate the 375 px check
and would contradict U1. Beyond the three spots the story names, so flagged
with WI-3.

§3.5 — replace:

```
5. **Usability and accessibility** (`U`). A screen the diff touches needs its
   375 px check. You can't see the screen, so if the story or the change
   doesn't record that check, report it as unverified.
```

with:

```
5. **Usability and accessibility** (`U`). A screen the diff touches needs its
   persona's viewport check (`U1`). You can't see the screen, so if the story
   or the change doesn't record that check, report it as unverified.
```

§4 — replace:

```
- **Not verified:** what a read-only review can't settle, such as the 375 px
  check, a run against the real engine, or `api:check`.
```

with:

```
- **Not verified:** what a read-only review can't settle, such as the
  viewport check (`U1`), a run against the real engine, or `api:check`.
```

### WI-6 — kanban skill: the completion check

File `.claude/skills/kanban/SKILL.md`, "Complete a story" step 1, which
restates CLAUDE.md "Definition of done". Beyond the three spots the story
names, so flagged with WI-3.

Replace:

```
   - every screen touched has had its 375 px check;
```

with:

```
   - every screen touched has had its persona's viewport check (CLAUDE.md
     "Definition of done");
```

### WI-7 — docs/architecture.md §4

File `docs/architecture.md`, §4 "Areas, screens and the API", the layout
sentence.

Replace:

```
The layout (`src/shell/Shell.tsx`) is a Mantine `AppShell`, phone first. On a
phone the navigation folds behind a menu button.
```

with:

```
Screens are designed for their persona's device (`docs/jobs-to-be-done.md`):
Competitor, Scorer and Results screens at 375 px; Organiser and Contest
Director screens at about 1280 px. Every screen still works at 375 px: no
sideways page scroll, every action reachable. The layout
(`src/shell/Shell.tsx`) is a Mantine `AppShell`; on a phone the navigation
folds behind a menu button.
```

### WI-8 — inventories and follow-ups

- **tech-debt.md:** one `[ ]` entry for the source comments that still state
  the old phone-first / 375 px rule — `src/shell/Shell.tsx` (its opening
  comment, "Phone first") and `playwright.config.ts` (the `phone` project's
  comment, "every screen checked at 375 px") — to be reworded when those
  files are next touched, or by `competitor-shell.md` /
  `director-shell-run-the-day.md` when they rework the shell. This story
  changes no source. Raised now, in WI-8, so it is not lost.
- **deferred-decisions.md:** none. Nothing is settled as "not now".
- **New `backlog/` stub:** none. The work the rule implies on real screens is
  already owned by `competitor-shell.md`, `director-shell-run-the-day.md` and
  `director-prepare-and-draw.md`.
- **`ss_` story:** none. No engine change.

### WI-9 — verify and ship

- `npm test` — the kanban citation check runs in it
  (`scripts/check-kanban-citations.mjs`); for a docs-only change this is the
  real gate.
- `npm run lint` (eslint does not lint Markdown, so it is trivially clean)
  and `npm run format:check` (`.prettierignore` excludes `*.md`, so it does
  not cover these files either).
- `npm run build` and `npm run e2e` are not required: no source or screen
  changes.
- Run `ui-reviewer` over the diff; fix or record each finding.
- Confirm the `docs/` and `CLAUDE.md` edits carry the owner's approval
  (2026-11-11).
- The story moves `backlog/` → `in-progress/` (status header) when work
  starts, and `in-progress/` → `completed/` (status header) on completion,
  per the kanban skill ("Start a story"; "Complete a story").
