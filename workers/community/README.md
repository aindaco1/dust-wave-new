# Writers Group and Community admin

This independently deployed Worker serves Writers Group reading agendas,
private script submissions, and `/admin/community/`. Eleventy owns the
English/Spanish page shells; the Worker injects current readings into their
versioned `data-community-slot="1"` slots.

## Shared dashboard

The [website dashboard](../../documentation/plans/unified-admin.md) links
Community and Podcasts. Community roles only govern Community. Keep
`DASHBOARD_PRIMARY` unset until activation. Apply `0010_dashboard.sql`
before deploying this Worker, including when linking is disabled.
`POST /api/community/v1/admin/podcast-ticket` requires an eligible session,
the site origin, CSRF and a browser challenge. Redemption and live-session
checks are private RPC methods. Never forward a Community cookie or email
to the Podcast API. The scheduled session cleanup also removes used tickets.

## Forms

[Local review and release notes](../../documentation/contact-forms.md) cover the
optional Forms tab, same-origin endpoints, migration `0005_forms.sql`, Turnstile
and the separate Resend queue. Production enables both Forms and form
notifications. The Pages build separately reads `CONTACT_FORMS`, `BRANDED_CONTENT_FORMS`
and `SURVEY_FORMS`. Migration `0006_form_slots.sql` registers the latter two
without changing Contact or publishing any form. The preview runs on loopback with its own temporary storage.

## Microcinema retirement

