# Changelog

## Unreleased

- Film pages group results and laurels by festival. Community editors can add awards, selections and nominations to new or existing projects in either language.

- Corrected Alonso Indacochea’s executive producer credit on both versions of *Long Night*.

- Film pages and Community previews pair characters with actors and roles with crew members. Special Thanks gets its own section, including acknowledgments in older crew lists.
- Community shows section headings, lists and quotes in the Body editor. Admins can add and arrange blocks while keeping existing embeds and credits in place.

## 1.5.0 — 2026-12-27

- Film projects, news and member profiles show the generated filename as the editor types. Existing filenames and Digest imports keep their original rules.

- Super admins can draft, preview and publish a new film in English and Spanish together. Directors, artwork and archive tags are shared across both pages.

- Share bilingual Podcast show pages and approved clips with Platform 0.75.0. Clip links open their public episode at the selected clip.

- News and project pages now use the responsive Platform 0.74.0 share bar. English and Spanish phone layouts give each action a 44-pixel touch target. Share falls back to copying the link when the share sheet is unavailable.

## 1.4.1 — 2026-12-17

- Show campaign channels in both languages on saved podcast links. Check social images and language alternates during the build.

- Added Red Razor on Soft Skin's 2026 Anomaly - The Rochester Genre Film
  Festival official selection, festival link and supplied laurel to both
  project-page languages.
- Updated Puppeteer to 25.16.0 so its browser tooling uses patched Zod instead
  of the vulnerable 3.x dependency, restoring the deployment security gate.
- Updated the Community and Newsletter development tools' Undici override to
  7.30.1 to resolve the advisories blocking their CI dependency audits.

- Updated markdown-it to 14.3.3 and pinned Vite to patched 7.3.7. Renewed the
  owner-approved, build-only `braces` 3.0.3 exception through November 5, 2026
  (UTC); all other high/critical advisories and the expiry remain enforced.

- Added **Return to queue** for approved scripts assigned to past Writers Group
  meetings, including cancelled meetings. Returning an unread script preserves
  its original agenda and private PDF without creating duplicate submissions;
  admins can then move it to an earlier reading slot.

- Replaced the Sovereign Lens Film Festival laurel with the supplied white
  artwork on both language versions of the Dust Don't Settle project page.
- Announced Dead Ballerina's 2026 Dark Red Film Festival selection and Silver
  City Community Film Festival Best Animation award, with the poster, laurel
  and award plaque on its bilingual project pages and a combined News item.
- Added the extended teaser version of Dust Don't Settle's selection for the
  inaugural 2026 Sovereign Lens Film Festival to both project-page languages.
- Updated build and Worker development dependencies to patched Sharp,
  shell-quote, source-map-js and CSS selector parser versions.
- Added an owner-approved, advisory-specific exception for build-time `braces`
  3.0.3 through October 20, 2026, with fail-closed regression tests; all other
  high and critical dependency advisories continue to block deployment.

- Retired the old Microcinema pages with bilingual permanent redirects to
  dustwavemicrocinema.com. Removed Community event proposals, event admin tools,
  image uploads and calendar cards while preserving Writers Group scripts,
  meetings, private files and historical event records.

- Announced Red Razor on Soft Skin's 2026 Way OUT West Film Fest selection,
  dated September 22, with the existing laurel, screening details and ticket links.
- Announced Red Razor on Soft Skin's 2026 Santa Fe International Film Festival
  selection and added screening times, ticket links, the festival laurel and
  updated poster to its English and Spanish project pages.
- Replaced The Indie 50 artwork with the supplied banknote design.
- Updated brace-expansion to 5.0.12, markdown-it to 14.3.2 and the Community
  and Newsletter development tools' undici dependency to 7.30.0 to resolve
  dependency security advisories.

- Updated the English and Spanish Dead Ballerina project pages with the 2026
  Out of This World Film Festival selection, laurel and tentative screening details.

