import { Reciter } from '../types';
import { getAyahAudioCandidates } from './quranAudio';
import { ruqyahAyahList } from '../data/ruqyah';
import { SURAHS } from '../data/surahs';
import { setBackgroundAudioActiveFor, onNativeAudioCommandFor, hasNativeAudioService, ownsBackgroundAudio } from './backgroundAudio';

/** One persistent <audio> element that walks the whole ruqyah verse by verse (everyayah per-ayah files,
 * the user's chosen reciter). Lives at module level so playback survives navigation inside the app. */
export interface RuqyahPlayerState {
  index: number; // position in the playlist
  playing: boolean;
  loading: boolean;
  repeat: boolean;
  sleepEndsAt: number | null; // ms epoch, or -1 = stop at end of ruqyah
  error: string | null;
  reciter: Reciter | null;
}

export const RUQYAH_LIST = ruqyahAyahList();
let state: RuqyahPlayerState = { index: 0, playing: false, loading: false, repeat: false, sleepEndsAt: null, error: null, reciter: null };
const listeners = new Set<() => void>();
let audio: HTMLAudioElement | null = null;
let preload: HTMLAudioElement | null = null;
let candidateIdx = 0;
let endedAll = false;
let wantsPlayback = false;
let sleepTimer: ReturnType<typeof setTimeout> | null = null;

function set(p: Partial<RuqyahPlayerState>) {
  state = { ...state, ...p };
  listeners.forEach((l) => l());
}

/** Publish controls for the current player, without taking them over on pause or stop. */
function syncSession(status: 'playing' | 'paused' | 'stopped') {
  const it = RUQYAH_LIST[state.index];
  const title = `الرقية الشرعية · ${SURAHS[it.surah - 1].ar} ${it.ayah}`;
  const artist = state.reciter?.name || '';
  const wasOwner = ownsBackgroundAudio('ruqyah');
  setBackgroundAudioActiveFor('ruqyah', status, title, artist, true);
  const ms = navigator.mediaSession;
  if (hasNativeAudioService || !ms || (!wasOwner && !ownsBackgroundAudio('ruqyah'))) return;
  try {
    ms.playbackState = status === 'stopped' ? 'none' : status;
    if (typeof MediaMetadata !== 'undefined') {
      ms.metadata = status === 'stopped' ? null : new MediaMetadata({
        title, artist, album: 'مصحف',
        artwork: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      });
    }
  } catch { /* older browsers */ }
  const commands: Partial<Record<MediaSessionAction, () => void>> = {
    play: playRuqyah, pause, nexttrack: () => next(false), previoustrack: prev, stop: stopRuqyah,
  };
  for (const [action, handler] of Object.entries(commands)) {
    try {
      ms.setActionHandler(action as MediaSessionAction, status === 'stopped' ? null : () => {
        if (ownsBackgroundAudio('ruqyah')) handler();
      });
    } catch { /* unsupported action */ }
  }
}

onNativeAudioCommandFor('ruqyah', (cmd) => {
  if (cmd === 'play') playRuqyah();
  else if (cmd === 'pause') pause();
  else if (cmd === 'stop') stopRuqyah();
  else if (cmd === 'next') next(false);
  else if (cmd === 'prev') prev();
});
export function subscribeRuqyah(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }
export function getRuqyahState() { return state; }

function ensureAudio(): HTMLAudioElement {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = 'auto';
  audio.addEventListener('ended', () => { if (wantsPlayback && audio?.ended) next(true); });
  audio.addEventListener('playing', () => {
    if (!wantsPlayback || audio?.paused) return;
    set({ playing: true, loading: false, error: null });
    syncSession('playing');
  });
  audio.addEventListener('waiting', () => { if (wantsPlayback) set({ loading: true }); });
  audio.addEventListener('pause', () => {
    if (audio?.paused && !audio.ended && wantsPlayback) pause();
  });
  audio.addEventListener('error', () => {
    if (!wantsPlayback || !audio?.error) return;
    // try the next candidate URL for this ayah, else skip it
    const item = RUQYAH_LIST[state.index];
    const c = getAyahAudioCandidates(item.surah, item.ayah, state.reciter);
    if (candidateIdx + 1 < c.length) { candidateIdx++; load(state.index); return; }
    if (!navigator.onLine) { pause(); set({ error: 'لا يوجد اتصال بالإنترنت — الاستماع يحتاج نت' }); return; }
    set({ error: 'تعذّر تشغيل آية، تم تخطيها' });
    next(true);
  });
  return audio;
}

