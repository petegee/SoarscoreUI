# SoarscoreUI — Personas and jobs to be done

Who uses SoarscoreUI, where they are, and the jobs they hire it for. Every
screen, story and review is grounded here: a change should name the persona
and the job it serves, and be judged against that persona's device and
situation.

This document is about people and their goals, not about screens. It doesn't
say how a job is met today; the tree does that. It changes only when the
people or their jobs do.

## How to use this

- **Starting a story:** name the persona and job ids it serves (`C1`, `D2`)
  in its "Why it matters". A story that serves no job here is either missing
  a job (raise it with the owner) or not worth doing.
- **Designing a screen:** design for the persona's device and situation
  first. A screen that serves two personas serves its primary one first and
  must not slow it down for the other.
- **Reviewing:** ask whether the change makes the job quicker, clearer or
  more trustworthy for that persona, on that device. Adding a step to a
  frequent job (`C1`) is a finding.
- **Words:** personas and jobs use SoarScore2's vocabulary (CLAUDE.md
  "Domain glossary"). A job never needs a domain concept the engine doesn't
  have; if it seems to, raise it with the owner.

## What the app does not know

These hold for every persona. A design that relies on any of them is wrong,
however helpful it looks.

- **Where the contest is at.** The app doesn't know which group is flying,
  what is called next, or how far through the day the field is. Task-rounds
  need not be flown in round order, so draw order isn't flying order, and
  scores lag the flying. No "up next", "now flying" or "your turn" (CLAUDE.md
  "What this is"; law 6).
- **Arithmetic on scores.** Gaps to the next place, head-to-head tallies and
  projected placings are client arithmetic (law 3). Show the engine's values
  side by side and let the reader compare. If a job truly needs a derived
  figure, it is an engine change (an `ss_` story).
- **Class rules as prose.** The class definition gives a task's name, timing,
  flights and metrics, not a plain-language rule. Don't reconstruct rules
  from score terms (law 4).

## Personas at a glance

| Persona | Engine role | Device | Frequency | Primary area |
|---|---|---|---|---|
| **Competitor** | `Competitor`, or none; capture policy admits them | Phone, outdoors | Every flight, all day | Entering their own scores; their standing and draw |
| **Scorer for others** | Any person the capture policy admits | Phone, outdoors | Some flights, in bursts | Entering scores for pilots they timed |
| **Organiser** | `Organiser` | Laptop, at home or the club, days before | A few sessions per competition | Setting a competition up and making the draw |
| **Contest Director** | `Organiser` (v1 holds the CD's authority) | Laptop at the field; a phone when also flying | All day, between other duties | Running the day: outstanding scores, rulings, completing, finalising |
| **Results viewer** | Anyone signed in | Phone; sometimes a laptop or a screen | Whenever curious | Standings and round results |

**One person, several hats.** At a club contest the Organiser and the
Contest Director are often one person, and that person usually also flies.
Organising at the start of the day, completing and finalising are likely done
on a laptop; entering their own scores is likely done on their phone, where
they are a Competitor and `C1` comes first. Design each persona's screens for
that persona; don't merge them because one person may wear both hats. The
person switches hats; the screens don't blur.

---

## Competitor

The pilot. The reason the contest exists, and by far the most frequent user.

**Situation.** Standing on the field with a transmitter, a stopwatch or a
scorecard, in sun and wind, between flying their own groups and timing
others. Uses their own phone, between other things, with short attention. Connectivity
may be patchy. Enters their score whenever they can: straight after flying,
between rounds or at lunch.

**Device.** A phone, almost always. Designed at 375 px; a laptop is a
fallback, not a target.

**What matters most.** Speed and certainty: the fewest taps from opening the
app to a saved score, and no doubt about which entry they are saving. Under
the usual capture policy a competitor enters **their own** score; scoring
someone else is the Scorer-for-others persona.

### Jobs

- **C1 Enter my own score.** *When I've flown, I want to record what was
  observed for my flight, so my result counts and I can get on with the day.*
  - Success: from opening the app, the right entry's form is a tap or two
    away; enter, save, and straight on to the next one I haven't recorded
    ("enter, next, enter, next").
  - The app shows which entries are still unrecorded; the pilot chooses
    which to enter. It never presumes which one they just flew.
  - Before saving, round, task, group and spot are on screen, so a wrong
    entry is obvious.
  - The engine's result for the entry confirms the save.
- **C2 Catch up on several entries.** *When I've fallen behind (flying,
  timing others, lunch), I want to enter several scores in a row, in any
  order, so I'm up to date before the day ends.*
  - Success: every unrecorded entry is listed and reachable; none is gated
    on time or order (law 6).