Microcinema events now belong to [dustwavemicrocinema.com](https://dustwavemicrocinema.com/)
and its separate [admin](https://dustwavemicrocinema.com/admin/). The former
English/Spanish `microcinema.html` URLs return permanent 301 redirects to the
matching new homepage, dropping obsolete month parameters. The small Eleventy
redirect documents are origin fallbacks, excluded from the sitemap. Navigation
links directly to the new site.

The Events tab, event proposal form, image uploads, calendar rendering and month
cards are retired. Their API endpoints return 410 with the new site URL; old
admin event writes are rejected, including image attachment. Admin state only
includes Writers Group meetings. Existing event rows, receipts and attached R2
objects remain stored and are never migrated or deleted by this release. There
is no schema migration. The Community Worker and its route bindings must stay
active for redirects and Writers Group; deleting it would break both.

Writers Group retains its independent queue, user directory, private PDFs,
script emails, and reading schedule. The Microcinema event listing does not
synchronize this schedule automatically. A changed meeting date must also be
updated in the independent Microcinema admin when it affects that listing.

Approved scripts fill two slots per meeting in queue order. The recurring
anchor is September 21, 2026, every other Monday from 19:00–21:00 in
`America/Denver`. A daily trigger extends meetings six months ahead. Cancelled,
rescheduled and deleted records retain their IDs so recurrence cannot recreate
an exception. Started agendas retain title/author snapshots; only future
meetings without historical agendas are reallocated. Queue writes and agenda
updates share an atomic revision check.

The script form is always visible. Public PDF upload grants require server-side
Turnstile verification and are consumed on submission. A retry reuses the grant
instead of consuming the challenge twice. Success removes the widget and its
resize observer. PDFs are parsed with pdf-lib, must be unencrypted, at most
35 pages and 10 MB, and have no public download route.

## Shared code

The immutable Platform pin supplies Worker Core crypto, cookies, time zones,
HTTP headers and Turnstile verification. Admin Shell supplies the browser API
client, passwordless session, responsive challenge, tabs, confirmation dialog,
unsaved-change guard and private download helper. Community owns its D1 schema,
R2 bucket, user directory, domain policy and deployment. It shares no
Microcinema, Store, Pool, Podcast or Newsletter memberships, sessions or data.

## Local development and checks

From the repository root:

```sh
npm ci
npm ci --prefix workers/community
npm run build-dev
python3 -m http.server 8080 --directory dev --bind 127.0.0.1
```

Create an ignored `workers/community/.dev.vars` file:

```dotenv
SITE_BASE="http://localhost:8787"
SHELL_ORIGIN="http://127.0.0.1:8080"
APP_MODE="local"
LOCAL_CHALLENGE_BYPASS="true"
```

In another terminal, from `workers/community/`:

```sh
npm run migrate:local
npm run dev -- --port 8787 --test-scheduled
```

Open `http://localhost:8787/writers-group.html` or
`/admin/community/`. Explicit loopback local mode returns a test sign-in link
instead of sending an email. That bypass is unavailable on hosted deployments.
After requesting sign-in, click **Open local test sign-in** on the page.
Migration `0003_admin_users.sql` seeds **alonso@dustwave.xyz** as the initial
Super-admin. Use that address for the local preview, then **Users** to manage
other Community users. `COMMUNITY_ADMIN_EMAILS` is obsolete and ignored; remove
it from older `.dev.vars` files. Local user creation never sends invitations.
With `LOCAL_CHALLENGE_BYPASS="true"`, public forms display Cloudflare's always-pass
test widget using its documented test site key. This is a visual development
fixture, not human verification. Local admin login still skips the challenge.
The test key and server bypass require explicit loopback local mode; hosted
deployments use the configured real site key and server verification.

Use `npm run dev` so Wrangler keeps the HTTP origin at `localhost:8787` instead
of inferring the production host from its routes. Otherwise Wrangler rewrites
the browser's `Origin` header and the login/submission origin check rejects it.
If changing the local hostname or port, update `SITE_BASE` and pass matching
`--port` and `--local-upstream` overrides. Keep the application origin checks
unchanged; this setting affects only the local development server.

```sh
npm run test:community                 # from the repository root
npm run check:podcasts
npm run build:community-preview         # optional asset bundle for an isolated rehearsal
git diff --check
```

Tests use synthetic data and an isolated workerd/D1/R2 runtime, with a fixed
clock. They cover privacy, file validation, session replay, CSRF/Origin,
idempotent submissions, concurrent revision claims, scheduling and DST,
retired event denials, bilingual redirects and escaped reading markup. They send no emails.

Miniflare's `sharp` dependency is overridden to `0.35.4` to address
[GHSA-rgj7-g3m4-5g8c](https://github.com/advisories/GHSA-rgj7-g3m4-5g8c)
while retaining the reviewed Miniflare/Wrangler versions. Remove the override
when an adopted upstream release pins a patched version. This only affects
local/CI tooling; production no longer has an Images binding.

### Console diagnostics

The public-form and admin module tags opt out of Rocket Loader with
`data-cfasync="false"` before `src`, using Cloudflare's
[script exclusion](https://developers.cloudflare.com/speed/optimization/content/rocket-loader/ignore-javascripts/).
Keep this attribute in both templates: Rocket Loader otherwise generates
classic-script preloads whose credentials mode differs from module requests.
Imported modules and the on-demand Turnstile API load through the native browser.

Cloudflare can sample responses with a
[report-only resource monitoring policy](https://developers.cloudflare.com/client-side-security/reference/csp-header/)
containing `script-src 'unsafe-inline' 'unsafe-eval'; connect-src 'none'`.
Those reports are observational; distinguish them from enforced CSP failures.
Do not loosen the authenticated shell policy to silence report-only messages.

The zone's **Agent Readiness → WebMCP → Site MCP server** option must remain off
unless a real MCP endpoint is deployed. It otherwise injects a bridge that
POSTs to the nonexistent `/mcp` endpoint, producing HTTP 405 on every page.
Content Credentials (C2PA) is independent and can remain enabled.

When investigating Turnstile sandbox, font or GPU diagnostics, capture the
source frame and repeat in a fresh browser profile without extensions.
Messages from `challenges.cloudflare.com` or SingleFile hooks are distinct
from first-party module failures. Verify widget rendering and the actual
reported failure before changing site code; never hide all console errors.

## Configuration and administration

Only production is deployed permanently. R2 public
access stays disabled. The D1 `community_admin_directory` is the authoritative
Community user list, checked on every authenticated request.

Required secrets: `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`.
Restrict the production widget to `dustwave.xyz`. The pinned verifier checks
the challenge/action; the dedicated widget restricts its accepted hostname.

Login and invitation email uses Cloudflare's existing onboarded `digest.dustwave.xyz` sender domain,
with `community@digest.dustwave.xyz` and the display name Dust Wave Community.
The [email binding](https://developers.cloudflare.com/email-service/configuration/send-bindings/)
is restricted to that sender; the Worker restricts recipients to current
Community users. Do not retain the old `allowed_destination_addresses` list:
it would prevent new users from receiving their sign-in emails.
Login does not use Resend. Login links last 15 minutes, are single-use,
and exchange for a 12-hour HttpOnly, Secure, SameSite=Strict cookie plus CSRF
token. Tokens and private upload grants must never be logged or committed.

### Users and roles

- **Admin** (`limited_admin` in storage) can publish content, manage forms and
  their recipients, read submissions and manage scripts, private PDFs and meetings.
- **Super-admin** (`super_admin`) can additionally manage Community users.
  Both roles respect feature flags. Podcast access requires a separate grant.
  Only explicitly selected recipients receive form mail.

**Users → Add user** starts with Admin selected. Name is optional
(100 characters); a valid, unique sign-in email and role are required. Email
addresses are stored lowercase. The directory allows at most 100 users and
must retain at least one Super-admin. As in Store, a signed-in user can edit
their own name, but cannot change their own email/role or delete themselves.
Another Super-admin must make those access changes.

**Save users** applies additions, edits and deletions together; Users does not
autosave. Revision checks prevent one admin from replacing another admin's
newer changes. A conflict retains the draft and offers **Use saved version**.
An atomic D1 batch saves the directory, audit entry, and revocations: deleted
accounts and changed emails/roles lose existing sessions and pending sign-in
links. Public readings never include this directory or private account fields.

New users and changed email addresses receive a 15-minute sign-in email after
saving on hosted deployments. If email delivery fails, the account stays saved
and the UI identifies the affected address; they can request a new link from
the sign-in page. Local mode skips invitations. A save retry reads back the
directory before reporting a failed response, avoiding duplicate additions or
automatic duplicate invitations.

### Meetings and scripts

Admin controls add scripts directly to the approved queue, edit script
metadata and private contacts, replace/download private PDFs, reorder with drag
or keyboard buttons, and add/edit/delete Writers Group meetings. The default
section is Script queue; Meetings and Users retain their own actions. The old
Events tab is removed, and its stored selection falls back to Script queue.
A link above the dashboard opens the independent Microcinema admin.
The pinned Platform tab component provides keyboard navigation, session-based
tab selection and a native section picker below 576 pixels. Controls and editor
fields follow Scheduler's spacing, focus and 44-pixel minimum target patterns,
while keeping the site's existing typography. Meeting date/time fields share a row
on larger screens and stack on phones. Users fields stack below 992 pixels;
the admin page uses less top padding on phones/tablets. Public form inputs use
at least 16-pixel text so focusing a field does not force an iOS zoom.

Lists update after successful changes and check for new submissions when a tab
opens, the page regains focus or visibility, the connection returns, and every
30 seconds while visible. There is no general Refresh button. Background reads
pause during editing, dragging, confirmation and unsaved queue/user changes; unchanged
revisions leave the DOM intact, and an older read cannot replace a newer save.
Recoverable connection failures retry automatically. This uses the existing
Platform API client and local Community update policy; no shared package fork
or dependency change is needed.
**Meetings → Add Writers Group meeting** uses the meeting editor and the
recurrence defaults; saving publishes the new meeting and assigns up to two
queued scripts. **Delete** removes a meeting from the public readings and
moves scripts from a future meeting to the next available slots. Cancellation
retains a notice and can be restored. Deletion retains an internal tombstone
for recurrence and history. **Script queue → Add script** requires a title,
author and PDF under the same 35-page/10-MB limits as public submissions;
contact name and email are optional and private. Saving appends the script to
the queue and publishes its title/author in the next available slot.

PDF filenames appear privately in admin and downloads. Replacing the PDF
updates its filename, contents and page count together; editing title/author
leaves the filename intact. Older uploads fall back to a name derived from
title and author. Names retain Unicode letters and draft/version markers while
removing unsafe path characters.

Queue moves save automatically, including consecutive drag or keyboard moves
made while a save is in flight. Desktop pointer users get a visible drag grip
and before/after insertion indicator; arrow buttons remain available at all
widths, and a focused grip supports Up/Down. Community owns the queue reorder
adapter. The API, session, confirmation and unsaved-change controls remain shared.
Existing script title, author and contact edits
save after a short typing pause; **Close** finishes any pending valid edit.
Incomplete fields stay in the editor until corrected. New scripts still use
**Add to queue** once their required title, author and PDF are ready.

Autosave reuses the authenticated action endpoint and Platform API client.
The action response can include the committed admin state and revision, keeping
future dates current without a second request. Failed responses are read back
to confirm whether the exact change landed. Other conflicts keep the draft
visible and offer **Retry save** or **Use saved order/version** instead of
overwriting another admin's changes.
The shared unsaved-change guard remains active while writes are pending or
unconfirmed. Using the saved version requires discarding the conflicting draft.

Admin creation reuses the public submission receipt, upload authorization,
file validation and atomic attachment path through authenticated
`POST /api/community/v1/admin/scripts`. The existing approval/allocator commits
the queue and future agendas with the new record. Retrying the same submission
after a lost response returns its receipt without duplicating it. Appending a new
script or meeting retries once against the latest revision if another admin saved
while its form was open. Existing-record edits and queue reorder conflicts retain
their drafts and require an explicit choice.
No schema migration or Platform package change is required. Public submissions
still require local-attendance/consent confirmations, contact details and review.

Approval
publishes the approved title/author in the next available reading slot.
Rejecting/withdrawing a script removes it from future agendas. Scripts assigned
to a started meeting leave the active queue even when their status is still
Approved. In **Script queue**, find the script below the active queue and choose
**Return to queue** if it was not read or needs another reading. Both admin roles
can return Approved, Read or Withdrawn scripts. The confirmation appends it to
the queue; use the existing drag or arrow controls to move it earlier.

For a meeting cancelled after its start, mark it cancelled in **Meetings**, then
return each unread script. Returning preserves the earlier agenda and original
script/PDF, records the released historical assignment in `requeuedReadings`,
and does not create duplicate submissions or mark unread scripts Read. A later
meeting still removes the script from the queue normally. Retrying a return
does not move an already-queued script again. No migration is needed; deploy the
Worker before the matching page assets. Rolling the Worker back restores the
old queue exclusions until the fixed Worker is redeployed.
Only first approval sends a writer
email, as described below; rejection, withdrawal and requeueing do not.

### Script notification emails

Resend sends three transactional messages, using the existing Platform email,
outbox identity/retry, and provider error helpers:

- A new **public** script submission queues a receipt for its contact email and
  one separate review notice for each current Super-admin and Admin.
  Recipients come from Community's Users directory, never a newsletter audience.
- The first explicit approval queues a writer confirmation with a link to the
  current reading schedule. It does not promise a fixed date: future queue and
  meeting changes can move a reading. Previews, retries, later approvals, edits,
  reordering and requeueing do not send additional approval messages.
- Admin-created scripts send none of these messages. Existing pending public
  scripts receive a confirmation when first approved; deploying does not email
  old submissions or already-approved scripts.

Public submissions retain their form language. Writer messages are English or
Spanish; older records without a language use English. Admin review notices use
English because the directory has no per-user language preference.
Messages include plain text and the same branded HTML layout as form
notifications. They contain no PDF attachment or download token. Private PDFs
stay behind authenticated Community access. The sender is **Dust Wave Writers Group
<community@dustwave.xyz>**, with replies to **info@dustwave.xyz**. No newsletter
subscription is created or changed.

Migration **0004_script_email_outbox.sql** adds a Community-owned D1 outbox. Email
intent, script changes, file attachment and receipt commit atomically. Successful
submissions/approvals return independently of provider availability. `waitUntil`
starts delivery after a successful request; `*/5 * * * *` retries due work. The
existing daily schedule-extension/upload-cleanup trigger remains separate.

Each recipient/event has a permanent deduplication key and an immutable payload.
Atomic 60-second leases prevent concurrent dispatchers from claiming the same job.
The dispatcher uses 10-second provider timeouts, at most eight attempts, provider
Retry-After, and exponential backoff. Automatic retries stop within 23 hours of
the first attempt, inside Resend's 24-hour deduplication window. A lost lease or
uncertain response is treated conservatively; `uncertain` requires checking the
provider before any manual resend. Never change an attempted payload or replace
its idempotency key to force a retry.

Before dispatch, removed admins and changed writer addresses are excluded;
withdrawn approvals and deleted script records are also excluded. Resend retains
its bounce/complaint suppression. No suppression is automatically cleared.

Configuration in each Worker environment:

- `SCRIPT_EMAILS_ENABLED="true"` enables enqueueing and delivery. Setting it to
  `"false"` stops both; existing jobs remain stored. Missing `RESEND_API_KEY`
  pauses delivery without losing newly queued jobs.
- `RESEND_API_KEY` is an independent, sending-only Worker secret restricted to
  the verified `dustwave.xyz` Resend domain. Use a separate key for any provider rehearsal.
- `RESEND_FROM` and `RESEND_REPLY_TO` hold the non-secret identities above.
- Hosted previews send only to the comma-separated `SCRIPT_EMAIL_TEST_RECIPIENTS`
  allowlist. Use only the `delivered@resend.dev` simulator. Other preview
  jobs are cancelled before provider calls. Explicit loopback local mode never
  sends, even if real credentials and the feature flag are present.

Inspect delivery without exposing recipients or content:

```sh
npx wrangler d1 execute COMMUNITY_DB --remote --command "SELECT kind,status,count(*) AS total FROM community_email_outbox GROUP BY kind,status"
```

`accepted` means Resend returned a message ID; it does not establish recipient
delivery or inbox placement. For `failed`/`uncertain`, inspect `last_error`,
`attempts`, `first_attempt_at` and the provider ID through authorized D1 tools,
then reconcile in Resend. The outbox contains private recipient/content data:
include matching `record_id` rows in authorized script/contact deletion requests.
There is no public outbox endpoint. Tests use isolated D1 and fake transport;
`node --test test/script-emails.test.mjs` sends no real messages.

Incomplete uploads become unusable after one hour and are removed by the daily
cleanup once 24 hours old. Submitted PDFs remain private and retained for the
group; the form discloses this. For an authorized removal request, withdraw the
script, then use D1/R2 administrator tools to remove its contact data and PDF
objects (including any replacement/history references). Keep only public
historical title/author snapshots when appropriate. The audit records actor,
action, revision and time without file contents or tokens.

## Deploy and roll back

Use **Build and Deploy** on `main` with **Release the Community Worker before publishing Pages** selected. Ordinary pushes publish Pages only. Both paths run the Community integration tests, dependency audit and production bundle dry run. An explicit release deploys the exact uploaded Worker version before Pages. After publication the read-only smoke test checks both languages, redirects, public meetings, retired routes and private access denials.

The deployment step uses the repository variable `CLOUDFLARE_ACCOUNT_ID` and the Actions secret `COMMUNITY_DEPLOY_TOKEN` scoped to the production Worker. Leave Turnstile and Resend secrets on the Worker. Version releases preserve the existing routes and schedules. Review and apply any changed triggers and D1 migrations separately from `workers/community/` before releasing dependent code. Check the previous version with `npx wrangler deployments list` and use `npx wrangler rollback <version-id>` if needed. Verify again with `node scripts/smoke-community.mjs` from the repository root.

### Optional provider rehearsal

Use the local fixtures above for routine work. When a hosted provider check is necessary, run `npm run build:community-preview` from the root. It only builds assets under `.artifacts/community/site`. Supply a temporary, untracked Wrangler configuration with a unique Worker name, `SITE_ASSETS` pointing to that directory, `run_worker_first` enabled, HTML handling set to `none`, `APP_MODE=preview`, the matching `SITE_BASE`, disposable D1 and private R2, a test-only Turnstile widget and synthetic records. Use no production routes, secrets, scheduled jobs or live recipients. Keep mail disabled unless testing the simulator allowlist above. Check `node scripts/smoke-community.mjs <preview-origin>`, then remove the temporary Worker and test resources.

### Migration notes

Apply migration **0003** before deploying the role-aware Worker and its matching
admin shell. It initializes the owner as **alonso@dustwave.xyz**, with no grant
for **alonso@hey.com**, and removes outstanding sessions/links for other legacy
addresses. It does not change events, scripts or private files. Inspect any
existing Community membership before the first remote migration; add any
explicitly approved additional accounts through Users after migration rather
than inheriting Store/Pool accounts or assigning roles from the retired secret.
Remove the obsolete `COMMUNITY_ADMIN_EMAILS` secret after the new Worker is
verified. Do not roll back to the allowlist-based Worker without reviewing its
old secret: that would reinstate the old access policy.

For script mail, apply migration **0004**, provision the environment's sending
key, deploy the Worker, then publish the frontend language field through Pages.
The Worker tolerates older forms without language (English fallback). Check delivery using fixtures before a production release. Preserve queued rows on rollback; restoring an
older Worker pauses delivery. Before re-enabling after a long pause, reconcile
uncertain jobs and respect the provider's deduplication window. The script-mail
release does not migrate login/invitation delivery away from Cloudflare.

For first activation, provision secrets on the uploaded Worker before attaching
routes. Revert the site commit for the Pages shell. Do not roll back additive
D1 migrations or delete submitted records as part of a code rollback. Removing
Community routes leaves only the static redirect fallbacks and Writers Group unavailable state.
The existing Podcast/Newsletter/checkout routes must remain untouched.

Local tests, deployed smoke checks, provider acceptance of a login email and
actual inbox delivery are separate evidence. The first real sign-in is the
inbox-delivery check; never claim it from a synthetic local login.

## Website content

[Editor guide](../../documentation/content-publishing.md#community-admin-review).
The local launcher binds `CONTENT_REVIEW` on loopback. Production uses
`CONTENT_ENABLED` and the existing admin session and CSRF protections.
D1 migration `0009_content.sql` adds separate draft and audit tables.
R2 `content/` holds staged media. Keep both private. The site build produces
`admin/community/content.json` from checked-out public sources only. Never
upload a development catalog, unpublished local stories or draft directories.

A new film uses one `posts/<slug>` record with a null source hash and an
`es` section in the same revision. The publisher generates both page files
and updates the Film taxonomy in one commit. Existing pages continue using
their separate source hashes. This needs no new binding or database migration.
Release the Worker and publisher with the matching catalog. Before rolling
back this feature, pause publication and check for queued bilingual drafts.

The editor builds the filename in the browser. Gulp bundles
`src/content-name.js` with the site's pinned slug formatter. The same
module supplies the publisher and Worker. Only the chosen entry reaches
the server. File and URL collision checks still run on the latest checkout.

Before release, run `npm ci` in the site and Worker, the editor and Community
checks, then the site build. Compare deployed bindings, record the previous
version and a D1 recovery bookmark, list pending migrations and deploy the reviewed Worker version. The existing
production database already has the content tables. Existing forms, mail and schedules
stay in place. Release the matching Pages artifact and run **Publish approved
website content** with no queued edits to check authentication.

The workflow obtains a short-lived GitHub OIDC identity for the exact main
workflow and repository. The Worker exposes the oldest approved revision.
No GitHub private key or personal token is stored in this Worker.
The publisher verifies hashes and paths, validates fields and media, runs the
build privately and pushes only the source and referenced uploads. An
ambiguous push stays queued. Rerun after checking main for the revision.
A committed entry waits for its hash in the deployed catalog. If a site
deploy fails, rerun the matching build. Never reproduce private drafts in logs.

To roll back, pause the publishing workflow, restore the previous Worker
version and redeploy the matching prior site commit. Keep the additive
tables, media and review logs. Revert individual content commits through
normal source review. Leave the legacy CMS disconnected.

Sign-in and initial access emails use the Dust Wave name and colors without
loading images. Both English and Spanish messages include one direct link in
HTML and plain text. The link expires after 15 minutes. Keep the
fragment intact and disable click tracking on authentication messages.
