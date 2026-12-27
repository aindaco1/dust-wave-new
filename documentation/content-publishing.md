# Content publishing

For editors and developers maintaining pages, media, feeds, and social previews.
Source paths below are relative to the repository root. Use the
[development guide](development.md) to install dependencies and start a preview.

## Community admin review

Open [Community admin](https://dustwave.xyz/admin/community/#content) and
choose **Content**. Community admins and super-admins can publish. Only super-admins can manage users. The built-in editor replaces
the former Pages CMS integration. GitHub Pages continues to host the site.

1. Choose News, Film projects, Members or DIY Digests. Start with **New story**,
   [**New film**](#editing-film-projects), **Add member** or **Import Digest**.
   The filename updates as you type the English film title, headline or member
   name. Check the preview before choosing **Continue**. Existing filenames
   stay fixed. A news headline determines the public URL, so check with Alonso
   before changing a published headline.
2. In **Body**, select a block to show its toolbar. Use **+** to add
   a block, the format menu for paragraphs, headings or quotes, and the
   list buttons for bullets or numbers. The page title is heading 1.
   Arrows move blocks within a section. The trash button removes a block.
   Media, custom layouts and credits stay in place. Some HTML fields and
   Digest captions allow only inline formatting. Linked headings and text
   use the page’s own references and public address. **Insert HTML / Markdown**
   adds an editable source block before or after the body. Use ordinary
   markup, HTTPS links and privacy-enhanced YouTube or Vimeo embeds. Scripts,
   event handlers, templates and arbitrary styles are blocked. Once published,
   blocks become part of the original Markdown. Complex HTML stays protected.
3. Switch between **English** and **Español** on project pages. A new film
   shares one draft until publication. For a published project, save each
   language separately. The editor pairs existing translations by public URL.
4. Choose existing media or stage a still JPEG, PNG or WebP up to 8 MB.
   **Save draft** stores changes privately. **Undo edits** returns to the last
   save. **Discard draft** removes private changes. Copy unsaved text before
   reloading a conflict. Old drafts cannot overwrite newer revisions.
5. **Preview** shows content and metadata in an isolated, script-free frame.
   **Queue for publication** appears on the saved draft preview. Confirm only
   after checking the issue, art and syndication choices. Approvals expire
   after 15 minutes and apply to a single version. Scheduled checks run four
   times an hour. GitHub Actions also offers a manual approved-queue check.
   A queued change stays locked while validation, commit and deployment run.
   Check Actions and the public page before announcing a release. A failed
   validation keeps the draft available. The dashboard does not send email.

### DIY Digest workflow

Use the generator's `diy-digest-N.md` output. **Import Digest** accepts the
whole file or its text, including the opening and closing YAML delimiters.
The issue number comes from the title. The editor separates header fields
from the mixed HTML and Markdown, preserving audio markup, captions and
Substack breaks. In trailer captions, `Release: TBD` means the generator
had no `theater_release` date. It is published text.

Select new header and story JPEGs and waveform JSON files together with
the Markdown. The editor matches referenced basenames. Reuse existing
assets. Missing or ambiguous filenames stop import. Check both the media and
the syndication targets before saving. Reimporting an existing number asks
before replacing the editor contents. For a short excerpt, paste just the
body excerpt into an HTML / Markdown block.

The generator can still copy files directly into the website checkout.
Use one publishing route per issue. When publishing from the dashboard,
leave the local copies uncommitted and review the resulting Git changes
before syncing. Wait for the site to go live before continuing downstream
newsletter and Substack work. Import never runs the generator.

### Local review

Install root and Community Worker dependencies. Run `npm run preview:content`,
open `http://127.0.0.1:18798/admin/community/` and sign in as
`admin@example.test`. Local drafts and uploads stay in
`.cache/content-review/drafts/`. Local preview uses an isolated Eleventy
build and reports changed feeds. There is no publication or outbound mail.
See [testing](testing.md#community-content) and the
[Worker release guide](../workers/community/README.md#website-content).

## Content Management

### Collections

- **👥 Members** (`src/members/`) — Team member profiles for the About page
- [**Film projects**](#editing-film-projects) (`src/posts/`) — Create bilingual films and edit existing projects
- **📢 News** (`src/news/`) — Announcements with raw HTML/Markdown content — [How-To Guide](https://www.notion.so/dustwave/2ca86545942d806c8077ef5b7ee5fa60#2ca86545942d80a8b1bfe2c2225602f9)
- **📜 DIY Digests** (`src/news/digests/`) — Weekly digests with generator import

The dashboard patches the existing frontmatter. Unknown and template-owned
metadata survive. Create new Digests by import.
Renames and deletion require source review.

### Adding a New Member

1. Choose **Members → Add member**. Enter the display name. For example,
   `Jane Doe` generates `jane-doe.md`. Choose **Continue**.
2. Add a square photo (800 × 800 px) and optional Instagram handle without `@`.
3. Choose Left or Right and enter the display order, starting at 1.
4. Save the draft and preview the About page.

### Editing Film Projects

1. Choose **Film projects → New film**. Check the English title before
   continuing. It sets both web addresses, even when the Spanish title differs.
2. Under **Both pages**, enter the release date, directors, at least one archive tag and a featured image. Press Enter after each director or paste a comma-separated list. Tags already
   have English and Spanish labels. Released and Coming soon are statuses
   and do not appear as public filters.
3. Under **English** and **Español**, enter each short description, image
   description and body. The Spanish title starts with the original title.
   Change it if the film has a Spanish title. Supply your own translation.
   Under **Credits**, open **Crew**, **Cast** or **Special Thanks**. Choose
   **Add credit**, enter the role or character and the name, then use the
   arrows to set the order. Leave the role blank to list a name on its own.
   Enter the credits in each page's language. **Director(s)** still supplies
   the film metadata separately.
4. **Save draft** works before you finish both languages. When you're ready,
   save again, open **Preview** and use the language menu to check both pages.
   **Queue both pages** submits the saved pair for a single publication.
   Local review has no queue button.

On the film page, Cast and Crew appear side by side on larger screens and
stack on phones. Each character or role appears with the credited name.
Older crew entries labeled “Special Thanks” or “Agradecimientos especiales”
appear under thanks automatically. Add new acknowledgments in **Special
Thanks** to avoid listing anyone twice.

#### Awards and festival selections

1. Under **Awards & selections**, choose an existing festival in **Add to** or
   start a new one. Choose **+ Add result**. For a new festival, enter the
   event name and year separately. The HTTPS link is optional.
2. Choose **Award**, **Official selection** or **Nomination**. Enter the
   category for an award or nomination. Use **+ Another result** when the
   same festival recognizes the film in more than one category.
3. To include a laurel or photo, choose an image from the media library or
   upload one. Describe the image in the language of the page.
4. Save and preview the draft. Check the results under the correct festival
   on desktop and mobile. Repeat for the other language. Existing pages
   publish separately and new films publish as a pair.

The controls show additions in this draft. Once published, edit the
festival heading, link and result text in **Body**. Existing artwork stays
in place. Removing a draft entry leaves published results untouched.
Replacing an already published laurel still requires a source edit.

#### Editing existing credits and project details

In the editor, existing credits appear under their original headings. Editing a section
updates it in place in the page body. Other sections keep their original
source. Linked credits, custom formatting and department headings stay
protected. An older draft with changes to a credit paragraph keeps its
paragraph controls until the draft is published or discarded.

When editing an existing project, choose a translated archive tag or add a custom tag. Changing tags keeps the project type and existing address. The dashboard language controls the field labels. The page language controls which copy is being edited.

Use the WebM and MP4 pickers for the matching preview files. Sharing video accepts either format. Upload images separately. For an embedded video, select YouTube, Vimeo or Instagram and paste its public link or code. Use the preview link to check it. Only the identifier is saved.

The publisher creates the English page in `src/posts/`, the Spanish page in
`src/es/project/` and the Film entry in `src/_data/projectTaxonomy.json`
together. It checks the archive and runs the site build before pushing.
A duplicate address or failed build leaves the published site alone.
Other project types, new archive labels and changes to existing URLs still
need a source review.

The dashboard exposes the current project metadata model, including directors,
featured-image alt text, WebM/MP4 hover previews, accessible galleries, posters,
embedded YouTube/Vimeo videos and Instagram posts, coming-soon state, syndication, and social-card
overrides.

Use `posterCaption` for an optional caption beneath the poster; it accepts
trusted author-written HTML, including attribution links. `projectVideos`
accepts `type: instagram` with the post code as `id` (for example,
`DX9T74WAaCf`), alongside the existing YouTube/Vimeo providers. The shared
template loads Instagram's official embed script once when needed and keeps
the heading link available if the provider cannot load. Translate headings
and captions in the corresponding Spanish project page.

Each `projectVideos` entry can set `placement` to `after-content` (after the
page body), `after-galleries` (after all image galleries), or `after-poster`.
Omitting it preserves the default position after the poster. Videos at the
same position follow their list order; providers share the same renderer.

### Heading spacing

Use ordinary Markdown or HTML headings, followed by the paragraph, list, image,
gallery, or embed. Do not add `<br>` tags or spacing utilities around headings.
The shared public theme supplies responsive spacing: 24–32px below major
headings, 40–64px above editorial sections, 16px below smaller subheadings,
and 12px below compact card titles. Page and grid containers supply their own
outer spacing, so a heading alone in a column does not add a second gap.

The rules live in
[`_heading-spacing.scss`](../src/scss/themes/base/_heading-spacing.scss).
Project and News layouts apply
[`normalizeHeadingSpacing`](../lib/heading-spacing.cjs) to their rendered body
and generated media. This removes older heading-adjacent spacer breaks without
rewriting source posts, changing feeds, or removing line breaks within credits,
captions, or paragraphs. The same layout rules cover translated project bodies.

### Image Guidelines

| Type | Size | Max File Size |
|------|------|---------------|
| Member Photo (about/) | 800×800px (1:1) | 200KB |
| Featured Image/GIF | 1800×1012px (16:9) | 400KB image / 8MB GIF |
| Hover Video (project-videos/) | 16:9 short loop | Keep web-optimized |
| Hover Video Poster | Match the project card crop | 400KB |
| News Header (news/) | 1600×900px (16:9) | 350KB |
| Digest Header (digest/header/) | 1600×900px (16:9) | 350KB |

Square app icons can use `imgDisplay: compact`. Color inversion is separate:
set `imgInvert: true` only when the artwork needs it against the page background.
For a square social preview, set `og_image_width` and `og_image_height` to the
image's actual pixel dimensions. These options are editable in the dashboard.

## Syndication & Social Sharing

Posts and news can include optional frontmatter for cross-platform syndication:

```yaml
syndicate:
  - substack    # Include in Substack feed (excerpt only)
  - fediverse   # Federate via Bridgy Fed
og_image: /img/og/custom-image.png   # Custom OG image (1200×630)
og_video: /img/og/custom-video.mp4   # Optional OG video
og_alt: "Description of the image"   # Alt text for OG image
share_text: "Custom share text"      # Override default share text
```

Every page automatically generates Open Graph and Twitter Card meta tags,
JSON-LD structured data, theme colors, and PWA-related metadata. Social-image
precedence and generation are described below.

Film-project Movie JSON-LD reads its director list from each canonical project
page's `directors` frontmatter. The dashboard exposes this as **Director(s)**, with
one person per entry; localized project pages reuse the canonical project's
structured `Person` entries.

### RSS Feeds

| Feed | URL | Content |
|------|-----|---------|
| Main/Substack | `/feed` | Excerpt only + "Continue reading" link |
| Syndicate | `/syndicate.xml` | Full HTML content |
| JSON Feed | `/syndicate.json` | Full HTML content (JSON format) |

All feeds use Mountain Time for dates and absolute URLs for images/links.

### Substack Export (Copy/Paste)

Posts with `syndicate: ["substack"]` get a clean HTML export at `dev/substack-export/{slug}.html` for manual copy/paste into Substack's editor.

**To use:**

1. Run `npm run watch` (or `npx eleventy`)
2. Open `dev/substack-export/{slug}.html` in browser or editor
3. Copy content and paste into Substack editor (Cmd+V)

The reusable cleanup contract lives in `lib/substack-export.cjs`; `.eleventy.js` only registers it as a filter. Run `npm run test:substack-export` after changing that module. The production `npm run build` includes this focused regression gate.

**What gets cleaned:**

- Relative URLs → absolute (`https://dustwave.xyz/...`)
- Digest YouTube videos → standalone canonical URLs for Substack's native embeds; other YouTube/Vimeo embeds → plain URLs
- `<h3>` → `<h2>` with `<hr>` divider before each
- Digest podcast players → linked Overcast artwork/title, without a bare URL embed
- Digest podcast images → responsive with a 450px maximum width
- Digest promo/postface images → semantic figures/captions with a 500px maximum width
- Digest article and podcast/video cards → dividers between items only
- Image captions → `<figure>/<figcaption>` (Substack supports these)
- Video captions → removed (Substack doesn't support)
- Author signature block → removed
- Classes, styles, scripts, navs, SVGs → stripped
- `<!-- more:substack -->` marker → removed

**Header format:**
```
Originally published on July 4, 2025 at dustwave.xyz
```

**Note:** These files are dev-only — excluded from production build (`docs/`).

**Substack editor limitation:** Substack does not support custom post CSS/HTML as a stable contract. The export uses semantic figures, alt text, linked media, and intrinsic width hints for copy/paste. After pasting, verify each imported image in Substack's web editor; use its native image resize and caption controls if the editor normalizes imported dimensions or captions.

### Substack Excerpt Marker (for RSS feed)

Add `<!-- more:substack -->` in your markdown to control where the RSS feed excerpt ends:

```markdown
This content appears in both Substack feed and the website.

<!-- more:substack -->

This content only appears on the website.
{% youtube "VIDEO_ID" %}
```

- Content **before** the marker goes to Substack RSS feed with a "Continue reading" link
- Content **after** the marker stays only on dustwave.xyz
- The marker is invisible on the website
- If no marker: falls back to first paragraph
- Images use absolute URLs automatically (`https://dustwave.xyz/img/...`)

### Fediverse via Bridgy Fed

Posts with `syndicate: ["fediverse"]` are federated via [Bridgy Fed](https://fed.brid.gy/):

- Microformats2 markup (`h-entry`, `p-name`, `e-content`, etc.) is automatically added; the author remains available to parsers while hidden visually
- `p-bridgy-bluesky-content` provides plain text summary for Bluesky
- CI job sends webmentions after deploy (requires `BRIDGY_FED_ENABLED=true` repo variable)

**Setup:**

1. Register at [webmention.io](https://webmention.io)
2. Set up Bridgy Fed at https://fed.brid.gy/
3. Add `BRIDGY_FED_ENABLED=true` as GitHub repo variable

**Commands:**
```bash
npm run ping:bridgy      # Send webmentions for changed posts
npm run ping:bridgy:all  # Send webmentions for all fediverse posts
```

**Limitations:**

- Bridgy Fed has anti-backfill protection — posts older than ~2-4 weeks may be silently dropped
- Newly published posts after connecting are the reliable path; do not assume historical posts will backfill
- The ping script waits five seconds between posts to limit request volume
- Bluesky federation is slower; posts may take several minutes to appear

### Open Graph images and sharing

`npm ci` installs the declared Puppeteer development dependency. Generate
1200×630 OG images with:

```sh
npm run build:og
```

This generator is also part of `npm run build`. It writes generated cards to
`dev/img/og/` and `docs/img/og/`; the source fallback is
`src/img/og/default.png`.

For non-GIF project heroes and other pages, the social preview fallback is
`og_image` → `img` → `/img/og/default.png`. Eligible JPG/PNG `img` paths become
WebP only in the Pages/WebP build. A project hero GIF takes precedence over
`og_image`, consistently across OG, Twitter, and Movie JSON-LD.

### Share panel

News and project pages share their published address in the current language.
Use `share_text` to override the default title or `share_url` for a different
absolute public URL. Keep private parameters out of both fields.

Bluesky, X, Threads, LinkedIn, Facebook, Reddit and email use ordinary links.
JavaScript adds the device share sheet, a Mastodon server picker and **Copy link**.
If sharing is unavailable, **Share** copies the address or shows it for manual
copying. Canceling the share sheet leaves the clipboard alone.

## Media upload locations

| Asset | Source location |
|---|---|
| Member photos | `src/img/about/` |
| Featured project images | `src/img/stills/` |
| Hover GIFs | `src/img/gifs/` |
| News images | `src/img/news/` |
| Digest header images | `src/img/digest/header/` |
| Favicons and branding | `src/img/favicon/` |
| Homepage background media | `src/img/home/` |

The dashboard maps the configured `src/img` media input to public `/img` URLs.
Follow the size guidance above and preserve originals. Generated WebPs belong
only in build output; see [WebP images](development.md#webp-images).

## Shortcodes

```njk
{% youtube "VIDEO_ID" %}                 {# Responsive YouTube embed #}
{% vimeo "VIDEO_ID" %}                   {# Responsive Vimeo embed #}
{% img "/img/photo.jpg", "alt" %}        {# Styled image #}
{% bgImg "home/name", "jpg" %}           {# Background image #}
```

## Implementation and validation

- [Dashboard fields](../scripts/content/collections.yml): collections, edit permissions, and image locations.
- [meta-social.njk](../src/_includes/snippets/meta-social.njk): social meta tags
  and structured data; [social-preview-image.cjs](../lib/social-preview-image.cjs)
  owns preview-image precedence.
- [share-panel.njk](../src/_includes/snippets/share-panel.njk): shared share UI.
- [bridgy-opt-in.njk](../src/_includes/snippets/bridgy-opt-in.njk): federation
  opt-in; [head.njk](../src/_includes/snippets/head.njk) holds the webmention endpoint.
- [substack-export.cjs](../lib/substack-export.cjs): the single cleanup contract.
- [feed.njk](../src/feeds/feed.njk), [syndicate.njk](../src/feeds/syndicate.njk),
  and [syndicate-json.njk](../src/feeds/syndicate-json.njk): feed outputs.
- [render-og-cards.mjs](../scripts/render-og-cards.mjs) and
  [ping-bridgy.mjs](../scripts/ping-bridgy.mjs): generation and federation tools.

Run the [focused content/export checks](testing.md#focused-checks) for changed
contracts. Inspect the actual rendered page and any pasted Substack images or
captions before reporting publication acceptance.
