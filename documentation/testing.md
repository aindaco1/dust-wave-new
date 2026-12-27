# Testing and performance

For developers validating changes. Run these commands from the repository
root after [installation](development.md#architecture-and-installation).
Choose checks that exercise the changed contract; visual changes also need a
rendered browser check at relevant widths.

## Validation gates

Before a release, run:

```sh
npm run check:podcasts
npm run build
git diff --check
```

`check:podcasts` verifies the exact shared-platform pin, scans tracked text for
credentials, runs the high/critical dependency audit gate, and runs the Podcast source,
i18n, accessibility, performance, hosting-header, module, and behavior checks.

`build` separately runs project-frontmatter, dashboard, and Substack export
tests, rebuilds the site/assets/social cards, and validates rendered Podcast
i18n. It does not invoke `check:podcasts`. CI explicitly runs that gate and then
`build:ci`, which adds WebP generation and missing-source validation.

The newsletter Worker has its own [unit tests](../workers/newsletter-subscribe/README.md#testing).
Its welcome-email send command is a separate provider action.

### Temporary build dependency exception

On October 6, 2026 the owner approved an exception for
[GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm), limited
to `braces` 3.0.3 through October 20, 2026 (UTC). On October 22, the owner
explicitly renewed the same exception through November 5, 2026 (UTC) to publish
the Writers Group queue fix. The registry still had no patched upstream version.
Deeply nested brace patterns can exhaust the parser's stack;
the site's Eleventy/Gulp tools use repository-controlled build/watch patterns,
and this package is not shipped as visitor-facing site code.

`npm run security:audit` tests and runs `scripts/security-audit.mjs`, which reads
the complete `npm audit --json` report. It reports the exception explicitly and
still rejects every other high/critical advisory, changed affected versions,
invalid reports and use after expiry. Transitive reports of the same advisory
are resolved to their underlying cause. Moderate findings retain the existing
non-blocking threshold; `npm audit` shows the unfiltered report.

Update to the upstream fix when available and remove this exception. If still
needed after November 5, obtain fresh approval before changing its expiry.

## Focused checks

| Changed contract | Commands |
|---|---|
| Project pages, bilingual metadata, taxonomy and credit layout | `npm run test:project-frontmatter` |
| dashboard collections and editor fields | `npm run test:content-fields` |
| General/project newsletter forms and Resend signup | `node --test tests/newsletter-signup.test.mjs` and `npm test --prefix workers/newsletter-subscribe` |
| Substack HTML cleanup | `npm run test:substack-export` |
| Public navigation/footer and asset budgets | `npm run test:public-shell` and `node scripts/validate-site-performance.mjs` |
| Shared heading spacing and legacy article spacers | `npm run test:public-shell`, `npm run build`, and rendered desktop/mobile review of projects, News, Digest cards, and public pages |
| Shared Podcast/Digest player | `node scripts/validate-podcast-player.mjs` and `node --test tests/podcast-player-mobile-regression.test.mjs` |
| Datatype asset integrity and rendering contract | `node scripts/validate-datatype.mjs` |
| Interface translations | `npm run test:i18n`; after building, `npm run test:i18n:rendered` |
| News and project sharing | `npm run build` includes `npm run test:share-panel` against generated HTML, CSS and scripts. It checks localized links and phone layouts with native sharing, clipboard writes and new windows simulated. |
| Shared-platform adoption | `npm run test:platform-pin` |
| Broader Podcast behavior | `npm run test:podcasts` |

The mobile player regression file checks source-level duration/retry and
phone-width heading contracts. Pair it with real rendered checks when changing
layout or playback; it does not launch a browser or establish device acceptance.

Heading spacing must also be checked against the production CSS in `docs/`:
CSS purging can remove selectors even when the development stylesheet looks
correct. Check both languages, multiline headings, text/gallery/embed boundaries,
and compact card titles. The public-shell command includes content-preservation
tests for the legacy heading-spacer filter.

## Documentation changes

Check relative file links and heading anchors in changed guides, confirm each
documented `npm run` command exists in the relevant `package.json`, and search
for old filenames after moves. Keep documentation outside `dev/` and `docs/`.
Run `git diff --check`. Use a render/build check when templates, asset paths,
or the build contract also change.

Historical QA reports are linked from the [roadmap](roadmap.md#historical-evidence).
Their results and local screenshot paths belong to the recorded run.

## Podcast Admin performance traces

Capture a Chrome DevTools-compatible JSON trace against the isolated staging
admin with the repository's dependency-free tracer:

```bash
npm run perf:podcast-admin:trace
```

The command launches a temporary, extension-free Chrome profile, records an
8-second desktop trace, and writes it below `.artifacts/performance/` (ignored
by Git). It never reuses browser cookies or an authenticated session. The
tracer discovers system Chrome/Chromium and Playwright's standard browser cache;
set `PLAYWRIGHT_BROWSERS_PATH` or pass `--chrome` for a custom installation.
It also verifies the exact CSS viewport, enforced CSP, requested admin context,
and clipped descendants outside intentional horizontal scrollers. The summary
reports cumulative layout shift and rejects authenticated traces above the 0.1
good-experience threshold.

Use `--viewport 390x844` for the mobile breakpoint, or override the safe
staging default explicitly:

```bash
npm run perf:podcast-admin:trace -- \
  --viewport 390x844 \
  --url https://dust-wave-website-staging.pages.dev/es/admin/podcasts/
```

Use `--admin-tab episodes --admin-group production` with the repository mock
API to capture the transcript workbench directly. For a bounded
large-transcript regression,
build once and run the next two server commands in separate terminals:

```bash
PODCAST_ADMIN_API_ORIGIN=http://127.0.0.1:4174 \
  PODCAST_PUBLIC_API_ORIGIN=http://127.0.0.1:4174 \
  PODCAST_MEMBER_API_ORIGIN=http://127.0.0.1:4174 \
  npm run build-dev
python3 -m http.server 4173 --bind 127.0.0.1 --directory dev
PODCAST_ADMIN_MOCK_TRANSCRIPT_CUES=1300 npm run qa:podcast-admin:mock-api
npm run perf:podcast-admin:trace -- \
  --url http://127.0.0.1:4173/admin/podcasts/ \
  --admin-tab episodes \
  --admin-group production
```

Use `--admin-tab settings` to measure the bilingual show form, dry-run-first
public-page projection controls, and Super-admin Launch Lab at 320 px or
desktop width. Authenticated Settings traces fail closed unless the Launch Lab
has exactly four summary metrics, seven provider groups, and collapsed
technical evidence by default.

Use `--admin-tab all` with the authenticated repository mock to audit all six
top-level workspaces in navigation order within one isolated browser session.
The matrix verifies the exact desktop or mobile viewport, horizontal fit, CSP,
layout stability, active-tab state, shared list spacing, and progressive
disclosure defaults for every workspace:

```bash
npm run perf:podcast-admin:trace -- \
  --url http://127.0.0.1:4173/admin/podcasts/ \
  --admin-tab all \
  --viewport 1440x900
npm run perf:podcast-admin:trace -- \
  --url http://127.0.0.1:4173/admin/podcasts/ \
  --admin-tab all \
  --viewport 320x700
```

Keep focused `--admin-group` traces separate from `--admin-tab all`; they test
an explicitly expanded workbench rather than the concise launch state.

Load the resulting JSON from Chrome DevTools **Performance → Load profile**.
Trace files contain visited URLs and page metadata, so review them before
sharing. Run `npm run perf:podcast-admin:trace -- --help` for all options.

The mock API also exposes a deterministic public clip response for the
canonical News-page consumer. `ready` is the default; use `empty` or `missing`
to exercise withdrawal/concealment without publishing an episode or media:

```bash
PODCAST_ADMIN_MOCK_PUBLIC_CLIPS=empty npm run qa:podcast-admin:mock-api
node --test tests/podcast-clips-dom.test.mjs
```

The fixture endpoint is
`/v1/shows/opera-en-la-selva/episodes/episodio-de-prueba/clips`. Keep it local;
the browser contract validates Spanish/English labels, canonical sharing,
safe text-only rendering, MP4 download URLs, and complete concealment when no
approved selection remains.

Set `PODCAST_ADMIN_MOCK_WORKFLOW_TARGET` to `attach_media`,
`working_master`, `delivery_audio`, `alignment`, `chapters`,
`production_review`, or `promotion_clips` to expose one controlled readiness
state and verify that the guided workflow opens and focuses the exact repair
control.

## Responsive review

Run `npm run qa:responsive` against the local Community preview on port 8787.
It checks eight public/admin entry points, including News, in both languages at 320,
390, 768, 1024 and 1440 pixels (80 page/viewport combinations), saves screenshots
at phone/tablet/desktop widths, and reports document or visible-element overflow.
Set `QA_ORIGIN`, `QA_OUTPUT`, `QA_WIDTHS` or `QA_ROUTES` to target a deployed
origin, retain a named run, or narrow a follow-up. It blocks outgoing submissions;
web fonts and Turnstile may load, but this is not an email-delivery or CAPTCHA
acceptance test. Inspect the screenshots for vertical rhythm and clipping;
an overflow check alone cannot establish good layout.

`npm run test:footer` tests all four page shells in both languages across nine
widths, with short and long content and external fonts blocked. It checks
footer placement, readable labels, non-overlapping links and 44-pixel touch
targets. Keep these rendered checks instead of prescribing exact CSS rules
in the source validator. The full Podcast gate includes them.

Authenticated Community tests separately cover all tabs and editors, long
filenames, tablet layouts, user roles, validation and save/recovery states using
synthetic records. Keep the real local `.wrangler` data out of these fixtures.
Linux CI uses `COMMUNITY_BROWSER_HEADED=true xvfb-run --auto-servernum npm run
test:community` so desktop drag tests have a mouse/hover-capable display.
The normal local command remains headless; the tablet test explicitly enables
touch input and verifies the reorder buttons.
See the [September 10 review](qa/2026-09-10-responsive-community.md).

## Writers Group and Microcinema retirement

Install `npm ci --prefix workers/community`, then run `npm run test:community`.
Tests use isolated D1/R2 and synthetic scripts, never real mail. Coverage includes
EN/ES forms, upload verification, PDF limits/privacy, retries and atomic writes,
queue scheduling, DST, roles, access revocation and delivery through fake transports.
The browser admin tests exercise script uploads, downloads/replacement, detail
and queue autosave, returning unread scripts from past meetings in both admin
roles/languages, preserved agendas and PDFs, lost-response recovery, meeting
editing/deletion, retained drafts, keyboard tabs,
the mobile picker and recovery from failed/lost responses. The removed Events
tab falls back to Script queue; a separate link opens the Microcinema admin.

Retirement tests assert English/Spanish GET and HEAD redirects, 410 responses
for old calendar/event/image/card endpoints, rejected event writes, hidden
historical events, and unchanged retained records after Writers Group edits and
scheduled updates. Public script submission and private file access remain tested.

For an optional disposable preview, run `npm run build:community-preview` for production CSS/WebP assets and the
four active shells plus two redirect fallbacks. After deploying, run
`node scripts/smoke-community.mjs` (production default, optional preview origin argument) for redirect destinations, bilingual
readings and forms, retired routes, admin headers and private-route denials.
Inspect desktop and phone layouts. See the [Worker guide](../workers/community/README.md)
for deployment and rollback; no data deletion or schema migration is needed.

## Shared forms

Use `npm run test:forms` for both languages, typed answers, agreement revisions,
publication and provider compatibility. The [Forms guide](contact-forms.md)
covers the optimized build and independent rollback. The Community suite covers
D1, private access, idempotency and notification delivery with test doubles.

## Contact form

Run `npm run test:contact` after changing Contact markup, submission behavior,
translations, or verification styling. Browser tests render the actual template
and theme with local Turnstile and Formspree fixtures; external requests are
blocked. They cover both languages, success, retained drafts on errors, duplicate
submission protection, verification recovery, loading-copy dismissal, a completed
state that cannot reload verification, and mobile/desktop gutters. CI runs
this before building. These tests do not send email or prove provider delivery.

Run `npm ci --prefix workers/community` once, then `npm run test:forms` for
the [Contact pilot](contact-forms.md). It uses the built pages, a local Worker
and temporary D1 storage. The browser test covers private drafts, bilingual
publication, invalid fields, a mid-edit version change, a lost response, the
inbox and rollback. `npm run test:community` also covers Worker permissions,
Turnstile claims, mail retries, expiration and the existing Writers Group tools.

## Community content

Use `npm run test:content` after installing website and Community dependencies.
It builds the local preview and checks protected metadata, byte-preserving
no-op edits, isolated drafts, stale writes, paired projects, staged artwork,
phone widths and permission revocation. The film checks save and reopen
a partial bilingual draft, preview both pages, then test local discard and
hosted approval separately. The editor tests cover heading levels, linked
subheadings, lists, quotes, inserting and moving blocks, and loading drafts
from the paragraph-only editor. They also check document references across
embeds, relative URLs, chip sizing, credit ordering and the round trip
through each bilingual credit section. Run `node --test tests/project-taxonomy.test.mjs`
to check the project index, translated links and archive labels. Use `npm run test:content-fields` for field coverage.
Hosted-mode tests run locally with disposable D1 and blocked outbound calls. Run `npm run test:community`, `npm run test:forms`,
`npm run check:podcasts` and `npm run build` before release. Run builds
sequentially because they share output directories.

Verify both English and Spanish project paths, About placement, mixed
Markdown, raw HTML and unchanged feeds. Compare generated pages and
syndication paths before accepting a change. Local screenshots do not
demonstrate production access or provider delivery.
