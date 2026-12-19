import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseHTML } from "linkedom";
import puppeteer from "puppeteer";
import { installShareProbe } from "../shared/dust-wave-platform/packages/test-core/src/rendering.js";
import "../shared/dust-wave-platform/packages/site-shell/src/share-links-browser.js";

const built = file => readFile(new URL("../docs/" + file, import.meta.url), "utf8");
const origin = "https://dustwave.xyz";
const inputs = [
  ["podcasts/opera-en-la-selva/index.html", "en", "Ópera en la Selva — Dust Wave Podcasts"],
  ["es/podcasts/opera-en-la-selva/index.html", "es", "Ópera en la Selva — Dust Wave Podcasts"],
  ["project/red-razor-on-soft-skin.html", "en", "Red Razor on Soft Skin — Dust Wave"],
  ["es/project/red-razor-on-soft-skin.html", "es", "Red Razor on Soft Skin — Dust Wave"],
  ["big-sword-named-a-2026-fantastic-pitches-lab-finalist.html", "en",
    "Big Sword is headed to Fantastic Fest as a 2026 Fantastic Pitches Lab finalist!"]
];

test("the built share panel keeps localized links with or without scripting", async t => {
  const browser = await puppeteer.launch({ headless: true, args: process.env.CI ? ["--no-sandbox"] : [] });
  t.after(() => browser.close());
  const assets = new Map();
  for (const file of ["css/theme.min.css", "js/share-bar-browser.js", "css/share-bar.css", "js/share-icons.svg", "js/share-links-browser.js", "js/share-panel.js"]) {
    assets.set("/" + file, await built(file));
  }

  for (const [path, lang, title] of inputs) {
    const url = origin + "/" + path.replace(/index\.html$/, "");
    const { document } = parseHTML(await built(path));
    const panel = document.querySelector(".share-panel");
    const email = panel.querySelector('a[href^="mailto:"]');
    assert.equal(email.previousSibling.data, "email_off");
    assert.equal(email.nextSibling.data, "/email_off");
    const dictionary = JSON.parse(await readFile(new URL("../src/_data/i18n/" + lang + ".json", import.meta.url))).share;
    assert.equal(panel.dataset.shareUrl, url);
    assert.equal(panel.dataset.shareTitle, title);
    assert.deepEqual(JSON.parse(panel.dataset.labels), dictionary);
    const links = globalThis.DustWaveShareLinks.createShareLinks({ title, url });
    assert.deepEqual([...panel.querySelectorAll("a")].map(a => a.getAttribute("href")),
      [links.bluesky, links.x, links.threads, links.linkedin, links.facebook, links.reddit, links.email]);
    for (const anchor of panel.querySelectorAll('a[target="_blank"]')) {
      assert.equal(anchor.getAttribute("rel"), "noopener noreferrer");
    }

    // Isolate the generated controls and production CSS. No outside requests or real shares.
    const script = document.querySelector('script[src^="/js/share-panel.js"]');
    assert.equal(script.getAttribute("data-cfasync"), "false");
    const html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<link rel="stylesheet" href="/css/theme.min.css"><link rel="stylesheet" href="/css/share-bar.css"><main class="container">' +
      panel.outerHTML + script.outerHTML + "</main>";
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on("request", request => {
      const { origin: host, pathname } = new URL(request.url());
      if (host !== origin) return request.abort();
      if (pathname === new URL(url).pathname) return request.respond({ contentType: "text/html", body: html });
      if (!assets.has(pathname)) return request.abort();
      return request.respond({ contentType: pathname.endsWith(".js") ? "text/javascript" : pathname.endsWith(".svg") ? "image/svg+xml" : "text/css", body: assets.get(pathname) });
    });
    await page.evaluateOnNewDocument(installShareProbe, { cancelNext: true });
    await page.evaluateOnNewDocument(() => { window.open = (...args) => { window.opened = args; }; });
    await page.goto(url + "?token=private#fragment");
    assert.equal(await page.$eval("[data-copy]", el => el.getAttribute("aria-label")), dictionary.copyLink);
    for (const width of [1280, 768, 575, 500, 390, 320]) {
      await page.setViewport({ width, height: 740 });
      const geometry = await page.evaluate(() => {
        const rects = [...document.querySelectorAll(".dw-share-bar > *")].map(el => el.getBoundingClientRect());
        return {
          count: rects.length,
          spaced: rects.every((r, i) => rects.slice(i + 1).every(other =>
            other.left >= r.right + 9 || other.top >= r.bottom + 9)),
          fits: rects.every(r => r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth),
          rows: new Set(rects.map(r => r.top)).size
        };
      });
      assert.deepEqual(geometry, { count: 11, spaced: true, fits: true, rows: width >= 768 ? 1 : width === 320 ? 3 : 2 }, path + " at " + width);
    }
    await page.click("[data-native]");
    assert.deepEqual(await page.evaluate(() => shareProbe.calls), [{ title, text: title, url }]);
    await page.evaluate(() => Object.defineProperty(navigator, "share", { value: undefined }));
    await page.click("[data-native]");
    assert.equal(await page.evaluate(() => shareProbe.calls.at(-1)), url);
    await page.click("[data-copy]");
    assert.deepEqual(await page.evaluate(() => shareProbe.calls.slice(1)), [url, url]);
    assert.equal(await page.$eval("[role=status]", e => e.textContent), dictionary.copied);
    await page.click("[data-mastodon]");
    await page.type(".dw-share-picker input", "user:pass@social.example");
    await page.keyboard.press("Enter");
    assert.equal(await page.$eval(".dw-share-picker input", e => e.validationMessage), dictionary.invalidInstance);
    assert.equal(await page.evaluate(() => window.opened), undefined);
    await page.$eval(".dw-share-picker input", e => { e.value = ""; });
    await page.type(".dw-share-picker input", "social.example");
    await page.keyboard.press("Enter");
    assert.deepEqual(await page.evaluate(() => window.opened), [links.mastodon("social.example"), "_blank", "noopener,noreferrer"]);
    await page.close();
  }
});
