import assert from "node:assert/strict";
import { parseHTML } from "linkedom";
import { detectImageType, imageDimensions } from "@dustwave/media-core/image-dimensions";
import { auditPageMetadata } from "../shared/dust-wave-platform/packages/test-core/src/page-metadata.js";
import { auditHreflang } from "../shared/dust-wave-platform/packages/test-core/src/hreflang.js";
import { readFile } from "node:fs/promises";
import path from "node:path";

import {
  PODCAST_I18N_PAGES,
  validatePodcastI18nPage,
  validatePodcastI18nShowPair
} from "./lib/podcast-i18n-page-contract.mjs";

const repositoryRoot = path.resolve(import.meta.dirname, "..");
const directoryArgument = process.argv.find((argument) =>
  argument.startsWith("--directory=")
);
const outputDirectory = directoryArgument?.slice("--directory=".length)
  || "docs";
const outputRoot = path.resolve(repositoryRoot, outputDirectory);

const renderedPages = new Map();
for (const contract of PODCAST_I18N_PAGES) {
  const html = await readFile(path.join(outputRoot, contract.file), "utf8");
  validatePodcastI18nPage(html, contract, contract.file);
  renderedPages.set(contract.pathname, html);
}
validatePodcastI18nShowPair(
  renderedPages.get("/podcasts/opera-en-la-selva/"),
  renderedPages.get("/es/podcasts/opera-en-la-selva/")
);

const { url: siteBase } = JSON.parse(await readFile(path.join(repositoryRoot, "src/_data/metadata.json"), "utf8"));
for (const lang of ["en", "es"]) {
  const home = lang === "en" ? "/" : "/es/";
  for (const route of [home, home + "podcasts/opera-en-la-selva/"]) {
    const html = renderedPages.get(route) ?? await readFile(path.join(outputRoot, route, "index.html"), "utf8");
    const { document } = parseHTML(html);
    const url = new URL(document.querySelector('meta[property="og:image"]').getAttribute("content"));
    assert.equal(url.origin, siteBase, route);
    const bytes = await readFile(path.join(outputRoot, url.pathname));
    const type = detectImageType(bytes);
    const size = imageDimensions(bytes, type);
    assert.ok(size, route + " requires a measurable share image");
    assert.deepEqual(auditPageMetadata(document, route, { image: { type, ...size } }), []);
    assert.deepEqual(auditHreflang(document, {
      route, siteBase, lang, expectedLanguages: ["en", "es"]
    }), []);
  }
}

console.log(
  `Rendered podcast i18n validation passed for ${PODCAST_I18N_PAGES.length} EN/ES admin, account, and show pages in ${outputDirectory}.`
);
