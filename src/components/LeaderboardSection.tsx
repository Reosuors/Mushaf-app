import React, { useEffect, useRef, useState } from 'react';
import { Trophy, Medal, RefreshCw, Loader2, Camera, Crown, WifiOff } from 'lucide-react';
import { loadReadingProgress, calculateTotalReadAyahsCount } from '../utils/readingProgress';
import { toArabicDigits } from '../utils/quranText';
import { DEPLOYED_LEADERBOARD_URL } from '../data/leaderboardEndpoint';

const BOARD_API = (import.meta.env.DEV ? import.meta.env.VITE_LEADERBOARD_URL || DEPLOYED_LEADERBOARD_URL : DEPLOYED_LEADERBOARD_URL).trim();
const OWNER_KEY = 'mushaf_board_owner_v2';
const FORM_KEY = 'mushaf_board_form_v1';
const LOCAL_KEY = 'mushaf_board_local_v1';

interface Entry {
  name: string;
  photo: string | null;
  khatmas: number;
  ayahs: number;
  mine?: boolean;
}

function ownerToken(create = false): string | null {
  const existing = localStorage.getItem(OWNER_KEY);
  if (existing && /^[a-f0-9]{64}$/.test(existing)) return existing;
  if (!create) return null;
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
  localStorage.setItem(OWNER_KEY, token);
  return token;
}

function loadForm(): { name: string; photo: string | null } {
  try {
    const v = JSON.parse(localStorage.getItem(FORM_KEY) || localStorage.getItem(LOCAL_KEY) || '{}');
    return { name: typeof v.name === 'string' ? v.name : '', photo: typeof v.photo === 'string' && v.photo.startsWith('data:image/jpeg;base64,') ? v.photo : null };
  } catch {
    return { name: '', photo: null };
  }
}

async function boardRequest(method = 'GET', body?: Entry) {
  const token = ownerToken(method === 'POST');
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(BOARD_API, { method, headers, credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000), body: body ? JSON.stringify({ ...body, consent: true }) : undefined });
  const result = await response.json();
  if (!response.ok || !result?.ok) throw new Error(result?.error || 'unavailable');
  return result;
}

/** Downscale a picked image to a small square JPEG (kept tiny so the shared store stays light). */
function fileToThumb(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(img.src);
      const size = 128;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d');
      if (!ctx) return reject(new Error('no canvas'));
      const side = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      const photo = c.toDataURL('image/jpeg', 0.72);
      if (photo.length > 24_000) return reject(new Error('large image'));
      resolve(photo);
    };
    img.onerror = () => { URL.revokeObjectURL(img.src); reject(new Error('bad image')); };
    img.src = URL.createObjectURL(file);
  });
}

const MedalIcon: React.FC<{ rank: number }> = ({ rank }) => {
  if (rank === 1) return <Crown className="w-4 h-4 text-[var(--gold2)]" />;
  if (rank <= 3) return <Medal className={`w-4 h-4 ${rank === 2 ? 'text-[var(--text)]' : 'text-[#CD7F32]'}`} />;
  return null;
};

