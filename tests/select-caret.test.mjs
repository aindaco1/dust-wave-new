import test from "node:test";
import assert from "node:assert/strict";
import puppeteer from "puppeteer";

// Use the delivered bundles. PurgeCSS can drop the default select while keeping size="1".
test("production styles keep the native select indicator inset on focus", async t => {
  const browser = await puppeteer.launch({ headless: true, args: process.env.CI ? ["--no-sandbox"] : [] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setOfflineMode(true);
  for (const [bundle, scope] of [
    ["theme", "dw-form"],
    ["community-admin", "community-admin"],
    ["podcast-admin", "podcast-admin"],
    ["podcast-member", "podcast-member__notification-controls"],
    ["big-sword", "big-sword-field"]
  ]) {
    await page.setContent(`<div class="${scope}"><select><option>One</option></select></div>`);
    await page.addStyleTag({ path: `docs/css/${bundle}.min.css` });
    await page.focus("select");
    const inset = await page.$eval("select", el => getComputedStyle(el).backgroundPositionX);
    assert.match(inset, /14px/, bundle);
  }
});
