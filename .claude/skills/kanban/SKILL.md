---
name: kanban
description: Work SoarscoreUI's kanban/ board as CLAUDE.md "Working the board" defines it. Covers raising a story, starting one (backlog to in-progress), parking one (to blocked), completing one with the tech-debt.md and deferred-decisions.md reconciliation, and raising an ss_ hand-over story for an engine change. Use whenever a story changes lane, when work needs a SoarScore2 change, or when debt or new scope turns up mid-story.
---

# Working the board

This puts CLAUDE.md "Working the board" into practice. CLAUDE.md is the rule;
if this skill and CLAUDE.md ever disagree, CLAUDE.md wins. Raise the
disagreement with the owner rather than inventing a convention.

**The board:** four lanes (`backlog/`, `in-progress/`, `blocked/`,
`completed/`) and two inventories at `kanban/` root:

- `tech-debt.md`: deferred debt;
- `deferred-decisions.md`: things decided *not* to do yet, with the
  reasoning. Read it before "fixing" something that looks missing.

The lane a file sits in is its status. Prose never is.

## Raise a story

1. Create `kanban/backlog/<name>.md`, named for the work
   (`score-capture.md`). The name is permanent and unique across lanes: code
   and the board cite stories by filename and work item, never by lane
   (`<name>.md WI-n`), so a `git mv` breaks no citation. `npm test` fails on a
   citation to a story that doesn't exist
   (`scripts/check-kanban-citations.mjs`).
2. Start it as a short stub, with a title, a status line, then What, Why it
   matters and Before starting:

   ```markdown
   # Story — <title> (<area>)

   **Status:** Backlog · **Raised:** <date> (<where it came from>)

   ## What
   ## Why it matters
   ## Before starting
   ```

   "Why it matters" names the persona and the job ids it serves from
   `docs/jobs-to-be-done.md` (`Serves: C1, C2`). If no job fits, raise that
   with the owner before going further.

3. Cross-check the requirement before it lands: against
   `docs/architecture.md`, the LADRs, and the engine's `docs/users.md` and NFRs. If
   you find an inconsistency, flag it, propose a fix, and ask before applying
   it.

The plan grows in place later, as `WI-n` work items.

## Start a story

1. Keep the lane thin: finish or park the story in hand before pulling
   another.
2. Move it **before writing any code**, with the status header in the same
   commit:

   ```sh
   git mv kanban/backlog/<name>.md kanban/in-progress/<name>.md
   # edit the **Status:** line, e.g. "In progress", then commit both together
   ```

3. Write the plan as `WI-n` work items in the file, and cite them from code
   by filename and number (`<name>.md WI-n`).
4. Decide on end-to-end coverage, and record it in the plan as one line:

   ```markdown
   **End-to-end:** extends `e2e/competition-day.spec.ts` / new spec `e2e/<name>.spec.ts` / none, because <reason>
   ```

   - An e2e test earns its cost when the behaviour depends on what the real
     engine does, which `src/test/fakeEngine.ts` can only imitate:
     - engine-computed values on screen;
     - policy refusals (capture policy, roles);
     - one person's action showing for another;
     - a new wire shape.
   - Rendering, form logic and refusal messages stay in Vitest. "None,
     because Vitest covers it" is the usual answer.
   - A story that changes a screen an e2e journey drives runs `npm run e2e`
     before it's done, even when it adds no test.

## While working

- **Debt** found or deliberately deferred becomes an entry in
  `kanban/tech-debt.md`: `- [ ] Heading. Description`, citing the story.
- **New scope** becomes a new stub in `backlog/`, never a silent addition to
  the story in hand.
- **A settled "not now"** becomes an entry in `deferred-decisions.md`, with
  the reasoning.
- **State lives in the tree.** Don't write a point-in-time audit of what the
  code doesn't do; it's stale on the next commit.
- **New domain concepts** are the owner's call. The vocabulary is
  SoarScore2's glossary.

## Park a story

When something outside the story stops it:

1. Record in the story what blocks it and what would unblock it.
2. Move it, with the status header in the same commit:

   ```sh
   git mv kanban/in-progress/<name>.md kanban/blocked/<name>.md
   # **Status:** Blocked (<what it waits on>)
   ```

If the blocker is the engine, raise an `ss_` story too (next section), and
name it in the blocked story.

## Hand an engine change to SoarScore2 (`ss_` story)

Law 1: never edit the SoarScore2 repo. Read it freely, with the Read, Grep
and Glob tools. Say what you want changed and why; never make the change.

1. Create `kanban/blocked/ss_<what>.md`, with **Status:** Blocked (awaiting
   SoarScore2).
2. Give it a **"Hand-over to SoarScore2"** section that stands on its own
   for an agent working in SoarScore2:

   ```markdown
   ## Hand-over to SoarScore2

   ### What
   ### Verified facts
   <!-- SoarScore2 path:line, and the commit observed -->
   ### Why it matters to the UI
   ### Proposed shape (SoarScore2 to settle)
   ### Design questions
   ### Acceptance
   ```

3. The owner takes it to the SoarScore2 side.
4. **When it lands:**
   - record what shipped in the story (a "What shipped" section, with the
     engine commit);
   - complete it as below;
   - unblock the UI stories that waited on it: move them back to
     `in-progress/` or `backlog/`, and update their status header.

## Complete a story

1. Meet CLAUDE.md "Definition of done":
   - lint, build and test are green;
   - `api:check` passes, if the engine contract changed;
   - every screen touched has had its persona's viewport check (CLAUDE.md
     "Definition of done");
   - `npm run e2e` passes, if the story touched a screen an e2e journey
     drives, and its **End-to-end** line is met;
   - `ui-reviewer` has been run over the diff, and each finding is fixed or
     recorded in `tech-debt.md`.
2. Reconcile the inventories:
   - in `tech-debt.md`, tick (`[x]`) what the story discharged, with a dated
     note, and add a `[ ]` entry for what it deferred;
   - in `deferred-decisions.md`, add what it decided not to do, and take out
     anything it took up.
3. Finish the story's own text first (plan as built, verification, and the
   **Status:** line, e.g. "Complete, built <date>").
4. Then move it, in the same commit as those edits:

   ```sh
   git mv kanban/in-progress/<name>.md kanban/completed/<name>.md
   ```

   Edits under `kanban/completed/` ask the owner first
   (`.claude/settings.json`). Finish before the move, not after.

## Never

- **Never edit a story in `completed/` to match later reality, and never
  delete one.** They are the historical record and describe the tree as
  built. Read them as history, not instructions; where two disagree, the
  newer one wins and says so.
- **Never act on a `file:line` or a test count from a completed plan without
  re-checking it.** They drift.
- **Never change a lane without `git mv`,** or the history won't follow the
  file.