function requestPlay(a: HTMLAudioElement) {
  wantsPlayback = true;
  a.play().catch((err) => {
    // A deliberate pause or source change cancels the previous play request.
    if (err?.name === 'AbortError' || a.error || !wantsPlayback) return;
    pause();
  });
}

function load(i: number) {
  if (!RUQYAH_LIST[i]) return;
  endedAll = false;
  const a = ensureAudio();
  const it = RUQYAH_LIST[i];
  const c = getAyahAudioCandidates(it.surah, it.ayah, state.reciter);
  a.src = c[Math.min(candidateIdx, c.length - 1)];
  set({ index: i, loading: true });
  requestPlay(a);
  // Warm the next verse so the gap between ayahs is short.
  const n = RUQYAH_LIST[i + 1];
  if (n) { preload = preload || new Audio(); preload.preload = 'auto'; preload.src = getAyahAudioCandidates(n.surah, n.ayah, state.reciter)[0]; }
}

function claimPlayback() { window.dispatchEvent(new CustomEvent('ruqyah_play')); }

export function setRuqyahReciter(r: Reciter | null) {
  const changed = state.reciter?.id !== r?.id;
  set({ reciter: r });
  if (changed && state.playing) { candidateIdx = 0; load(state.index); }
}

export function playRuqyah(index?: number) {
  if (typeof index === 'number' && !RUQYAH_LIST[index]) return;
  claimPlayback();
  const a = ensureAudio();
  if (typeof index === 'number' || !a.src || endedAll || a.error) {
    candidateIdx = 0;
    load(index ?? state.index);
    return;
  }
  requestPlay(a);
}
export function pause() {
  wantsPlayback = false;
  audio?.pause();
  set({ playing: false, loading: false });
  syncSession('paused');
}
export function toggleRuqyah() { wantsPlayback ? pause() : playRuqyah(); }
export function stopRuqyah() {
  wantsPlayback = false;
  if (audio) { audio.pause(); audio.currentTime = 0; }
  set({ playing: false, loading: false });
  syncSession('stopped');
}
export function next(auto = false) {
  candidateIdx = 0;
  if (state.index + 1 < RUQYAH_LIST.length) { if (!auto) claimPlayback(); load(state.index + 1); return; }
  // end of the ruqyah
  if (state.repeat && state.sleepEndsAt !== -1) { if (!auto) claimPlayback(); load(0); return; }
  if (state.sleepEndsAt === -1) clearSleep();
  stopRuqyah();
  if (auto) set({ index: 0 });
  endedAll = true;
}
export function prev() {
  candidateIdx = 0;
  claimPlayback();
  load(Math.max(0, state.index - 1));
}
export function setRuqyahRepeat(v: boolean) { set({ repeat: v }); }

function clearSleep() { if (sleepTimer) clearTimeout(sleepTimer); sleepTimer = null; set({ sleepEndsAt: null }); }
/** minutes > 0: stop after N minutes; -1: stop at end of ruqyah; 0/null: off */
export function setRuqyahSleep(minutes: number | null) {
  if (sleepTimer) clearTimeout(sleepTimer);
  sleepTimer = null;
  if (!minutes) { set({ sleepEndsAt: null }); return; }
  if (minutes === -1) { set({ sleepEndsAt: -1 }); return; }
  const ends = Date.now() + minutes * 60_000;
  sleepTimer = setTimeout(() => { pause(); set({ sleepEndsAt: null }); }, minutes * 60_000);
  set({ sleepEndsAt: ends });
}
