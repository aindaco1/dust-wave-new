# Forms in Community admin

Contact, Branded Content and Survey each have an approved page in both languages.
The dashboard controls questions, publication, answer history and routing. Each
website build switch is independent. The newsletter popup, newsletter page
and Big Sword still use the [subscription Worker](../workers/newsletter-subscribe/README.md).
An inquiry or survey response never enrolls someone in a list.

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
the three placements, their home-page destinations, the admin shell and their assets. Other navigation links can lead
outside this preview.

## Try the workflow

The editor keeps **Fields**, **Settings** and **Version history** together.
On phones the **EN** and **ES** links open the public pages. The preview sits
below the controls. Switching Community tabs keeps your edits. Save before
reloading or leaving Community.

1. Open **Contact → Edit form**. Expand a field or add an optional question in both languages. Check the English, Spanish and phone previews.
2. Save a draft. The [English page](http://127.0.0.1:18796/contact.html) and [Spanish page](http://127.0.0.1:18796/es/contact.html) still show the current version. Choose **Publish**, confirm, then refresh the pages. Publication here only changes local D1.
3. Send a synthetic inquiry. In **Forms → Inbox**, open the entry and expand the local notice. Check its language, original field labels, delivery status and reference. Mark it read, archive it or delete it.
4. Under **Version history**, restore the previous version as a draft. Publish that draft and check that the earlier response keeps its original questions. Pause blocks new responses. Archive removes the placement.
5. Try **New form**, **Use Contact template** or **Duplicate**. Set the recipients under **Settings** and save once to choose a page. Copies start with fresh field IDs, no placement, no responses and no notification routing. Review the replacement warning before publishing.

## Delivery settings

In **Edit form → Settings → Send submissions to**, enter an address and press
Enter or paste several at once. New forms and templates start with
`alonso@dustwave.xyz`. Copies start empty to avoid carrying over a private list.
Remove all addresses for inbox-only collection. The server validates the list,
normalizes case and removes duplicates. The limit is five. A recipient does
not gain dashboard access. Each recipient gets a separate email.
A removed address is skipped on the next delivery attempt.

Under **Fields**, use **Include in email** on each question. Contact,
Branded Content and Survey start with the built-in questions selected.
New questions and duplicated forms start unchecked. Empty answers are
omitted. Clear all questions to send just the reference and inbox link.
The reply address is independent of these choices. Publish to change future
submissions. Mailbox copies have their own retention policies.
The newsletter signup and its subscription emails are separate.

## Business inquiries and survey responses

- Review [Branded Content](http://127.0.0.1:18796/branded-content.html#inquiry)
  and [Contenido de marca](http://127.0.0.1:18796/es/branded-content.html#inquiry).
  The optional website must use HTTP or HTTPS. Location and budget use stable
  values. On a changed version answers are matched by ID and type. An edited
  agreement must be accepted again. The server binds service context to the
  `branded-content` slot stored on the entry. The success path returns to the
  localized inquiry section. Local notices are available in the preview inbox.
- Review [Survey](http://127.0.0.1:18796/survey.html) and
  [Encuesta](http://127.0.0.1:18796/es/survey.html). Only name is required.
  The template retains the 2024 questions and the existing visibility in
  navigation. Confirm the intended year and privacy period before opening a
  new campaign. The preview queues a private notice for each response. Completion opens
  the corresponding homepage.
- **Inbox → Original survey columns** shows a per-entry JSON comparison with
  Formspree. The versioned group options carry the original prefixed keys.
  Selected options produce `Y`, unchecked options are omitted and blank text
  remains empty. New questions and choices appear in the regular inbox.
  Renaming an option keeps its ID. For a new meaning, remove it and add a
  new one. Historical entries use their own version's labels and help text.
- **Use template** starts with the default address. Save, choose
  a placement and publish. Changing the selection only changes the live page
  at publication. Selecting **No page assigned** removes the previous assignment.
  Both page revisions are checked on a move. A stale edit requires reloading.
  Before publishing a replacement compare the placement and recipients shown
  in the confirmation. One form occupies at most one page.

## What the switches do

| Control | Effect |
| --- | --- |
| Site build `CONTACT_FORMS=true` | Renders a named native embed on the two Contact pages. Without this switch both pages use Formspree. The browser sends to exactly one provider. |
| Site build `BRANDED_CONTENT_FORMS=true` | Switches only the bilingual business inquiry. |
| Site build `SURVEY_FORMS=true` | Switches only the bilingual survey. |
| Worker `FORMS_ENABLED=true` | Enables Forms routes, the Forms tab for both admin roles, the mail dispatcher gate and scheduled cleanup. Requires `0005_forms.sql`. Use **Pause** to stop intake while keeping the inbox and cleanup running. |
| Worker `FORM_EMAILS_ENABLED=true` | Allows dispatch of queued notices when the Resend key is configured. Switching this off holds jobs, including new ones. Review the backlog before resuming. Deselect all recipients and publish for inbox-only collection. |
| Worker configuration | Set the exact `SITE_BASE`, approved `TURNSTILE_SITE_KEY` and secret `TURNSTILE_SECRET_KEY`. Set verified `FORM_FROM` for notices, optional `FORM_REPLY_TO` and the existing `RESEND_API_KEY` secret. Keep local bypass flags out of hosted environments. |

The browser and Worker share the [field contract](../src/js/community/form-model.js).
The [renderer](../src/js/community/form-view.js) powers both preview and the public
embed. The site owns the Nunjucks placement, language strings and styles.
`/api/community/v1/forms/slots/{slot}` provides published fields only.
`POST` to its `/submissions` resource uses the form ID, version and a random
submission key. Identical retries return the original receipt. A version change
requires review. A replacement never inherits the visitor's answers.

The limit is 32 fields. Schema 1 supports text, email and long text.
Schema 2 also supports URLs, dropdowns, agreements and groups of up to 40
checkboxes. Choices have separate IDs and translated labels. Requests are limited to
32 KiB for submissions and 64 KiB for draft updates. The Worker checks the exact
origin, limits requests by hashed client address and slot, validates fields, and
checks the challenge's hostname and form-specific action. A batch saves the entry
and one frozen job per published address together. Mail uses a fixed subject,
a private dashboard link, reference and only explicitly included answers.
The Community Worker renders both the Dust Wave HTML notice and plain text
from that same selection before queueing. Field values are text. Only the
configured dashboard link becomes an action. Existing jobs keep their saved
payload even after a template change.
Contact uses the validated email field as Reply-To. No visitor acknowledgment is sent.
The existing scheduler retries with one provider key per job. Investigate uncertain
sends before any manual action. Provider acceptance alone cannot confirm receipt.

## Recipient release and rollback

1. Publish and verify the Platform revision in the [pin test](../tests/platform-pin.test.mjs)
   before pushing the consumer pin. Branded notices require Worker Core 0.25.0.
   To roll back only the layout, restore the previous Worker code and pins
   together. Leave the database, published lists and queued messages intact.
2. Record a D1 backup point, update the Community Worker and dashboard together,
   and apply `0007_survey_notifications.sql`. It publishes version 3 only for
   the original inbox-only version 2 with unchanged answers, draft and placement
   and an active owner. It creates no retrospective notices. Verify the published
   list on all three forms. Review any newer Survey edits in the builder.
3. Apply `0008_email_fields.sql` after the previous migrations. It publishes a
   new version for live placements with the original single owner, an empty
   field selection and no outstanding draft. It selects only built-in IDs.
   Review the field checkboxes for any skipped forms. To undo this change,
   restore the prior form version as a draft and publish it. Existing queued
   mail retains its original contents.
4. For recipient rollback, remove any new external addresses and republish with the
   current builder before restoring the old Worker, UI and dependency pin.
   Restore Survey version 2 as a draft and publish for the old inbox-only behavior.
   Retain existing entries and version history. Hold dispatch while reviewing
   outstanding jobs. The per-page build flags remain independent.

Run `npm run test:forms`, `npm run test:contact`, `npm run test:community`,
`npm run check:podcasts`, the newsletter checks and `npm run build`. For the
optimized rehearsal run the following from the site root.

```sh
CONTACT_FORMS=true BRANDED_CONTENT_FORMS=true SURVEY_FORMS=true npm run build:community-preview
FORMS_BUILD_DIR=.artifacts/community/site node --test --test-concurrency=1 tests/forms.test.mjs tests/placement-browser.test.mjs
```

## Original Contact release and rollback

- Confirm the pinned Platform release is available to consumers.
  The site pin test, both Worker lockfiles and versioned admin imports
  must move together.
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
