import assert from "node:assert/strict";
import test from "node:test";

import { datetimeLocalInputValue, readSchedule } from "../src/js/podcast-admin-schedule.js";
import {
  findEditableEpisode,
  readEpisodeFormPayload,
  revealEpisodeEditor
} from "../src/js/podcast-admin-episode-editor.js";

test("restores UTC release timestamps as browser-local datetime values", () => {
  const value = "2026-07-29T18:45:00.000Z";
  const date = new Date(value);
  const local = new Date(
    date.getTime() - date.getTimezoneOffset() * 60_000
  ).toISOString().slice(0, 16);

  assert.equal(datetimeLocalInputValue(value), local);
  assert.equal(readSchedule({value: local}), value);
  assert.equal(datetimeLocalInputValue("not-a-date"), "");
  assert.throws(() => readSchedule({value: "not-a-date"}), RangeError);
  assert.equal(readSchedule({value: ""}), null);
});

test("creates one canonical form payload and keeps slugs out of PATCH updates", () => {
  const form = fixtureForm({
    title: "Episodio revisado",
    slug: "episodio-permanente",
    summary: "Resumen actualizado.",
    access: "early_access",
    sourceLanguage: "es",
    premiumAt: "2026-08-01T09:00",
    publicAt: "2026-08-08T09:00"
  });
  const update = readEpisodeFormPayload(
    form,
    "<p><strong>Notas</strong> seguras.</p>"
  );
  const create = readEpisodeFormPayload(form, update.contentHtml, {
    includeSlug: true
  });

  assert.deepEqual(update, {
    title: "Episodio revisado",
    summary: "Resumen actualizado.",
    contentHtml: "<p><strong>Notas</strong> seguras.</p>",
    access: "early_access",
    sourceLanguage: "es",
    premiumAt: new Date("2026-08-01T09:00").toISOString(),
    publicAt: new Date("2026-08-08T09:00").toISOString()
  });
  assert.equal("slug" in update, false);
  assert.equal(create.slug, "episodio-permanente");
});

test("matches edit targets by exact API identity", () => {
  const episodes = [
    { id: "episode_one" },
    { id: "episode_one_extra" }
  ];

  assert.equal(findEditableEpisode(episodes, "episode_one"), episodes[0]);
  assert.equal(findEditableEpisode(episodes, "episode"), null);
});

test("workflow edits can update in place without scrolling or focusing", () => {
  const calls = [];
  const form = {
    scrollIntoView(options) { calls.push(["scroll", options]); }
  };
  const title = {
    focus(options) { calls.push(["focus", options]); }
  };

  revealEpisodeEditor(form, title, { focus: false, scroll: false });
  assert.deepEqual(calls, []);

  revealEpisodeEditor(form, title, { scroll: false });
  assert.deepEqual(calls, [["focus", { preventScroll: true }]]);

  calls.length = 0;
  revealEpisodeEditor(form, title);
  assert.deepEqual(calls, [
    ["scroll", { block: "start" }],
    ["focus", undefined]
  ]);
});

function fixtureForm(values) {
  return {
    elements: Object.fromEntries(
      [
        "title",
        "slug",
        "summary",
        "access",
        "sourceLanguage",
        "premiumAt",
        "publicAt"
      ].map((field) => [field, { value: values[field] ?? "" }])
    )
  };
}

test("unrelated edits and reversible changes preserve precision and the second Denver hour", async t => {
  const prior = process.env.TZ;
  process.env.TZ = "America/Denver";
  t.after(() => { if (prior) process.env.TZ = prior; else delete process.env.TZ; });
  const form = fixtureForm({ title: "Correction", premiumAt: "2027-01-01T05:00", publicAt: "2027-11-07T01:30" });
  const { premiumAt, publicAt } = form.elements;
  premiumAt.dataset = { original: "2027-01-01T12:00:27.123Z" };
  publicAt.dataset = { original: "2027-11-07T08:30:17.000Z" };
  const read = () => readEpisodeFormPayload(form, "");
  assert.equal(read().publicAt, publicAt.dataset.original);
  assert.equal(read().premiumAt, premiumAt.dataset.original);
  publicAt.value = "";
  assert.equal(read().publicAt, null);
  publicAt.value = "2027-11-07T01:30";
  assert.equal(read().publicAt, publicAt.dataset.original);
  publicAt.dataset.occurrence = "earlier";
  assert.equal(read().publicAt, "2027-11-07T07:30:00.000Z");
  publicAt.dataset.occurrence = "later";
  assert.equal(read().publicAt, publicAt.dataset.original);
  publicAt.dataset = {};
  assert.throws(read, RangeError);
  publicAt.value = "2027-03-14T02:30";
  assert.throws(read, RangeError);
  publicAt.value = "2027-03-14T03:30";
  assert.equal(read().publicAt,"2027-03-14T09:30:00.000Z");
});
