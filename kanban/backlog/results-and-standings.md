# Story — Results and current standings (Results)

**Status:** Backlog · **Raised:** 2026-10-02 (LADR-0001)

## What

For anyone signed in:
- current standings (`/competition-result`);
- per-round results (`/task-round-result`);
- team standings (`/competition-team-result`) where team classification is on.

All of it is polled: every 15–30 s on phones, 5 s on a big screen. Standings
are marked provisional with how much of each task-round is recorded
(`/task-round-recording`). Pending tie-breaks appear as annotations.

Score reads that refuse by design are shown as an actionable state, not an
error page. For example, `score.reflightRequiresRuling` reads as "waiting on a
ruling" for viewers, with a link to the fix for organisers.

## Why it matters

Interim results and standings are announced during the day. The owner's v1
scope is "current standings, to what is known at that point only", which is
exactly what the engine derives.

## Before starting

- **Names** come from `/competition-roster`, which any signed-in caller may
  read (engine prerequisite 1, landed 2026-10-02).
- **Law 3 (no score arithmetic).** Render engine values as they arrive.
  Consider a lint rule that forbids arithmetic operators in the
  score-rendering module.
- After finalisation, show any gap between derived and declared results.
  Never reconcile them (integrators guide §8.3).