- Added synchronized CC0 sword swishes, metallic sheath, heartbeat and tearing
  effects to the four Big Sword pitch transitions, preserving video fidelity
  and stopping their audio when the viewer advances.

- Announced Dead Ballerina's official selection for the inaugural 2026 Out of
  This World Film Festival, with supplied festival artwork and tentative times.
- Made ordinary pitch-player clicks, taps and forward navigation advance whole
  slides while preserving automatic GIF playback.

- Added the standalone Big Sword pitch presentation with password protection
  for every slide and media asset, and slides that fit the browser viewport.

- Added the bilingual Big Sword project page, dated September 19, 2026, with
  Fantastic Pitches news, supplied artwork and animation, and the car-loop hover.
  Its dedicated Resend list captures contact details and interest, sends signup
  confirmations, and supports a Big Sword-only unsubscribe.

- Added Resend confirmations for public script submissions, notices to all
  Community admins, and a writer email on first approval. English/Spanish writer
  messages use a durable delivery queue with bounded retries and duplicate protection.

- Added Tecolote in English and Spanish with film credits, stills, poster
  attribution, Instagram cast/BTS embeds, and a ten-second hover montage.
- Added the wrap BTS video to both Red Razor on Soft Skin project pages.
- Added Awards sections to both Red Razor on Soft Skin project pages with
  the 2026 Altered Images and Way OUT West official selections and laurels.
- Standardized heading spacing across public pages, projects, articles, and
  Digests, including automatic cleanup of legacy heading spacer breaks.

- Match News title/date spacing to Home and Projects, reusing their compact
  phone typography, column gaps and unbroken dates.

- Improved phone/tablet spacing across Community admin and Contact, kept public
  form controls at a readable size, and removed the extra info-sheet divider.
  Shared footer links now wrap into two rows on smaller screens with usable
  touch targets and enough room when web fonts are unavailable.

- Added the downloadable branded short info sheet to the English and Spanish
  Branded Content inquiry sections.

- Added Community Super-admin and Limited-admin roles, with a protected Users
  tab for adding, editing and deleting access. The initial Super-admin uses
  alonso@dustwave.xyz; Community membership stays independent of other apps.
  User changes detect conflicts and revoke old sessions when access changes.

- Kept the shared footer at the bottom of short pages across public and admin
  layouts, with normal scrolling beneath longer content.

- Moved Add event into the Events tab, replaced manual dashboard refresh with
  automatic updates that preserve drafts, and improved admin tabs and fields
  with a mobile section picker using the existing Platform components.
- Made Microcinema event proposals always visible without a trailing divider,
  and removed the redundant Writers Group contact section in both languages.

- Added create/edit/delete controls for Writers Group meetings and deletion for
  events. Deleted records disappear from both calendars and stay deleted when
  recurring dates are generated; past reading history remains intact.
- Made the script submission form always visible, with immediate Turnstile
  initialization, widget cleanup after success, and no trailing divider.

- Increased the script PDF limit to 35 pages for public submissions and admin
  uploads/replacements, with matching English and Spanish guidance.

- Added automatic saving for script queue order and existing script details,
  with updated meeting assignments, save feedback, retry and conflict protection.
  Desktop reordering has a visible grip and before/after drop indicators.

- Kept uploaded PDF filenames in Community admin and downloads, updating the
  filename alongside the contents and page count when replacing a script.

- Fixed local Community sign-in by keeping Wrangler's development origin aligned
  with the local site URL instead of inferring the production domain.

- Added direct script creation in Community admin with a required private PDF,
  optional contact details, and automatic placement at the end of the approved
  reading queue. Queue controls have visible movement labels. Public agendas show titles
  and authors only, with two scripts per meeting.

- Matched Contact confirmation and error messages to the site’s voice in English
  and Spanish, keeping retry guidance and uncertain-delivery wording clear.

- Cleared Contact loading copy when verification mounts and replaced a successful
  submission with its confirmation, removing Turnstile instead of resetting it.

