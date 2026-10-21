# SS Story — A recorded-at time on every event-log event

**Status:** Completed — landed in SoarScore2 `cd357c7` on 2026-10-21 · **Raised:** 2026-10-21 (`in-progress/competition-event-history.md`)

## What

The organiser's event history can't say when anything happened.
`GET /competition-event-log` gives each event a version, name, summary, payload
and actor, but no time. This story asks SoarScore2 to add the time the event
was appended to the log, so every card can show it.

## What shipped

SoarScore2 `cd357c7` ("Add RecordedAt (store append time) to every event-log
event"): `EventLogEventView.recordedAt`, a **non-null** UTC `date-time` taken
from the store's own event timestamp (Marten and Fisher), the same meaning for
every event. The response keeps its per-stream grouping and does not offer a
flat timeline, though a client can now build one. The UI consumed it in
`in-progress/competition-event-history.md`.

## Blocking note (as raised)

- **The history page ships without times.** Each card shows what happened and
  who did it; the order within a stream is the engine's version order.
- **The UI won't fill the gap itself.**
  - Only some payloads carry their own `At`, and for others it means something
    else (a flight's capture time, a registration time). Showing those would
    give some cards a time and others none, and mix "when it was recorded"
    with "when it happened".
  - Payloads are opt-in and the UI never parses them (law 3, and the log is the
    engine's account, not ours).
- **When it lands**, a small UI story regenerates `schema.d.ts`, shows the time
  on each card in the organiser's local time, and can order or interleave the
  streams by it (see the open question below).

## Hand-over to SoarScore2

### What

Add a non-null `recordedAt` (UTC instant, `date-time`) to `EventLogEventView`,
set from the moment the event was appended to the store, for every event in
every stream.

### Verified facts (SoarScore2 `d65842b`, observed 2026-10-21)

- `src/Soarscore.Application/IEventStore.cs:64`:
  `RecordedEvent(Guid StreamId, long Version, long Position, Actor? Actor, IDomainEvent Event)`
  has no timestamp. This is what `GetCompetitionEventLog` reads.
- `src/Soarscore.Application/Queries/Competitions/GetCompetitionEventLog.cs`:
  `EventLogEventView(long Version, string Name, string? Summary, JsonElement? Payload, Actor? Actor)`.
  Its header comment says a global timeline "is not reconstructible
  (entry-scoped events carry no timestamp)", so streams are grouped.
- A few events embed their own `At` in the payload, for example `EntryOpened`
  (`src/Soarscore.Domain/Entries/EntryEvents.cs:64`) and `FlightOpened` (`:71`).
  Most do not (`MeasurementCaptured`, `PenaltyRecorded`, `EntryAnnulled`, most
  competition-stream events).
- The live `/openapi/v1.json` `EventLogEventView` lists only `version`, `name`,
  `summary`, `payload`, `actor`.

### Why it matters to the UI

- An audit view is much less useful without times: "when was the draw
  rejected?", "when was this score changed?", "was that before or after
  the round was completed?".
- Provenance already travels with each event (`actor`). The time is the other
  half of "who did what, when".

### Proposed shape (SoarScore2 to settle)

- `recordedAt` on `EventLogEventView`, additive (NFR-2): a new field, no
  change to existing ones.
- Taken from the store's append time, not from payload fields, so it means the
  same thing for every event.
- Events appended before the store kept a time may need `recordedAt` to be
  nullable; the UI would show nothing for those, the same way it handles a
  missing actor.

### Design questions

- Does the store (Fisher) already persist an append time per event, or does
  that need a schema change and a backfill?
- If every event has a time, is a cross-stream timeline now reconstructible?
  Should the response then offer a flat, time-ordered view as well as the
  per-stream grouping?
- Should the time be exposed on other reads that cite events, or only here?

### Acceptance

- `GET /competition-event-log` returns `recordedAt` on every event of every
  stream, in UTC, with and without `IncludePayload`.
- The value is the append time and is the same however the log is read.
- Existing fields and the response's grouping are unchanged, and the OpenAPI
  document lists the new field.
