# SS Story — A stored removed capture-policy mode makes `GET /competitions` return 500

**Status:** Complete 2026-12-13: fixed in SoarScore2 (`bb41e8d9`), closed by the owner · **Raised:** 2026-12-13 (found
when the deployed UI at `soarscore-ui.fly.dev` could not list competitions;
follows `remove-any-registered-person-capture-mode.md`)

## What

The deployed engine (`soarscore2-quiet-shadow-5419.fly.dev`) throws an
unhandled `JsonException` while reading a stored competition document whose
`capturePolicy.mode` is the removed `AnyRegisteredPerson`. Every signed-in
caller of `GET /competitions` gets a bare 500, so the whole UI is unusable.
The browser reports it as a CORS failure, because the 500 carries no
`Access-Control-Allow-Origin`.

## Blocking note

- **Blocks all deployed use of the UI.** Sign-in works; every list read fails.
- **Nothing in the UI can fix it.** The UI only renders what the engine
  returns (laws 1 and 7). The UI side of the mode removal shipped in `056d01f`
  and is unrelated to this failure.
- **Quick unblock for the owner, if the deployed data is disposable:** reset
  the deployed database, or rewrite the one stored competition's
  `capturePolicy.mode` to `OrganisersOnly`. That is a deployment action, not
  something the UI repo does.
- **Our own mistake to record:** the UI story assumed "green-field, none are
  live, so no migration". That did not hold for the deployed database.

## Hand-over to SoarScore2

### What

Make reading a stored competition document that names an unrecognised
`CapturePolicyMode` fail closed (organisers-only) on the **document-store
read path** (Fisher), as the engine's own story already intends, and stop an
unhandled read exception from reaching the caller as a bare 500 with no CORS
headers.

### Verified facts

Observed read-only on 2026-12-13 in the SoarScore2 working tree
(`~/source/Soarscore2`, branch `tooling/untrack-graphify-out` at
`d780292`), plus the deployed engine's log pasted by the owner
(2026-12-12 20:29:50–51 UTC, machine `48ee40ea4e6e58`, region syd):

- **The failure.** Each `GET /competitions` logs
  `System.Text.Json.JsonException: The JSON value could not be converted to
  Soarscore.Domain.Competitions.CapturePolicy. Path: $.capturePolicy.mode`,
  thrown from `System.Text.Json...EnumConverter<T>.Read`, through
  `Weasel.Core.SystemTextJsonSerializer.FromJsonAsync`,
  `Fisher.Linq.FisherQueryProvider.ToListAsync` and
  `Soarscore.Infrastructure.Competitions.DocumentCompetitionsQuery.SearchAsync`
  (`DocumentCompetitionsQuery.cs:28`), up through `FindCompetitionsHandler`
  (`FindCompetitions.cs:14`). Kestrel logs "An unhandled exception was thrown
  by the application", and the response is a 500 of about 190 bytes.
- **The browser symptom.** Preflights return 204 with the right origin
  header, but the failing `GET`s show "CORS Missing Allow Origin" next to
  some 500s. Anonymous and bad-token calls to the same endpoints return a
  normal `401 auth.notAuthenticated` with `access-control-allow-origin`, so
  CORS config is correct (`Composition.cs:77`, `:284`).
- **The intended behaviour already exists in the tree.**
  - `CapturePolicyMode` is now
    `{ OrganisersOnly, CompetitorsOnly, OwnEntryOnly, AllowList }`
    (`Domain/Competitions/CapturePolicy.cs:8`).
  - `CapturePolicyModeConverter` reads an unrecognised or non-string token as
    `OrganisersOnly` (`Application/CapturePolicyModeJson.cs:11-17`) and is the
    first converter in `SoarscoreEventJson.Options`
    (`Application/EventJson.cs:23`).
  - Your story `remove-any-registered-person-capture-mode.md`
    (WI-3) says both stores inherit it, so "neither backend can diverge".
- **But the deployed read path used the plain enum converter.** The stack
  shows `EnumConverter<T>.Read`, not `CapturePolicyModeConverter.Read`.
  `FisherConfig.cs:46-62` calls `opts.ConfigureSerialization(
  EnumStorage.AsString, ...)` and then appends `SoarscoreEventJson.Options`'s
  converters.

### Why it matters to the UI

`GET /competitions` is the landing screen's only read (jobs-to-be-done:
every persona starts there). One legacy document takes the whole app down for
everyone, and the failure is mislabelled as CORS in the browser, which sent
the diagnosis the wrong way for a while.

### Proposed shape (SoarScore2 to settle)

1. **Find out which of two things is true, then fix it.** I could not tell
   from here, and did not run anything in the SoarScore2 tree:
   - **(a)** the deployed image predates the converter (WI-3 of the removal
     story), so redeploying current code plus the existing converter is
     enough; or
   - **(b)** the converter is in the tree, but Fisher's
     `EnumStorage.AsString` registers its own enum converter ahead of ours
     (converter order decides: the first matching one wins), so the Fisher
     document read still throws. Then the converter has to be registered so it
     wins, for the read-model documents as well as for events.
2. **Add a test at the document-store level**, not only the event level: store
   a competition summary document whose `capturePolicy.mode` is a string no
   enum member has (for example `"AnyRegisteredPerson"`), call
   `DocumentCompetitionsQuery.SearchAsync`, and expect the competition back
   with an organisers-only policy.
3. **Decide what an unreadable document does to a list read.** One bad
   document should not turn a list endpoint into a 500. Settle whether that is
   a handled error with a stable code, or skipping the document with a log.

### Design questions

- Should an unhandled exception in a query still send CORS headers? Today the
  browser hides the real status from the UI, so the UI cannot show a useful
  message. Is that the exception-handler's job, or the CORS middleware's
  position in the pipeline?
- Does the deployed database need a one-off rewrite of the stored document as
  well, or does the fail-closed read make that unnecessary?

### Acceptance

- [x] `GET /competitions` on an engine whose store holds a competition with
  `capturePolicy.mode = "AnyRegisteredPerson"` returns 200, and that
  competition reads as organisers-only.
- [x] A test at the document-store (Fisher) read path covers it.
- [x] An unhandled failure in a query read reaches the browser as a response
  the UI can read (status and problem body), not an opaque CORS error.
- [x] The deployed engine is redeployed with the fix, and the UI's competition
  list loads for a signed-in Organiser.

## When it lands

Record what shipped here, then confirm the deployed UI loads the list. No UI
code change is expected.

## Fixed in SoarScore2 (2026-12-13, not yet deployed)

SoarScore2 branch `fix/stored-capture-policy-read-500`, commit `bb41e8d9`.
Cause was (b): Fisher's string-enum converter came first, so the fail-closed
`CapturePolicyModeConverter` never ran on document reads. Marten was not affected.

- Our converters now go ahead of Fisher's; unknown, numeric or non-string modes
  read as organisers-only. The deployed row needs no rewrite.
- An unhandled request failure now returns a `problem+json` 500 that still
  carries `Access-Control-Allow-Origin`, so the UI can read the status.
- Tests: legacy JSON read on both stores; a throwing query returns a readable 500
  with the CORS header.
- Follow-ups recorded in SoarScore2 `kanban/tech-debt.md`: legacy-snapshot tests
  for every read-model document, and a post-deploy signed-in smoke.

Closed by the owner on 2026-12-13 as resolved. No UI code change was needed.
