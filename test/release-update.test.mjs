import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';

const compiled = buildSync({ entryPoints: ['src/utils/releaseUpdate.ts'], bundle: true, format: 'esm', write: false });
const { availableUpdate } = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`);
const asset = (name, label = 'Mushaf 1.0.100') => ({ name, label, state: 'uploaded', size: 1024 });
const release = (...assets) => ({ tag_name: 'v1.0.100', assets });

test('a newer version is compared numerically and requires a fresh asset for this platform', () => {
  assert.equal(availableUpdate('1.0.39', release(asset('Mushaf.apk')), 'Mushaf.apk'), '1.0.100');
  assert.equal(availableUpdate('1.0.100', release(asset('Mushaf.apk')), 'Mushaf.apk'), null);
  assert.equal(availableUpdate('1.1.0', release(asset('Mushaf.apk')), 'Mushaf.apk'), null);
  assert.equal(availableUpdate('1.0.39', release(asset('Mushaf-Setup.exe')), 'Mushaf.apk'), null);
  assert.equal(availableUpdate('1.0.39', release(asset('Mushaf.apk', null)), 'Mushaf.apk'), null);
});

test('ignore bad metadata, drafts, prereleases and partial uploads', () => {
  const good = release(asset('Mushaf.apk'));
  assert.equal(availableUpdate('1.0.39', { ...good, draft: true }, 'Mushaf.apk'), null);
  assert.equal(availableUpdate('1.0.39', { ...good, prerelease: true }, 'Mushaf.apk'), null);
  assert.equal(availableUpdate('1.0.39', { ...good, tag_name: 'v99.0.0-beta' }, 'Mushaf.apk'), null);
  assert.equal(availableUpdate('1.0.39', release({ ...asset('Mushaf.apk'), state: 'new' }), 'Mushaf.apk'), null);
  assert.equal(availableUpdate('1.0.39', {}, 'Mushaf.apk'), null);
});