- Kept Contact form verification and submission results on the page using
  Cloudflare Turnstile and Formspree JSON submissions, with bilingual recovery
  messages, retained drafts, duplicate-submit protection and responsive widgets.

- Repaired the Contact form CAPTCHA mismatch and configured Formspree to verify
  the website's Cloudflare Turnstile tokens.
- Updated locked `js-yaml` copies to 3.15.2/4.3.2 and `sharp` to 0.35.4
  (including its native libraries and the Community test-tool copy) to address
  the advisories blocking deployment.

- Added bilingual CutNotes project pages with the original app icon and expanded
  the homepage to seven projects, retaining its existing date order.
- Made project-image color inversion independent of compact sizing, preserving
  Record's appearance while displaying CutNotes' original icon colors.

- Excluded Community JavaScript modules from Rocket Loader to prevent duplicate
  preloads with mismatched credentials on public forms and Community admin.
- Disabled the unused Cloudflare Site MCP server bridge that requested a
  nonexistent `/mcp` endpoint; Content Credentials remains enabled.

- Added spacing below Community verification widgets and responsive resizing
  that keeps them within the form gutters on narrow screens.

- Added the calendar anchor to shared month URLs so recipients land on the
  selected calendar while in-page month controls preserve scroll position.

- Fixed Microcinema month navigation to update in place without reloading or
  scrolling the page, while preserving proposal drafts and month share links.

- Added a bilingual Microcinema calendar with moderated HQ event proposals,
  month archive links and generated social preview images.
- Added Writers Group agendas, private PDF submissions and automatic scheduling
  of two approved scripts per biweekly meeting from September 21, 2026.
- Added separate Community admin editing, approval, queue preview/reordering and
  meeting exceptions, reusing Dust Wave Platform controls and primitives.

## v1.4.0 - 2026-08-25

- Added guarded Super-admin show creation and deletion workflows with stable
  show identities, typed confirmation, bilingual feedback, and fail-closed
  role and API checks.
- Simplified the Podcast Admin into six task-oriented sections with route-owned
  templates and styles, contextual editing paths, a shared current-episode
  context, and show-scoped Audience and billing state.
- Clarified single-show and multi-show operation: one accessible show switcher
  appears only when needed, remembers only an authorized selection, and keeps
  Distribution and episode workflows within the selected-show boundary.
- Fixed stale readiness after sign-out, restored the Podcast member font
  contract, and corrected the staging Checkout address flow without weakening
  its Turnstile or API-origin guards.
- Added Dusty Deen to the bilingual member roster and Pages CMS configuration.
- Reconciled the README and Pool explainer with the active Dust Wave `v1.3.0`,
  Pool `v1.2.19`, locked-install workflow, exact shared-package scope, and
  consumer-owned deployment boundary.
- Refreshed the lockfile-only `js-yaml` copies from 3.15.0/4.3.0 to
  3.15.1/4.3.1 after the high-severity quadratic `!!omap` advisory appeared;
  the root audit returns zero known vulnerabilities without changing declared
  application dependencies.
- Removed the sitewide Font Awesome request and Bootstrap JavaScript runtime
  while preserving Bootstrap SCSS. Exact Font Awesome Free vectors are now
  inlined at build time, the shared navigation uses a 758-byte controller, and
  the Mastodon share prompt uses native `<dialog>` behavior.
- Fixed the Podcast Admin mobile menu, which previously depended on Bootstrap
  JavaScript that its private layout did not load.
- Split Podcast episode, member, and Admin styles from the public theme bundle;
  the production public stylesheet fell from 167.5 KB to 78.2 KB in the local
  production build. Large digest, gallery, and YouTube footer behaviors are
  now emitted only on routes that use them.
- Replaced the 7.44 MB animated home/projects background request with a
  perceptually equivalent 2.0 MB VP9 source, a 4.3 MB H.264 fallback, a 38 KB
  poster, and the existing small GIF as the final fallback.
- Removed the unused AOS dependency and deleted AOS/Bootstrap JavaScript
  artifacts. Adobe Fonts and their display behavior are unchanged.