- **C3 Fix a mistake in my score.** *When I've entered something wrong, I
  want to correct it, so my result is right.*
  - Success: recorded entries are easy to find; amending says what changed
    and why, alongside the original (measurements are never altered).
- **C4 Know my draw.** *When I'm planning my day or checking what's been
  called, I want to see my group, spot and task in each task-round, so I'm
  ready and in the right place.*
  - Success: every task-round I'm drawn in, in draw order, each with
    round, task, group, spot and a one-line task summary (working time,
    launches, what's measured, from the class definition).
  - The pilot matches what's called on the field to the plan; the app shows
    the plan, not the present.
- **C5 Know who I'm up against.** *When I look at my draw, I want to see who
  is in my group, so I know my competition in that task-round.*
  - Success: group-mates by name on each task-round; how often I meet each
    pilot across the competition, when the engine provides it.
- **C6 Know where I stand.** *When I have a moment, I want to see my place
  and who's around me, so I know how I'm doing.*
  - Success: standings open at my row, with my place, total and field size
    always in view, and my neighbours above and below.
  - Provisional or finalised, completeness and shared places are said as the
    engine says them. No result is not zero.
  - No gap figures (law 3).
- **C7 See how my group went.** *When a task-round's results are in, I want
  to see my score beside my group-mates', so I understand my result.*
  - Success: the engine's task-round result for my group, with me
    highlighted. Results are normalised within the group, so this is the
    comparison that means something.
- **C8 See my team's standing.** *When I'm in a scoring team, I want to see
  how the team is placed, so I know how we're doing.*

---

## Scorer for others

A person the competition's capture policy admits to enter scores for pilots
other than themselves: a competitor timing a group-mate, a helper or a named
scorer. Often the same human as a Competitor, wearing a different hat.

**Situation and device.** As the Competitor: phone, outdoors, in bursts,
often entering later from a paper card.

### Jobs

- **S1 Enter the score of a pilot I timed.** *When I've timed someone, I
  want to record what I observed for them, so their result counts.*
  - Success: choose the task-round, then the pilot by name or number,
    unrecorded pilots flagged; enter, save, and on to the next unrecorded
    pilot.
  - Never slower for the Competitor's own-entry job (C1), which comes first.
- **S2 Enter a batch from a card.** *When I've written several pilots'
  results on paper, I want to enter them one after another, so I'm done
  quickly.*
- **S3 Correct a score I entered.** *When I've made a mistake, I want to
  amend it with a reason, so the record is right.*

Scorers record raw observations only. Penalties and annulling entries are
rulings, the Contest Director's (engine policy: organiser-only).

---

## Organiser

The person who builds the competition. Administrative, not officiating.

**Situation.** At a desk, days or weeks before, with time to think. Wants it
right first time, and reuses what they can from previous competitions.

**Device.** A laptop. Dense layouts, tables and side-by-side views are
welcome. Every screen still works at phone width (CLAUDE.md), for the
occasional fix from the field.

### Jobs

- **O1 Create a competition.** *When an event is announced, I want to
  create it with its class, location and dates, so people can see it and I
  can set it up.*
- **O2 Register the field.** *When entries come in, I want to register
  competitors (from people already known, or new ones, or a pilot group I
  keep), so the field is ready for the draw.*
- **O3 Configure the rules for this event.** *When I set up, I want to bind
  the class's parameters and declare instruments (such as landing tapes), so
  the engine scores this event as intended.*
  - Success: only what the class definition declares, rendered from it (law
    4); one Save per settings page, one command per changed setting (law 5
    settings exception).
- **O4 Decide who may enter scores.** *When I know how the day will run, I
  want to set the capture policy, so the right people can enter scores on
  their phones.*
- **O5 Set up teams and protection.** *When the event has team
  classification or pilots who must be kept apart, I want to define scoring
  teams and protection groups, so the draw and results honour them.*
- **O6 Make a fair draw.** *When the field is set, I want to generate a
  draw, review its fairness and accept or reject it, so flying and capture
  can begin, and I can defend it if challenged.*
- **O7 Reuse my pilot groups.** *When I run events for the same people, I
  want to keep groups of pilots, so registering a field isn't repeated from
  scratch.*

---

## Contest Director

The official with authority over the running of the competition. In v1 the
engine's `Organiser` role holds this authority, and the CD is often the
Organiser.

**Situation.** At the field all day, with many duties besides the app:
briefing, calling groups, settling disputes, and sometimes flying. Wants to
see at a glance what still needs attention and act on it without hunting
across the app. Results must be trustworthy enough to announce and stand
behind.

**Device.** A laptop at the field table, mostly. A phone when away from the
table or flying: then the CD needs the essentials (what's outstanding,
standings), not the full desk.

### Jobs

- **D1 See what's outstanding.** *When I look up from the field, I want to
  see which task-rounds still wait on scores, and from whom, so I can chase
  them.*
  - Success: every task-round with who it is waiting on, refreshed as
    scores arrive. Outstanding scores, not where the contest is at.
- **D2 Close a task-round.** *When a task-round's scores are all in, I want
  to complete it (or reopen or annul it), so its results count as intended.*
  - Success: recording status and the results are beside the action, so the
    decision is made with the evidence in view.
- **D3 Make a ruling.** *When there's an infraction or an incident, I want
  to record a penalty, annul an entry or grant a reflight, so results
  reflect the decision.*
  - Success: the ruling is made where the entry or task-round is shown,
    one ruling per command (law 5), and the recomputed result is visible
    afterwards.
- **D4 Enter or fix a score for anyone.** *When a scorer can't, I want to
  enter or amend any pilot's score, so nothing is left missing.*
  - Organisers always pass the capture policy.
- **D5 Settle ties.** *When the engine reports a tie it can't break, I want
  to record the outcome, so placings are final.*
- **D6 Announce interim results.** *When the day ends or at lunch, I want
  current standings I can trust and read out, so pilots know where they
  stand.*
- **D7 Finalise.** *When the competition is over, I want to finalise the
  results (and reopen and re-finalise if I must), so they are a declared
  fact.*
- **D8 Check what happened.** *When a result is disputed, I want to see the
  record of what was entered, amended and ruled, and by whom, so I can
  explain or correct it.*

---

## Results viewer

Anyone signed in reading results: pilots between flights, organisers,
helpers, family on a laptop at home.

**Device.** Phone mostly; sometimes a laptop or a screen at the clubhouse.

### Jobs

- **R1 See the standings.** *When I'm curious, I want to see current
  standings, so I know who's leading.*
  - Success: provisional or finalised, completeness and shared places as the
    engine says them; refreshed as scores arrive.
- **R2 See a round's results.** *When I want detail, I want to see one
  task-round's results group by group, so I understand how they came about.*
- **R3 See team standings.** *When the competition has teams, I want to see
  team placings.*

---

## Relation to the engine's users

The engine's own user model is SoarScore2's `docs/users.md` (Organiser,
Contest Director, Scorer, Pilot). This document refines it for the UI:

- **Organiser and Contest Director** are kept as separate personas with
  separate jobs, although v1 gives both one engine role, `Organiser`.
- **Competitor** is a direct user here. Engine `users.md` describes the
  pilot as an indirect user who doesn't self-score; its capture-policy
  section, and the `OwnEntryOnly` and `CompetitorsOnly` policies, are what
  let a pilot enter their own score or others'. Which policy a competition
  uses is the organiser's choice; the UI serves whichever is set, and treats
  entering one's own score (C1) as the competitor's primary job.
- **Scorer for others** is the engine's Scorer: anyone the capture policy
  admits, recording raw observations only.
