import { Capacitor, registerPlugin } from '@capacitor/core';

/**
 * Background / lock-screen playback.
 * On the web: the Media Session API (set up in App.tsx) gives lock-screen controls.
 * In the Android app: WebView audio is paused by the OS when the screen locks unless the app
 * holds a foreground service, so this talks to a tiny native PlaybackService whose persistent
 * notification keeps the process (and the recitation) alive, with a play/pause button.
 */

interface AudioServicePlugin {
  start(opts: { title: string; artist: string; playing: boolean; canSkip: boolean }): Promise<void>;
  stop(): Promise<void>;
  addListener(event: 'audioCommand', cb: (e: { command: string }) => void): Promise<{ remove(): void }>;
}

export const hasNativeAudioService = Capacitor.getPlatform() === 'android';
const plugin = hasNativeAudioService ? registerPlugin<AudioServicePlugin>('AudioService') : null;

/** The app has two players (Quran recitation and the Ruqyah playlist) sharing one foreground
 * service / media notification. `owner` says which of them the notification currently belongs
 * to; only the owner may update or stop it, and only the owner receives its commands. */
export type BackgroundAudioOwner = 'quran' | 'ruqyah';
let owner: BackgroundAudioOwner | null = null;

export function ownsBackgroundAudio(who: BackgroundAudioOwner) {
  return owner === who;
}

export function setBackgroundAudioActiveFor(
  who: BackgroundAudioOwner,
  state: 'playing' | 'paused' | 'stopped', title: string, artist: string, canSkip: boolean
) {
  if (state === 'playing') owner = who;
  else if (owner !== who) return; // a paused/stopped report from the other player must not disturb this session
  else if (state === 'stopped') owner = null;
  if (!plugin) return;
  try {
    if (state !== 'stopped') plugin.start({ title, artist, playing: state === 'playing', canSkip }).catch(() => {});
    else plugin.stop().catch(() => {});
  } catch {
    /* plugin not present in this build */
  }
}

const commandHandlers: Partial<Record<BackgroundAudioOwner, (cmd: string) => void>> = {};
let nativeListenerStarted = false;

function ensureNativeListener() {
  if (!plugin || nativeListenerStarted) return;
  nativeListenerStarted = true;
  plugin
    .addListener('audioCommand', (e) => {
      const cb = owner ? commandHandlers[owner] : undefined;
      if (cb) cb(e.command);
    })
    .catch(() => { nativeListenerStarted = false; });
}

/** Subscribe a player to commands from the Android media notification. Commands go to
 * whichever player currently owns the session. Returns an unsubscribe. */
export function onNativeAudioCommandFor(who: BackgroundAudioOwner, cb: (cmd: string) => void): () => void {
  if (!plugin) return () => {};
  ensureNativeListener();
  commandHandlers[who] = cb;
  return () => {
    if (commandHandlers[who] === cb) delete commandHandlers[who];
  };
}
