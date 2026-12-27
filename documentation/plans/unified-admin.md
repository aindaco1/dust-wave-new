# One Dust Wave admin dashboard

One entry point and header serve Community and Podcasts. The existing
workspace URLs, roles and direct sign-in methods still work. Deploying
the dashboard does not link accounts. The owner must prove both logins
in the same browser and confirm the link once. See
[activation and recovery](#activation-and-recovery).

## What an admin sees

- Open `/admin/` or `/es/admin/`. Start in the last workspace used successfully
  in this tab, defaulting to **Community**. Keep **Podcasts** one click away,
  including when signed out. No extra welcome or confirmation screen.
- The same Dust Wave header, language control, active workspace indicator,
  account area and status placement follow the user. Render ordinary links
  for **Community** and **Podcasts**. Keep the short pair visible on mobile.
- Below the header, show only the current workspace's tools. Retain keyboard
  tabs and labeled mobile section pickers. Keep the selected show in Podcasts
  and its episode workflow inside the active section.
- Follow a saved bookmark, submission notification or review email directly
  to its intended destination. Explicit links always win over saved preferences.

| Workspace | Sections | Access |
|---|---|---|
| Community | Script queue, Meetings | Limited admins and super-admins |
| Community | Forms, Content, Users | Super-admins only. Respect the independent Forms and Content flags. |
| Podcasts | Shows, Episodes, Distribution, Marketing, Audience, Monetization | Existing global and show-specific permissions for super-admins, admins, producers and analysts |

Label the user directory **Community users**. A Community role conveys no
Podcast privileges, even when the two role names match. Keep Microcinema as
an external admin link. Leave listener accounts, newsletter signup, embeds,
feeds, payment flows, queues, media storage and publishing pipelines alone.

## Baseline and constraints

- The [Community page](../../src/admin/community/index.njk) and
  [Podcasts page](../../src/admin/podcasts/index.njk) already live in this
  Eleventy site. Both have English and Spanish routes. Before this change, both admin roots returned 404. Each workspace has a separate CSS bundle and startup
  module.
- [Community](../../workers/community/README.md) uses a site-relative API,
  an email directory and 12-hour sessions. The [Podcast API](../podcasts.md)
  owns a separate eight-hour session, opaque identities and show roles.
  Its directory stores email lookup hashes. The owner used different addresses
  in the two successful delivery tests. Keep personal addresses out of source.
- Both clients use Platform's `PasswordlessAdminSession`. The
  [site pin test](../../tests/platform-pin.test.mjs) records Admin Shell
  `0.30.0` and Worker Core `0.27.0`. See the [development guide](../development.md) for the tested pin.
- The Podcast Worker rotates the CSRF token on `GET /v1/admin/session`.
  Do not call it to draw navigation or probe the other workspace. A background
  restore can invalidate a save in another tab.

## Delivery sequence

| Change | Owner | Ready when |
|---|---|---|
| Baseline tests | `dust-wave-new` | Current workflows pass against fixtures in both languages. |
| Shared dashboard | `dust-wave-new` | Both workspaces use the same header and sign-in presentation. Previews and regression checks pass. |
| Linked login pilot | Community Worker in `dust-wave-new` and admin API in `dust-wave-podcast` | An approved pair can switch with one login. Unlinked accounts retain exactly their prior access. |

Keep each change independently reviewable. The pinned Platform already
provides the required controls. Keep the workspace model in the site.

### 1. Capture current behavior in the website repo

- [x] Add browser tests for both languages, signed-out states, limited and
  full Community access, restricted shows and expired sessions. Use the local
  Community fixtures and the [Podcast mock API](../testing.md) with fake mail.
- [x] Record working deep links, section selection, keyboard focus, sign-out,
  unsaved drafts and asset requests before extracting templates. Exercise
  `#forms`, `#content`, one-use links and Podcast `show`, `episode`, `step`
  and `target` parameters, including review links with a login fragment.
- [x] Add a cross-tab test where a Podcast edit survives opening Community.
  Cover uploads in progress, autosave, failed saves and cancelling navigation.

### 2. Build the shared dashboard locally

- [x] Add `src/admin/index.njk` and bilingual paths in
  [the route map](../../src/_data/i18n/config.json). Use a small entry script
  to replace the root history entry with a localized, allowlisted workspace
  path. Fall back to ordinary links without storage or scripting. Store only
  a workspace key in session storage. Never copy query strings, credentials
  or login fragments between workspaces.
- [x] Extract the shared Nunjucks frame from
  [Community](../../src/_includes/layouts/community-admin.njk) and
  [Podcasts](../../src/_includes/layouts/podcast-admin.njk). Supply page-specific
  titles, controls and scripts through narrow slots. Use Platform's
  [navigation helper](../../shared/dust-wave-platform/packages/admin-shell/src/navigation.js)
  for the two links and `aria-current`. Keep role checks and labels site-owned.
- [x] Share admin-only SCSS for spacing, typography, focus, buttons, form
  controls and status messages. Use the existing select-caret mixin,
  responsive Turnstile sizing and current tab controls. Load the audio player,
  QR tools and Podcast workbench only on Podcasts. Keep Forms and Content lazy.
- [x] Connect workspace and language switches to each editor's existing
  unsaved-change guard. One prompt at most. Cancelling retains selection,
  draft, focus and uploads. Keep native navigation and browser history.
- [x] Reuse one sign-in presentation with the selected workspace's own
  API client, Turnstile action, localized copy and session handler. Restore
  only the destination's session. If signed out, request one link on explicit
  submit for that workspace only. Clear the fragment before exchange and
  leave review parameters intact. Preserve direct entry, plain-text mail
  and image-free branding. Make sign-out scope explicit while sessions differ.

**Local review gate.** Show English and Spanish previews at 320, 768 and
1440 px for login, Community Forms or Content, a restricted user, and a
Podcast episode. Demonstrate switching away from an unsaved edit and back.
An unavailable Podcast API must leave Community usable and vice versa.
The static dashboard alone needs no database migration or Platform release. Both new Worker builds require their migrations before activation.

### 3. Add one login for linked admins as a separate release

Start with the owner's two existing identities. Require explicit approval of
the primary login and fresh proof of both accounts before linking. Keep direct
login available for single-workspace admins and recovery.

- [x] Write a short design decision and threat review before changing
  authentication. Use a stable, non-recycled Community identity and the
  existing opaque Podcast ID. Add a revocable link with audit history.
  Never match names, infer ownership from a domain, export email hashes or
  create a role from a link. Keep email changes and account recreation from
  transferring a link.
- [x] Pilot Community as the primary login for linked accounts. When the
  user opens Podcasts, use a [private Worker service binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/)
  to authorize a short-lived, single-use handoff. Bind it to the requesting
  browser, destination and linked identity. The Podcast Worker validates
  current account status and grants before issuing its own scoped session.
  Keep tokens out of URLs, logs and persistent browser storage. Retain the
  existing sign-in path on failure and never overwrite another active identity.
- [x] On a direct Podcast visit, offer **Continue with Dust Wave** alongside
  the existing Podcast login. After primary authentication, return to the
  requested, authorized show or episode. Restore only validated destination
  fields. Existing Podcast review emails still use their own exchange.
- [x] Keep [authorization checks on each request](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html#validate-the-permissions-on-every-request).
  A workspace switch must not reset authentication age or satisfy a fresh
  login requirement for sensitive Podcast actions. Preserve each service's
  expiry, origin checks, rate limits, CSRF protection and role safeguards.
- [x] Add **Sign out of both** with accurate partial-failure feedback.
  Revoke linked sessions on unlink, suspension or account removal. Test
  replay, wrong audience, conflicting sessions, revoked access, changed
  show scope, two tabs, downtime and recovery. Disable the handoff until
  these tests pass. No product-wide cookie or shared admin database.

**Acceptance.** A linked owner can open either workspace after one primary
login. An unlinked admin cannot acquire new access by switching. A Podcast-only
user can still work without a Community account. Test with synthetic identities
before any authorized live pilot.

## Activation and recovery

1. Keep the site variable `DASHBOARD_PILOT` unset. Review `/admin/` and
   `/es/admin/` on desktop and mobile. Keep the current site and both Worker
   version IDs for independent rollback.
2. After approval, apply Community migration `0010_dashboard.sql` and
   Podcast migration `0090_community_sign_in.sql` to the corresponding D1
   databases. Both are additive. Do this before installing the new Workers,
   including for a release with linking switched off.
3. Deploy Community first. It exposes `CommunityAccess` only through a
   [named Worker binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/rpc/).
   Deploy the Podcast Worker with its production binding. Staging has no
   route to that binding. Verify direct sign-in on both products.
4. Set the Community Worker secret `DASHBOARD_PRIMARY` to the approved
   Community super-admin address and the Podcast Worker secret
   `DASHBOARD_PODCAST_EMAIL` to that person's existing Podcast address.
   Keep those values out of site data, Git and logs. Enable `DASHBOARD_PILOT`
   in the website build and publish the reviewed pages.
5. The owner signs in directly to both workspaces in one browser within 15
   minutes, selects **Link Community login** in Podcasts and verifies the
   primary address before accepting. Sign out of both, sign into Community
   only and switch to Podcasts. Check the original show grants and open an
   existing review bookmark. No other administrator needs to sign in.
6. For a single unlink, sign into Podcasts directly and use **Disconnect
   Community** within 15 minutes. To stop the pilot, unset either Worker
   secret and rebuild without `DASHBOARD_PILOT`. Revoke outstanding sessions
   with `community_subject IS NOT NULL` before reverting Workers. Restore
   the Podcast Worker before removing the named Community entry point.
   Retain the audit records and additive columns. Direct sessions do not
   depend on Community.

### Safety and failure behavior

Community assigns an opaque identity on first use. Removing or changing the
role of the account deletes that identity and its tickets. Recreating the
address requires a new link. A 60-second ticket is tied to an HttpOnly
browser challenge, the originating session and one purpose. The private
binding consumes it once. Only a direct recent Podcast session with CSRF
and the designated existing identity can change the link. A second identity
cannot replace an active Podcast session through the handoff.

Podcast requests check the link, Community session, active Podcast account
and current grants. Linked sessions expire eight hours after the original
authentication. They do not authorize operations requiring recent direct
authentication. A binding failure blocks linked access. Direct sign-in
remains available. Signing out of Community invalidates sessions derived
from it. **Sign out of both** also ends an independent session on the other
service and reports any unconfirmed sign-out. No listener session changes.

## Verification and release

1. Extend `scripts/prepare-community-preview.mjs` to include both localized
   roots and workspace pages. Keep local traffic on the fixtures. Update
   `scripts/verify-production-response-headers.mjs` and
   `scripts/smoke-community.mjs` to check all six routes, including explicit
   coverage of bare paths and redirects. Verify no-store, noindex, referrer
   suppression, denied framing and private API denials.
2. In the website repo run `npm run test:community`, `npm run test:contact`,
   `npm run test:forms`, `npm run test:content`, `npm run check:podcasts`,
   `npm run build:ci` and `git diff --check`. Include the new browser tests
   in CI. Trace all six Podcast tabs against the mock at phone and desktop
   widths. Preserve the current asset budgets and public-page behavior.
3. For the sign-on release also run `npm run check`,
   `npm run deploy:staging:dry` and `npm run deploy:production:dry` in
   `dust-wave-podcast`. Test both Workers together in isolation. Keep the
   staging environment separate from live accounts and secrets.
4. Publish the website change only after preview approval. Verify current
   and bookmarked URLs in both languages. Roll back by redeploying the
   previous website commit. For linked login, deploy compatible Workers
   with the feature disabled, enable one approved pair, then expand only
   after the pilot. Roll back by disabling handoff, revoking derived sessions
   and restoring the prior Worker versions independently. Retain additive
   data and existing direct sign-ins.
