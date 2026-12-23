# SS Story — Facebook data deletion callback

**Status:** Blocked (awaiting SoarScore2) · **Raised:** 2026-12-23 (owner,
while setting up Facebook social login)

## What

Facebook lets an app register a **data deletion callback**: when someone
removes the app and asks for their data to be deleted, Facebook POSTs a
signed request to it. This story asks SoarScore2 for that endpoint, and for
the deletion behind it.

This UI can't host it. It is a static site with no backend (law 2), and the
app secret that verifies Facebook's signature must never reach a browser.

## Blocking note

- **Facebook login doesn't wait on it.** Facebook accepts a data deletion
  instructions URL instead of a callback. The UI's `/privacy.html#data-deletion`
  is that page.
- **The privacy policy already promises deletion on request**
  (`public/privacy.html`). Until this lands, no engine command can delete a
  person's details.
- **Don't register the callback URL with Facebook until it is deployed.**
- **When it lands:**
  - the owner replaces the instructions URL with the callback URL in the
    Facebook app's settings;
  - `public/privacy.html` is checked against what the engine really deletes;
  - if the UI is to show the request's status, that page is a new story.
- **No job in `docs/jobs-to-be-done.md` covers this.** It is a privacy
  obligation, not a persona's job.

## Hand-over to SoarScore2

### What

1. An endpoint Facebook can call, without a SoarScore sign-in, to ask for one
   person's data to be deleted.
2. A public, human-readable status for that request.
3. The deletion itself: a way to remove a Person's personal data from an
   event-sourced record while competition results stay intact.

### Verified facts

SoarScore2, observed read-only on 2026-12-23 (branch `master` at `1ada242`):

- **Nothing deletes a person.** `Person` is "Never deleted"
  (`src/Soarscore.Domain/People/Person.cs:55`), and there is "no retirement
  event" (`src/Soarscore.Domain/People/PersonEvents.cs:1`).
- **Personal data is in the events themselves.** `PersonRegistered`,
  `ContactDetailsChanged`, `ClubAffiliationChanged` and `PersonRenamed`
  (`PersonEvents.cs`) carry names, contact details and club. A later event
  that blanks them leaves the originals in the stream.
- **Identity links can't be removed.** `IdentityLinked`
  (`PersonEvents.cs:54`) has no opposite. The backlog story
  `SoarScore2/kanban/backlog/unlink-identity-and-account-recovery.md` covers
  unlinking.
- **The person can be found from a token's subject.** `HttpCurrentUser`
  (`src/Soarscore.Api/Auth/HttpCurrentUser.cs:46-67`) splits `sub` at the
  first `|` into provider and subject, and resolves them with
  `IPeopleQuery.FindIdentityAsync`.
- **Endpoints are JSON commands or queries.** `EndpointRouteBuilderExtensions`
  (`src/Soarscore.Api/Routing/EndpointRouteBuilderExtensions.cs:1-2`) is the
  only routing surface, and a route-shape test enforces it. `MapCommand`
  binds a JSON body.

Facebook, from its
[Data Deletion Request Callback](https://developers.facebook.com/documentation/development/create-an-app/app-dashboard/data-deletion-callback)
documentation (read through a search summary; re-read the page before
building):

- The callback must be HTTPS.
- Facebook sends a POST with one form field, `signed_request`. Its payload is
  signed with HMAC-SHA256 using the app secret, and includes `user_id`, the
  person's app-scoped id.
- The reply is JSON: `{ "url": "<status url>", "confirmation_code": "<code>" }`.
  The status page must be human-readable.

To confirm: that Auth0's subject for a Facebook account is
`facebook|<user_id>` with the same app-scoped id. It holds only if Auth0's
Facebook connection uses the same Facebook app that registers the callback.

### Why it matters to the UI

The UI is about to offer Facebook sign-in, and its privacy policy tells people
they can have their account and contact details deleted. The UI has no server
and no command to call that would do it.

### Proposed shape (SoarScore2 to settle)

- **`POST /facebook-data-deletion`**, anonymous, form-encoded. In production:
  `https://soarscore2-quiet-shadow-5419.fly.dev/facebook-data-deletion`.
  - Verify the signature, in constant time, before anything else. Refuse a
    missing, malformed or wrongly signed request, and change nothing.
  - Resolve provider `facebook` and subject `user_id` to a Person.
  - Record the request, start the deletion, and reply with the status URL and
    an unguessable confirmation code.
  - Safe to repeat: a second request for the same person succeeds.
- **`GET /facebook-data-deletion-status?Code=…`**, anonymous, a short
  human-readable page. It names no one.
- **The app secret** comes from deployment configuration, never the
  repository. With none configured, the endpoint is off.
- **An organiser command for the same deletion**, so an emailed request from
  someone who doesn't use Facebook is handled the same way.

### Design questions

- **What does deletion mean in an immutable event log?** For example, mask
  the personal fields in stored events, or encrypt them per person and
  destroy the key. Projections, backups and the audit log all need an answer.
  This probably deserves an LADR.
- **What stays on results?** The policy says results may be kept. Does the
  competitor's name stay, or become a placeholder?
- **What if they are entered in a running competition,** or are the only
  organiser?
- **Does Facebook's request delete the whole Person,** or only the Facebook
  link when they have other sign-ins or an organiser registered them?
- **Auth0 holds a copy** (name, email, picture). Who deletes that, and how?
- **What does an unknown `user_id` get?** Suggested: a normal reply with a
  code whose status says no data is held.
- **How does an anonymous, form-encoded endpoint fit** the routing surface,
  its route-shape test and the command policies?
- **Rate limiting,** since anyone can call it.

### Acceptance

- A correctly signed request for a linked person returns `200` with `url` and
  `confirmation_code`, and that URL opens without signing in.
- Afterwards the person's email, phone, home city, club and identity link
  appear in no read, projection or event log.
- Competition scores and placings are unchanged.
- A bad signature is refused and changes nothing.
- Repeating a request, or sending an unknown `user_id`, succeeds without an
  error.
- No secret, `signed_request` or `user_id` is written to the logs.
- Facebook's own test (remove the app under "Apps and websites", then send
  the deletion request) completes against the deployed engine.