## v1.3.0 - 2026-08-06

- Advanced the independently reversible Dust Wave Platform gitlink to
  immutable `v0.15.0` (`2e79a8d70cb6d30805ea141e53d32f9387441756`)
  and added an executable pin/package contract. Existing Admin Shell 0.10.2
  and Media Core 0.3.0 behavior is unchanged; site content, Podcast UI policy,
  Newsletter credentials, and deployment remain local.
- Added an episode-centered bilingual Autopilot view that separates automatic
  processing, approval waits, platform delays, and terminal failures. Pending
  system work now reads as Processing, hides misleading Fix/Continue actions,
  and tells producers when no action is needed; responsive four-to-one-column
  metrics remain within the admin container down to 320 px.
- Turned release readiness into one prioritized, bilingual next action. The
  primary Continue control now opens the exact production tool for that
  blocker, while secondary blockers stay available in one collapsed list so
  editors can finish an episode without confronting the full evidence graph.
- Restored the shared Pool/Store section rhythm before Podcast Admin
  disclosures. Episode cards, marketing clips, and show settings no longer
  visually collide with the next tool group, while consecutive disclosures
  retain their compact spacing at every responsive width.
- Simplified the single-show launch UI by presenting the current show as
  compact context instead of an unnecessary selector. The same shared
  controller restores synchronized selectors automatically when a second show
  exists, so the underlying architecture remains multi-show ready.
- Added one bilingual, responsive Current episode context above the publishing
  workflow. Its selection now keeps all nine episode-scoped production tools
  synchronized, removes their repeated selectors from view, preserves the
  existing unsaved transcript/chapter guard, and keeps review shortcuts
  focused on the selected episode without adding browser persistence.
- Routed the episode workflow to the exact missing media, transcript, chapter,
  review, or clip control, including Attach media for a new draft, while
  preserving the existing progressive disclosures. Guided navigation focuses
  one disclosure at each level so unrelated technical evidence does not remain
  open beside the requested fix.
- Made the isolated Chrome performance tracer reassert a requested contextual
  workspace after the final page load, eliminating a race in tablet/mobile
  production-workbench coverage.
- Standardized Podcast Admin form composition around the Pool/Store spacing
  rhythm: predictable one-column mobile and two-column desktop grids,
  explicit three-column opt-ins, semantic episode/show/sponsor field groups,
  compact related controls, full-width narrow actions, and reduced nested
  padding. The publishing workflow now uses readable three-, two-, and
  one-column arrangements instead of forcing six dense cards into one row.
- Reduced the Podcast workbench from ten system-oriented tabs to six
  task-oriented sections. Episodes now opens first and contains production;
  Audience groups analytics with subscribers; Monetization groups sponsors
  with premium evidence; and show overview, configuration, and migration live
  together under Settings. Contextual workspaces load only when opened.
- Reframed episode publishing as one bilingual, six-step workflow across
  details, media, transcript and chapters, monetization, review, and publish.
  The workflow derives its state from the existing immutable readiness
  response, exposes every blocker with a direct repair path, and keeps draft
  episodes reviewable before their media is ready.
- Advanced the independently versioned `@dustwave/admin-shell` boundary to
  0.10.2 with reusable accessible workflow-progress and confirmation-dialog
  primitives. Workflow navigation now preserves resilient roving focus when
  tabs are hidden, disabled, removed, or rebuilt. Podcast retains its
  publication policy and audit payloads while native dialog semantics, focus
  restoration, validation, and status presentation remain shared with future
  Pool and Store consumers.
- Replaced browser prompts and confirms on the final publication path with a
  responsive, keyboard-safe review dialog. Normal releases summarize their
  News, RSS, and eligible YouTube effects; readiness overrides continue to
  require an explicit, audited reason.
- Reduced Production and Distribution overload with progressive disclosure,
  smaller transcript pages, contextual transcript-control labels, and
  collapsed directory details. Advanced import and migration tools are also
  hidden by default without changing their underlying behavior.
