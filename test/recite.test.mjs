import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: ['src/utils/recite.ts'], bundle: true, format: 'esm', write: false,
  plugins: [{ name: 'mock-native-recitation', setup(build) {
    build.onResolve({ filter: /^@capacitor\/core$/ }, () => ({ path: 'core', namespace: 'mock' }));
    build.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ contents: `
      export const Capacitor = { getPlatform: () => globalThis.recitePlatform };
      export const registerPlugin = () => ({ start: (...args) => globalThis.reciteBridge.start(...args), stop: () => globalThis.reciteBridge.stop() });
    ` }));
  }}],
});
const { startRecite } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);

test('Android uses the native service, skips WebView access, and only allows a permission request for an explicit tap', async () => {
  globalThis.recitePlatform = 'android';
  const calls = [];
  globalThis.reciteBridge = {
    async start(options) { calls.push(options); if (!options.requestPermission) throw new Error('permission-needed'); return { transcript: 'الحمد لله' }; },
  };
  await assert.rejects(startRecite(new AbortController().signal, false), { code: 'permission-needed' });
  assert.equal(await startRecite(new AbortController().signal, true), 'الحمد لله');
  assert.deepEqual(calls, [{ language: 'ar-SA', requestPermission: false }, { language: 'ar-SA', requestPermission: true }]);
  globalThis.reciteBridge.start = async () => { throw new Error('denied'); };
  await assert.rejects(startRecite(new AbortController().signal, true), { code: 'denied' });
});

test('leaving a verse cancels native listening and ignores a late result', async () => {
  globalThis.recitePlatform = 'android';
  let complete;
  let stopped = 0;
  globalThis.reciteBridge = {
    start: () => new Promise(resolve => { complete = resolve; }),
    async stop() { ++stopped; },
  };
  const abort = new AbortController();
  const result = startRecite(abort.signal, true);
  abort.abort();
  complete({ transcript: 'late result' });
  await assert.rejects(result, { code: 'cancelled' });
  assert.equal(stopped, 1);
});

test('browser uses speech permission directly and distinguishes missing support from permission denial', async () => {
  globalThis.recitePlatform = 'web';
  globalThis.window = {};
  await assert.rejects(startRecite(new AbortController().signal, true), { code: 'unavailable' });
  window.SpeechRecognition = class { start() { this.onerror({ error: 'not-allowed' }); } };
  await assert.rejects(startRecite(new AbortController().signal, true), { code: 'denied' });
  window.SpeechRecognition = class { start() { this.onresult({ results: [[{ transcript: 'الرحمن الرحيم' }]] }); } };
  assert.equal(await startRecite(new AbortController().signal, true), 'الرحمن الرحيم');
});
