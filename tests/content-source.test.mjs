import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import * as yaml from 'yaml';
import { openFrontmatter, proseRegions } from '../shared/dust-wave-platform/packages/admin-shell/src/editor-source.js';

const collections = {"members": "name", "news": "title", "posts": "title", "news/digests": "title"};
for (const [dir, key] of Object.entries(collections)) test(dir + ' keeps exact source and protected regions', () => {
  const names = readdirSync('src/' + dir).filter(n => /\.(?:md|njk)$/.test(n));
  assert.ok(names.length);
  for (const name of names) {
    const source = readFileSync('src/' + dir + '/' + name, 'utf8');
    const { data, body, patch } = openFrontmatter(source, yaml);
    assert.equal(patch(data), source);
    const change = patch({ [key]: 'New value' });
    assert.deepEqual(openFrontmatter(change, yaml).data, { ...data, [key]: 'New value' });
    assert.equal(openFrontmatter(change, yaml).body, body);
    const regions = proseRegions(body);
    for (const region of regions) assert.equal(body.slice(region.start, region.end), region.text);
  }
});