export const LeaderboardSection: React.FC<{ lang: string }> = ({ lang }) => {
  const isRtl = lang === 'ar' || lang === 'ur' || lang === 'fa';
  const num = (n: number) => (isRtl ? toArabicDigits(n) : String(n));
  const [entries, setEntries] = useState<Entry[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'off' | 'error'>('loading');
  const [form, setForm] = useState(loadForm);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [consent, setConsent] = useState(false);
  const [published, setPublished] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const progress = loadReadingProgress();
  const myKhatmas = progress.khatmaCount || 0;
  const myAyahs = calculateTotalReadAyahsCount(progress);

  const saveLocal = () => {
    try {
      localStorage.setItem(FORM_KEY, JSON.stringify(form));
      setSavedMsg(isRtl ? 'محفوظ على جهازك فقط. ما اننشر شي.' : 'Saved on this device only. Nothing was published.');
    } catch { setSavedMsg(isRtl ? 'ما قدرنا نحفظ على جهازك.' : 'Could not save on this device.'); }
  };

  const load = async () => {
    if (!BOARD_API) { setState('off'); return; }
    setState('loading');
    try {
      const result = await boardRequest();
      if (!Array.isArray(result.entries)) throw new Error('unavailable');
      setEntries(result.entries);
      setPublished(result.published === true);
      setState('ready');
    } catch { setState('error'); }
  };

  useEffect(() => { void load(); }, []);

  const pickPhoto = async (f: File | undefined) => {
    if (!f) return;
    try {
      if (f.size > 10_000_000) throw new Error('large image');
      const photo = await fileToThumb(f);
      setForm(v => ({ ...v, photo }));
      setConsent(false);
    } catch { setSavedMsg(isRtl ? 'اختار صورة أصغر أو جرّب صورة ثانية.' : 'Pick a smaller image or try another photo.'); }
  };

  const submit = async () => {
    if (saving || state !== 'ready' || !consent || form.name.trim().length < 2) return;
    setSaving(true);
    setSavedMsg('');
    try {
      const result = await boardRequest('POST', { name: form.name.trim(), photo: form.photo, khatmas: myKhatmas, ayahs: myAyahs });
      setEntries(result.entries);
      setPublished(result.published === true);
      setConsent(false);
      try { localStorage.setItem(FORM_KEY, JSON.stringify(form)); } catch {}
      setSavedMsg(isRtl ? 'اننشرت بطاقتك باللوحة المشتركة.' : 'Your card is on the shared leaderboard.');
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      if (code === 'invalid') setSavedMsg(isRtl ? 'استخدم اسم عرض من حرفين على الأقل بدون رموز أو روابط.' : 'Use a display name of at least two characters, without symbols or links.');
      else {
        setSavedMsg(isRtl ? 'ما قدرنا نأكد النشر. حدّث اللوحة قبل ما تجرّب مرة ثانية.' : 'Could not confirm publication. Refresh the board before retrying.');
        await load();
      }
    } finally { setSaving(false); }
  };

  const remove = async () => {
    if (saving || !published) return;
    setSaving(true);
    try {
      await boardRequest('DELETE');
      setConsent(false);
      setPublished(false);
      setEntries(v => v.filter(entry => !entry.mine));
      setSavedMsg(isRtl ? 'انشالت بطاقتك من اللوحة المشتركة.' : 'Your card was removed from the shared board.');
      await load();
    } catch { setSavedMsg(isRtl ? 'ما قدرنا نأكد الحذف. حدّث اللوحة وحاول مرة ثانية.' : 'Could not confirm removal. Refresh the board and retry.'); }
    finally { setSaving(false); }
  };

  return (
    <div className="max-w-2xl mx-auto p-3 sm:p-5 pb-28 flex flex-col gap-3 animate-fade-in" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="bg-[var(--bg2)]/80 backdrop-blur-xl border border-[var(--gold)]/25 rounded-2xl p-4 relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(70% 90% at 50% 0%, color-mix(in srgb, var(--gold) 12%, transparent), transparent 70%)' }} />
        <h2 className="text-lg font-bold text-[var(--gold2)] font-amiri relative flex items-center gap-2">
          <Trophy className="w-5 h-5" /> {isRtl ? 'لوحة الختمات' : 'Khatma leaderboard'}
        </h2>
        <p className="text-[0.78rem] text-[var(--text2)] mt-1 leading-relaxed relative">
          {isRtl
            ? 'لائحة الختمات المشتركة. الأرقام من جهاز صاحب البطاقة، وما منتحقق منها بشكل مستقل.'
            : 'Community khatmas. Reading counts come from each person’s device and aren’t independently verified.'}
        </p>
      </div>

      {/* Register / update my card */}
      <div className="bg-[var(--bg2)]/70 backdrop-blur-lg border border-[var(--border2)] rounded-2xl p-4">
        <h3 className="text-sm font-bold text-[var(--gold)] mb-2">{isRtl ? 'سجّل اسمي' : 'Register my name'}</h3>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-16 h-16 rounded-2xl border-2 border-dashed border-[var(--gold)]/40 bg-[var(--bg3)] flex items-center justify-center overflow-hidden shrink-0 cursor-pointer hover:border-[var(--gold)]/70 transition-all"
            aria-label={isRtl ? 'اختر صورة' : 'Pick a photo'}
          >
            {form.photo ? (
              <img src={form.photo} alt="" className="w-full h-full object-cover" />
            ) : (
              <Camera className="w-6 h-6 text-[var(--gold)]/70" />
            )}
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pickPhoto(e.target.files?.[0])} />
          <input
            value={form.name}
            onChange={(e) => {
              const name = e.target.value;
              setForm(v => ({ ...v, name }));
              setConsent(false);
            }}
            maxLength={40}
            aria-label={isRtl ? 'اسم العرض' : 'Display name'}
            placeholder={isRtl ? 'اسم عرض أو لقب' : 'Display name or nickname'}
            className="flex-1 bg-[var(--bg3)] border border-[var(--border2)] rounded-xl px-3 py-2.5 text-sm text-[var(--text)] focus:outline-none focus:border-[var(--gold)]/60"
          />
        </div>
        <div className="flex items-center justify-between mt-3 gap-2 flex-wrap">
          <p className="text-[0.72rem] text-[var(--text3)]">
            {isRtl ? `ختماتك: ${num(myKhatmas)} · آيات مقروءة: ${num(myAyahs)}` : `Your khatmas: ${myKhatmas} · Ayahs read: ${myAyahs}`}
          </p>
        </div>
        {form.photo && <button type="button" className="text-xs text-[var(--gold2)] py-2" onClick={() => { setForm(v => ({ ...v, photo: null })); setConsent(false); }}>{isRtl ? 'إزالة الصورة' : 'Remove photo'}</button>}
        <label className="flex items-start gap-2 py-2 text-xs text-[var(--text2)] leading-relaxed">
          <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} disabled={state !== 'ready' || saving} />
          {isRtl ? 'بوافق يننشر اسم العرض والصورة (إن وُجدت) وعدد الختمات والآيات بلوحة مفتوحة للجميع.' : 'I agree that anyone can see my display name, optional photo, and reading counts on the shared board.'}
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={saveLocal} disabled={saving} className="rounded-xl border border-[var(--border2)] px-3 py-2 text-xs font-bold">{isRtl ? 'حفظ على الجهاز' : 'Save on this device'}</button>
          <button type="button" onClick={submit} disabled={saving || !consent || form.name.trim().length < 2 || state !== 'ready'} className="rounded-xl bg-[var(--gold)] text-black px-3 py-2 text-xs font-bold disabled:opacity-40">{isRtl ? 'نشر باللوحة' : 'Publish to the board'}</button>
          {published && <button type="button" onClick={remove} disabled={saving} className="rounded-xl border border-[var(--border2)] px-3 py-2 text-xs">{isRtl ? 'إزالة بطاقتي من اللوحة' : 'Remove my public card'}</button>}
        </div>
        {savedMsg && <p role="status" className="text-xs text-[var(--text2)] mt-2">{savedMsg}</p>}
      </div>

      {/* Board */}
      {state === 'loading' && (
        <div className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--text3)]">
          <Loader2 className="w-4 h-4 animate-spin" /> {isRtl ? 'جاري التحميل…' : 'Loading…'}
        </div>
      )}
      {state === 'off' && (
        <div className="bg-[var(--bg2)] border border-dashed border-[var(--gold)]/50 rounded-2xl p-5 text-center" data-testid="board-off">
          <WifiOff className="w-7 h-7 mx-auto text-[var(--gold)] mb-1" />
          <p className="text-[0.78rem] text-[var(--text2)]">
            {isRtl ? 'اللوحة المشتركة مو متاحة بهالنسخة. فيك تحفظ بطاقتك على جهازك بدون نشر.' : 'The shared board is unavailable in this build. You can save your card here without publishing.'}
          </p>
        </div>
      )}
      {state === 'error' && (
        <div className="bg-[var(--bg2)] border border-[var(--border2)] rounded-2xl p-5 text-center">
          <p className="text-[0.78rem] text-[var(--text2)] mb-2">{isRtl ? 'ما قدرت أجيب اللوحة، تأكد من الإنترنت.' : 'Could not load the board. Check your connection.'}</p>
          <button type="button" onClick={load} className="px-4 py-1.5 rounded-xl bg-[var(--gold)] text-black text-xs font-bold cursor-pointer">
            {isRtl ? 'إعادة المحاولة' : 'Retry'}
          </button>
        </div>
      )}
      {(state === 'ready') && entries.length === 0 && (
        <p className="text-center text-[0.8rem] text-[var(--text3)] py-6">{isRtl ? 'لسا ما حدا سجّل — كون أول واحد! 🌟' : 'Nobody registered yet — be the first! 🌟'}</p>
      )}
      {(state === 'ready') &&
        entries.map((e, i) => {
          const rank = i + 1;
          return (
            <div
              key={e.name + i}
              className={`flex items-center gap-3 rounded-2xl border p-3 backdrop-blur-lg transition-all ${
                rank === 1
                  ? 'bg-gradient-to-l from-[var(--gold)]/18 to-[var(--bg2)]/80 border-[var(--gold)]/50'
                  : 'bg-[var(--bg2)]/70 border-[var(--border2)]'
              }`}
            >
              <div className="w-8 text-center shrink-0 flex flex-col items-center">
                <span className={`text-sm font-bold ${rank <= 3 ? 'text-[var(--gold2)]' : 'text-[var(--text3)]'}`}>{num(rank)}</span>
                <MedalIcon rank={rank} />
              </div>
              {e.photo ? (
                <img src={e.photo} alt="" className="w-11 h-11 rounded-xl object-cover border border-[var(--border2)] shrink-0" loading="lazy" />
              ) : (
                <div className="w-11 h-11 rounded-xl bg-[var(--bg3)] border border-[var(--border2)] flex items-center justify-center text-[var(--gold)]/60 font-amiri text-lg shrink-0">
                  {e.name.trim().charAt(0)}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-[var(--text)] truncate">{e.name}</p>
                <p className="text-[0.68rem] text-[var(--text3)]">
                  {isRtl ? `${num(e.ayahs)} آية مقروءة` : `${e.ayahs} ayahs read`}
                </p>
              </div>
              <div className="text-center shrink-0 px-2">
                <p className="text-base font-bold text-[var(--gold2)]">{num(e.khatmas)}</p>
                <p className="text-[0.62rem] text-[var(--text3)]">{isRtl ? 'ختمة' : 'khatma'}</p>
              </div>
            </div>
          );
        })}
      {(state === 'ready') && (
        <button
          type="button"
          onClick={load}
          className="self-center flex items-center gap-1.5 text-[0.72rem] text-[var(--text3)] hover:text-[var(--gold2)] transition-colors cursor-pointer mt-1"
        >
          <RefreshCw className="w-3.5 h-3.5" /> {isRtl ? 'تحديث' : 'Refresh'}
        </button>
      )}
    </div>
  );
};
