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

export function setBackgroundAudioActive(
  state: 'playing' | 'paused' | 'stopped', title: string, artist: string, canSkip: boolean
) {
  if (!plugin) return;
  try {
    if (state !== 'stopped') plugin.start({ title, artist, playing: state === 'playing', canSkip }).catch(() => {});
    else plugin.stop().catch(() => {});
  } catch {
    /* plugin not present in this build */
  }
}

/** Subscribe to commands from the Android media session. Returns an unsubscribe. */
export function onNativeAudioCommand(cb: (cmd: string) => void): () => void {
  if (!plugin) return () => {};
  let sub: { remove(): void } | null = null;
  let cancelled = false;
  plugin
    .addListener('audioCommand', (e) => cb(e.command))
    .then((s) => {
      if (cancelled) s.remove();
      else sub = s;
    })
    .catch(() => {});
  return () => {
    cancelled = true;
    sub?.remove();
  };
}