- Restored contextual audio-speed and distribution-form labels, corrected the
  YouTube rendition heading order, and added responsive/focus-visible styling
  for the new workflow and dialogs.

## v1.2.0 - 2026-07-29

- Added the pinned `aindaco1/dust-wave-platform` submodule and recursive CI checkout as the independently versioned shared-code boundary for Dust Wave, Pool, Store, and Podcast.
- Advanced that boundary to `@dustwave/worker-core` 0.2.0 so all four
  consumers pin the typed crypto, Stripe, and Turnstile release while the
  static site remains independent of Worker-only code.
- Added the private `/admin/podcasts/` workbench on the stacked shared
  `@dustwave/admin-shell` boundary, with passwordless session exchange, show
  settings, episode drafts, multipart media upload, idempotent publication,
  directory status, and fail-closed premium readiness.
- Advanced `@dustwave/admin-shell` to 0.8.0 and added one bilingual,
  fail-closed review-draft guard. Unsaved transcript and chapter edits now
  survive canceled show, episode, language, chapter, and logout transitions,
  while browser exit uses the native warning and accepted discards remain
  explicitly browser-local.
- Added one bilingual create/edit episode form with immutable URL slugs,
  role-scoped edit controls, local release-time restoration, and responsive
  Pool/Store action spacing. Stored notes re-enter the editor only through the
  new shared `@dustwave/admin-shell` 0.7.1 sanitizer boundary; update payloads
  never send the canonical slug.
- Added an English/Spanish, current-page speaker-range review aid for long
  transcripts. Producer+ editors can apply an optional explicitly confirmed
  public name to a bounded set of visible cues without changing caption text,
  timing, or server state; the existing versioned Save action remains the only
  persistence path and approval stays disabled after changes.
- Expanded the browser-local transcript quality panel from one first-cue jump
  into a complete English/Spanish issue navigator. Each speaker, timing,
  duration, and reading-speed category now has accessible previous/open/next
  controls, preserves its bounded position across 100-cue pages, and reuses the
  existing editor focus path without adding storage, requests, saves, or
  approval behavior.
- Made the isolated Podcast staging build reuse the exact production CI image
  pipeline. Responsive show artwork and wordmarks are now generated before a
  Pages upload instead of leaving supported browsers with missing WebP
  sources, while direct WebP generation remains limited to CI and the explicit
  staging entrypoint.
- Advanced `@dustwave/admin-shell` to 0.8.2 and configured the public Podcast
  checkout client to omit cookies across origins. Admin and member clients
  retain the shared credentialed default, while the public show/quote/checkout
  flow now matches the Worker's credential-free CORS contract.
- Corrected the public show's light-surface color overrides so the Episodes
  action, tier labels, and member-account link meet WCAG AA contrast despite
  the site's legacy global white-link rule. Hero actions now also retain a
  44-pixel minimum target.
- Added a self-hosted, checksum-pinned Datatype 1.2.2 pilot to Podcast audience
  analytics. Its English/Spanish, font-ready summary uses shared normalization,
  compact container axes, a text-only narrow state, and the existing exact
  trend as the accessible font-failure fallback.
- Added a Sponsors tab that previews show-scoped house/direct sponsor decisions
  against episode, position, date, device, and app context while keeping public
  playback full-file-only and leaving decision/impression state untouched.
- Added show-scoped house/direct campaign drafting, readiness/blocker lists,
  approval controls, and a confirmed kill switch; campaign mutations remain
  limited to Admin/Super-admin roles and backend audit/approval gates.
- Added producer/admin sponsor-creative upload and validation: the browser
  streams a bounded MP3 to private R2, declares its byte size explicitly, and
  requires exact frame/profile/duration/digest evidence before approval.
- Added producer-reviewed episode ad plans: marker intent, isolated FFmpeg
  processor manifests, and explicit approval controls for frame-aligned program
  segments remain separate from the still-disabled request-time delivery gate.
