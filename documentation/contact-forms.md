# Review Contact locally

Forms lives in Community admin. Contact is the only registered page.
The other website forms keep their existing integrations.

## Start the preview

Use the pinned Platform checkout on this branch and the supported Node version.
Install both sets of dependencies once, then run the preview from the site root.

```sh
npm ci
npm ci --prefix workers/community
npm run preview:forms
```

Open [Community admin](http://127.0.0.1:18796/admin/community/#forms).
Enter `admin@example.test`, request a sign-in link and choose **Open local test sign-in**.
In the signed-in tab choose **Forms**. For Spanish use [Administración](http://127.0.0.1:18796/es/admin/community/#forms).

The preview uses Miniflare, the real Worker bundle, an in-memory D1 database and
a synthetic super admin. Enter made-up answers only. Turnstile is simulated and
mail stays in the local queue. Restarting the process clears all local edits,
entries and sessions. `FORMS_PORT` overrides the port. The preview serves just
the Contact and admin shells and their assets. Other navigation links can lead
outside this preview.

## Try the workflow

1. Open **Contact → Edit form**. Expand a field or add an optional question in both languages. Check the English, Spanish and phone previews.
2. Save a draft. The [English page](http://127.0.0.1:18796/contact.html) and [Spanish page](http://127.0.0.1:18796/es/contact.html) still show the current version. Choose **Publish**, confirm, then refresh the pages. Publication here only changes local D1.
3. Send a synthetic inquiry. In **Forms → Inbox**, open the entry and expand the local notice. Check its language, original field labels, delivery status and reference. Mark it read, archive it or delete it.
4. Under **Version history**, restore the previous version as a draft. Publish that draft and check that the earlier response keeps its original questions. Pause blocks new responses. Archive removes the placement.
5. Try **New form**, **Use Contact template** or **Duplicate**. Save once to configure notifications and choose the Contact page. Copies start with fresh field IDs, no placement, no responses and no notification routing. Review the replacement warning before publishing.

## What the switches do

| Control | Effect |
| --- | --- |
| Site build `CONTACT_FORMS=true` | Renders a named native embed on the two Contact pages. Without this switch both pages use Formspree. The browser sends to exactly one provider. |
| Worker `FORMS_ENABLED=true` | Enables Forms routes, the super admin tab, the mail dispatcher gate and scheduled cleanup. Requires `0005_forms.sql`. Use **Pause** to stop intake while keeping the inbox and cleanup running. |
| Worker `FORM_EMAILS_ENABLED=true` | Allows dispatch of queued notices when the Resend key is configured. Switching this off holds jobs, including new ones. Review the backlog before resuming. Deselect all recipients and publish for inbox-only collection. |
| Worker configuration | Set the exact `SITE_BASE`, approved `TURNSTILE_SITE_KEY` and secret `TURNSTILE_SECRET_KEY`. Set verified `FORM_FROM` for notices, optional `FORM_REPLY_TO` and the existing `RESEND_API_KEY` secret. Keep local bypass flags out of hosted environments. |

The browser and Worker share the [field contract](../src/js/community/form-model.js).
The [renderer](../src/js/community/form-view.js) powers both preview and the public
embed. The site owns the Nunjucks placement, language strings and styles.
`/api/community/v1/forms/slots/contact` provides published fields only.
`POST` to its `/submissions` resource uses the form ID, version and a random
submission key. Identical retries return the original receipt. A version change
requires review. A replacement never inherits the visitor's answers.

The pilot allows up to 32 text, email and long-text fields. Requests are limited to
32 KiB for submissions and 64 KiB for draft updates. The Worker checks the exact
origin, limits requests by hashed client address and slot, validates fields, and
checks the challenge's hostname and form-specific action. A batch saves the entry
and one frozen job per selected super admin together. Mail uses a fixed subject,
a private dashboard link, reference and only explicitly included answers.
Contact uses the validated email field as Reply-To. No visitor acknowledgment is sent.
The existing scheduler retries with one provider key per job. Investigate uncertain
sends before any manual action. Provider acceptance alone cannot confirm receipt.

## Hosted releases and rollback

- Confirm the pinned Platform release is available to consumers.
  The previous site pin was `5009d9deea1d9d3a958d00e6ccbc2786f9fdd2e1`.
  The new pin is `86d39adc62b39368cf8cb0ae4ecfc46a256d6600` with Worker Core
  `0.24.0`, Admin Shell `0.26.0` and Site Shell `0.11.0`. The site pin test,
  Worker lockfile and versioned admin imports must move together.
- Review recipients, reply routing, included fields, sender authentication, tracking
  settings and the proposed 90-day retention period. Expired entries disappear
  from the inbox and the scheduled purge deletes stored answers and mail jobs.
  Backups and mailbox copies follow separate retention policies.
- Run `npm run check` in Platform. In this checkout run `npm run check:podcasts`,
  `npm run test:contact`, `npm run test:forms` and `npm run test:community`.
  Exercise optimized assets with `CONTACT_FORMS=true npm run build:community-preview`
  and `FORMS_BUILD_DIR=.artifacts/community/site node --test tests/forms.test.mjs`.
  Repeat `npm run build:community-preview` with `CONTACT_FORMS` unset to
  exercise the default routing. The preview command supplies the local WebP
  build context required by `build:ci`.
- After approval, rehearse backup and restore, apply the additive migration to
  isolated storage and validate the Worker with the old Pages artifact. Use an
  approved preview widget and a Resend test destination for hosted checks. Confirm
  the real host and action claims, mailbox delivery and Reply-To separately.
  Seed the reviewed Contact template through the dashboard and assign it before
  enabling the public embed. The local database never transfers to production.
- The Pages build reads `CONTACT_FORMS` from GitHub repository variables.
  Verify the migration, published slot, recipient settings and Worker bindings
  before cutover. On the first release use **Build and Deploy** on main with
  **Release the Community Worker before publishing Pages** selected. Check
  both Contact pages, the public slot and denial of anonymous inbox requests.
- For a bad edit, restore and republish. For a code rollback, restore the previous
  Pages artifact first. Hold dispatch, reconcile outstanding mail and restore
  the prior Worker and website commit with its own exact gitlink. Preserve D1
  rows and arrange continued expiry cleanup while the older Worker is active.

See the [design and rollout plan](../shared/dust-wave-platform/docs/forms-plan.md).
## Local rehearsal on December 26, 2026

The rehearsal used the website at `953de03` as its baseline. Applying the migration
to a disposable SQLite copy populated with synthetic records preserved all ten
existing Community tables and passed integrity and foreign-key checks. The
Worker tests use Miniflare D1. A forced notification insert failure rolled back
the submission, and concurrent retries produced one entry and one notice.

With the switch enabled, the optimized English and Spanish Contact pages rendered
the new placement and contained no Formspree endpoint. The browser test restored
and republished a previous version. Rebuilding with the switch unset restored
the original endpoint in both languages. Survey and Branded Content retained
their Formspree endpoints. No hosted migration, real provider send or production
rollback was attempted.
