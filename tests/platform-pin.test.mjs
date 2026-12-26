import { assertConsumerPin } from '../shared/dust-wave-platform/packages/test-core/src/consumer-pin.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));
const PLATFORM_COMMIT = 'bfb34dbf37106917ead381bccd5e194d9481722c';
function readJson(path) {
  return JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
}

test('pins the reviewed Platform workspace and current site packages', () => {
  assertConsumerPin({
    root: REPO_ROOT,
    expectedCommit: PLATFORM_COMMIT,
    packages: { 'design-core': '0.4.0', 'form-core': '0.2.0', 'admin-shell': '0.28.0', 'media-core': '0.7.1', 'site-shell': '0.11.0', 'test-core': '0.9.0', 'worker-core': '0.25.0' },
    lockfiles: ['community', 'newsletter-subscribe'].map(worker => ({
      path: `workers/${worker}/package-lock.json`,
      packages: { '../../shared/dust-wave-platform/packages/worker-core': '0.25.0' }
    }))
  });
  const rootManifest = readJson('package.json');
  const lock = readJson('package-lock.json');

  assert.equal(
    rootManifest.dependencies?.['@dustwave/media-core'],
    'file:shared/dust-wave-platform/packages/media-core'
  );
  assert.deepEqual(lock.packages?.['shared/dust-wave-platform/packages/media-core'], {
    name: '@dustwave/media-core',
    version: '0.7.1',
    license: 'MIT',
    engines: { node: '>=20.9' }
  });
});