- Added a data-driven, zero-episode-capable Podcast show route and seeded **Ópera en la Selva** with its authorized Substack artwork, free public access, and launch prices of $5/month or $50/year for early access and bonus episodes.
- Reserved `feeds.dustwave.xyz` and `media.dustwave.xyz`, added bilingual Spanish/English show copy, and configured seven-day early access plus one free mini episode for **Ópera en la Selva**.
- Added the generated Podcast publication contract so one canonical Worker publication can create a News episode page, appear in the show aggregate, and reuse the deployed Digest player.
- Added an executable Podcast show-data validation gate; no episode or checkout is fabricated before the corresponding runtime records and Stripe prices exist.
- Advanced the shared boundary to `@dustwave/admin-shell` 0.2.0 and reused its
  policy-injected tagged-link and accessible PNG/SVG QR primitives in a
  responsive Podcast Marketing share kit; no campaign state or alternate QR
  implementation is introduced.
- Added a Pool/Store-style WYSIWYG announcement review that normalizes
  English/Spanish content and shows only the explicitly opted-in, currently
  entitled audience count plus pseudonymous revision hashes. The UI has no send
  action and the Worker has no announcement delivery route or Resend call.
- Added explicit, reversible per-show announcement opt-in and English/Spanish
  preference controls to the Podcast member account. Subscription access does
  not imply consent, and member responses continue to omit email and provider
  identifiers.
- Extracted the existing Digest/podcast waveform player from the monolithic
  footer into one cached, reusable runtime and one shared Sass partial, pinned
  and self-hosted WaveSurfer 7.12.11, and stopped player/vendor loading on pages
  without an audio card.
- Added one noindex, CSP-constrained portable player page beside every
  published canonical Podcast News episode. It reuses the exact waveform,
  seek, speed, artwork, language-aware accessible labels, and download contract
  and links back to the canonical News page.
- Added a responsive Pool-inspired portable-player generator to Podcast
  Marketing. It exposes only due public revisions, enforces the selected
  show's exact same-origin canonical path, builds escaped lazy iframe markup,
  provides live preview/copy/open controls, and performs no server write.
- Added deterministic 1200×630 social cards for each published Podcast News
  episode. The static build reuses the Pool-characterized shared SVG primitive,
  validates and embeds only bounded local show artwork, rasterizes through the
  existing Sharp dependency, and emits crawler-safe PNGs without a browser,
  upload, or image SaaS. The canonical News page references that card, while
  Podcast Marketing can preview, copy, download, or open only due public
  revisions through the same exact canonical-path gate as the portable player.
- Made Streamlined Publishing show-scoped and operationally explicit across 11
  launch directories. The responsive Distribution tab now separates one-time
  owner setup from RSS ingestion, shows the selected show's exact canonical
  feed and readiness totals, renders the latest episode observation state,
  links to provider setup/public listings, and lets only show-scoped
  Admin/Super-admin roles update enabled/setup/listing state through the
  CSRF/audit-protected Podcast runtime.
- Added an episode release selector and bounded root-channel cards for the
  immutable publication revision. RSS, canonical News, and YouTube now expose
  queued/running/succeeded/failed truth, attempts, timing, safe provider/site
  evidence, and bounded errors separately from downstream directory ingestion.
- Added confirmed, role-scoped retry controls for failed immutable RSS, News,
  and YouTube root jobs. Producer/Admin/Super-admin roles can recover the exact
  current revision while Analysts retain read-only release evidence.
- Added evidence-backed per-episode directory reconciliation. Producer+ roles
  can mark the exact current revision observed only with an HTTPS evidence link,
  or record a bounded failure detail; incomplete owner setup stays immutable.
- Added a credential-free show/directory owner-action checklist for
  Admin/Super-admin roles: responsible account label, verification state,
  submission date, safe receipt/dashboard link, public listing, and bounded
  notes. The UI explicitly prohibits provider passwords and verification codes.
