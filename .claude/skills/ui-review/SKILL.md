---
name: ui-review
description: Review a SoarscoreUI change (the current diff, a branch, or a kanban story's work) against CLAUDE.md's seven laws and code conventions, plus React, TypeScript, testing, usability, accessibility and security rules for this app. Use before a story moves to kanban/completed/ (CLAUDE.md "Definition of done"), when asked to review UI code, or when checking a diff for law breaks. Reports findings with file:line, rule and severity; it never fixes them.
---

# SoarscoreUI review

A review procedure, not an implementation one: read, judge, report. The
`ui-reviewer` agent (`.claude/agents/ui-reviewer.md`) runs it read-only.

The rules are in [references/checklist.md](references/checklist.md). Each has
an id (`L3`, `R2`, `Q4`, ...) for findings to cite. CLAUDE.md wins wherever
the checklist and CLAUDE.md disagree; report the disagreement as a finding.

## 1. Fix the scope

- **The current diff** (the default): `git status --short`, `git diff`,
  `git diff --staged`. Untracked files count; read them whole.
- **A branch:** `git diff main...HEAD` and `git log main..HEAD`.
- **A story:** read `kanban/<lane>/<story>.md` (What, its `WI-n` plan,
  Verification). Find its code with `git log --grep <story>` and
  `rg "<story>.md"`, then diff those commits.

List the files in scope before judging anything. Skip generated files
(`src/api/schema.d.ts`) except to note whether they changed.

## 2. Read for context

Read each changed file in full, not just the hunks: a hunk can look fine
while breaking a law three lines away. Follow each new import, query key and
command to where it is defined. Where the engine's contract matters, read
`src/api/schema.d.ts` and, read-only, the integrators guide named in
CLAUDE.md ("Grounding in the engine").

## 3. Walk the checklist

In this order, so the costly findings come first:

1. **Laws** (`L1`–`L7`). Lint enforces parts of laws 3 and 4 and of the code
   conventions; the checklist says what lint can't see. Check it by eye.
2. **Code conventions** (`C`).
3. **React** (`R`) and **TypeScript** (`T`).
4. **Tests** (`Q`): is the changed behaviour tested, refusal paths included?
5. **Usability and accessibility** (`U`). A screen the diff touches needs its
   persona's viewport check (`U1`). You can't see the screen, so if the story
   or the change doesn't record that check, report it as unverified.
6. **Security** (`S`).
7. **Board** (`B`), when reviewing a story.

Every `eslint-disable` the diff adds is a finding to judge: a law rule may be
disabled only with a reason and a matching `[ ]` entry in
`kanban/tech-debt.md`.

## 4. Report

Findings only; don't edit files, and don't fix while reviewing. One line per
finding, most severe first:

```
<severity> · <file>:<line> · <rule id> <rule name> · <finding>
P0 · src/score/Example.tsx:42 · L6 never gate on time or order · Capture is disabled until the previous round completes. Disable only on the structural refusals.
```

- **Severity:**
  - `P0`: a law broken, a security hole, or data a scorer could lose.
  - `P1`: wrong behaviour, an unhandled refusal, or an accessibility failure.
  - `P2`: a missing test or a convention broken.
  - `P3`: maintainability or polish.
- **Location:** `file:line` in the working tree, as it is now.
- **Rule:** the checklist id and its name.
- **Finding:** what is wrong and what would fix it, in a sentence or two.

Then, briefly:

- **Clean:** the checklist sections that held.
- **Not verified:** what a read-only review can't settle, such as the
  viewport check (`U1`), a run against the real engine, or `api:check`.

If there are no findings, say so plainly; don't pad with nits.
