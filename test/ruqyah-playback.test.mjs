import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

async function setup(platform) {
  const log = [];
  const commands = new Map();
  const players = [];
  let nativeHandler;
  globalThis.audioPlatform = platform;
  globalThis.audioPlugin = {
    async start(details) { log.push(details); },
    async stop() { log.push('stop'); },
    async addListener(event, handle) {
      assert.equal(event, 'audioCommand');
      assert.equal(nativeHandler, undefined);
      nativeHandler = handle;
      return { remove() {} };
    },
  };
  globalThis.window = new EventTarget();
  globalThis.MediaMetadata = class { constructor(data) { Object.assign(this, data); } };
  Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: {
    setActionHandler(action, handle) { commands.set(action, handle); },
  }});
  globalThis.Audio = class extends EventTarget {
    src = '';
    paused = true;
    ended = false;
    constructor() { super(); players.push(this); }
    async play() { this.paused = false; this.ended = false; this.dispatchEvent(new Event('playing')); }
    pause() { if (!this.paused) { this.paused = true; queueMicrotask(() => this.dispatchEvent(new Event('pause'))); } }
    end() { this.paused = this.ended = true; this.dispatchEvent(new Event('ended')); }
  };
  const { outputFiles } = await build({
    stdin: { contents: `export * from './src/utils/ruqyahPlayer'; export * from './src/utils/backgroundAudio';`, resolveDir: process.cwd() },
    bundle: true, format: 'esm', write: false,
    plugins: [{ name: 'fake-capacitor', setup(builder) {
      builder.onResolve({ filter: /^@capacitor\/core$/ }, () => ({ namespace: 'fake', path: 'capacitor' }));
      builder.onLoad({ filter: /.*/, namespace: 'fake' }, () => ({ contents: `
        export const Capacitor = { getPlatform: () => globalThis.audioPlatform };
        export const registerPlugin = () => globalThis.audioPlugin;
      ` }));
    }}],
  });
  const player = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}#${platform}`);
  return { player, log, commands, players, send: (command) => nativeHandler({ command }) };
}

test('Android keeps the Ruqyah media session through pause and verse changes and routes controls only to the active player', async () => {
  const { player: p, log, players, send } = await setup('android');
  const quranCommands = [];
  p.onNativeAudioCommandFor('quran', (cmd) => quranCommands.push(cmd));
  p.setBackgroundAudioActiveFor('quran', 'playing', 'Quran', '', true);
  send('play');
  assert.deepEqual(quranCommands, ['play']);
  let requested = 0;
  window.addEventListener('ruqyah_play', () => { requested++; });
  p.playRuqyah(0);
  assert.equal(requested, 1);
  assert.match(log.at(-1).title, /الرقية الشرعية/);
  const originalTitle = log.at(-1).title;
  const n = log.length;
  p.setBackgroundAudioActiveFor('quran', 'stopped', '', '', false);
  assert.equal(log.length, n);
  send('pause');
  assert.equal(log.at(-1).playing, false);
  send('play');
  assert.equal(log.at(-1).playing, true);
  send('next');
  assert.equal(p.getRuqyahState().index, 1);
  assert.notEqual(log.at(-1).title, originalTitle);
  send('prev');
  assert.equal(p.getRuqyahState().index, 0);
  const manualStarts = requested;
  players[0].end();
  assert.equal(p.getRuqyahState().index, 1);
  assert.equal(requested, manualStarts);
  assert.equal(log.at(-1).playing, true);
  send('stop');
  await Promise.resolve();
  assert.equal(log.at(-1), 'stop');
  assert.equal(p.getRuqyahState().playing, false);
  assert.equal(players[0].paused, true);
  p.setBackgroundAudioActiveFor('quran', 'playing', 'Quran', '', false);
  send('pause');
  assert.deepEqual(quranCommands, ['play', 'pause']);
});

test('browser media actions follow Ruqyah and clear at the end of the playlist', async () => {
  const { player: p, log, players, commands } = await setup('web');
  p.playRuqyah(p.RUQYAH_LIST.length - 1);
  assert.equal(navigator.mediaSession.playbackState, 'playing');
  assert.match(navigator.mediaSession.metadata.title, /الرقية الشرعية/);
  commands.get('pause')();
  assert.equal(navigator.mediaSession.playbackState, 'paused');
  commands.get('play')();
  assert.equal(navigator.mediaSession.playbackState, 'playing');
  players[0].end();
  assert.equal(navigator.mediaSession.playbackState, 'none');
  assert.equal(navigator.mediaSession.metadata, null);
  assert.equal(commands.get('play'), null);
  assert.equal(p.getRuqyahState().index, 0);
  assert.deepEqual(log, []);
});
