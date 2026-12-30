import { useFeaturePaused } from '../utils/featureStatus';
import React, { useEffect, useRef, useState } from 'react';
import { Trophy, Medal, RefreshCw, Loader2, Camera, Crown, WifiOff, Share2, Download } from 'lucide-react';
import { loadReadingProgress, calculateTotalReadAyahsCount } from '../utils/readingProgress';
import { toArabicDigits } from '../utils/quranText';
import { DEPLOYED_LEADERBOARD_URL } from '../data/leaderboardEndpoint';
import khatCrown from '../assets/khat/crown.png';
import khatTrophy from '../assets/khat/trophy.png';
import khatPed1 from '../assets/khat/ped1.png';
import khatPed2 from '../assets/khat/ped2.png';
import khatPed3 from '../assets/khat/ped3.png';
import khatMedal1 from '../assets/khat/medal1.png';
import khatMedal2 from '../assets/khat/medal2.png';
import khatMedal3 from '../assets/khat/medal3.png';
const KHAT_PED = [khatPed1, khatPed2, khatPed3];
const KHAT_MEDAL = [khatMedal1, khatMedal2, khatMedal3];

const fixtureBuild = import.meta.env.MODE === 'moderation-stage';
const BOARD_API = (fixtureBuild ? import.meta.env.VITE_LEADERBOARD_URL || ''
  : import.meta.env.DEV ? import.meta.env.VITE_LEADERBOARD_URL || DEPLOYED_LEADERBOARD_URL : DEPLOYED_LEADERBOARD_URL).trim();
const OWNER_KEY = 'mushaf_board_owner_v2';
const FORM_KEY = 'mushaf_board_form_v1';
const LOCAL_KEY = 'mushaf_board_local_v1';
const BLOCKED_KEY = 'mushaf_board_blocked_v1';
const TERMS_VERSION = 1;
const VALID_ID = /^[0-9a-f]{32}$/;
const FLAG_REASONS = [
  ['abuse', 'مضايقة أو كراهية', 'Harassment or hate'], ['sexual', 'محتوى جنسي أو غير لائق', 'Sexual or explicit content'],
  ['impersonation', 'انتحال', 'Impersonation'], ['privacy', 'انتهاك الخصوصية', 'Privacy violation'],
  ['spam', 'احتيال أو محتوى مزعج', 'Scam or spam'], ['other', 'سبب آخر', 'Other'],
] as const;
function readBlocked(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(BLOCKED_KEY) || '[]');
    return Array.isArray(value) ? value.filter((id: unknown): id is string => typeof id === 'string' && VALID_ID.test(id)).slice(0, 2000) : [];
  } catch { return []; }
}

interface Entry {
  name: string;
  photo: string | null;
  khatmas: number;
  ayahs: number;
  mine?: boolean;
  id?: string;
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

async function boardRequest(method = 'GET', body?: Entry, termsVersion?: number) {
  const token = ownerToken(method === 'POST');
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(BOARD_API, { method, headers, credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000), body: body ? JSON.stringify({ ...body, consent: true, termsVersion }) : undefined });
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
  const [showAll, setShowAll] = useState(false);
  const postingPaused=useFeaturePaused('board_publishing');
  const [moderated, setModerated] = useState(false);
  const [terms, setTerms] = useState<number | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [submission, setSubmission] = useState('none');
  const [blocked, setBlocked] = useState<string[]>(readBlocked);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [flag, setFlag] = useState<{ id: string; name: string } | null>(null);
  const [flagKind, setFlagKind] = useState<'entry'|'profile'>('entry');
  const [flagReason, setFlagReason] = useState('abuse');
  const [flagNote, setFlagNote] = useState('');
  const [flagBusy, setFlagBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const flagRef = useRef<HTMLElement | null>(null);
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
      setModerated(result.moderation === true);
      setTerms(typeof result.termsVersion === 'number' ? result.termsVersion : null);
      setSubmission(typeof result.submission === 'string' ? result.submission : 'none');
      setState('ready');
    } catch { setState('error'); }
  };

  useEffect(() => { void load(); }, []);
  useEffect(() => { if (flag && flagRef.current) { flagRef.current.scrollIntoView({ block: 'nearest' }); flagRef.current.querySelector('select')?.focus({ preventScroll: true }); } }, [flag]);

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
    if (saving || postingPaused || state !== 'ready' || !consent || form.name.trim().length < 2 || submission === 'banned' || (moderated && (!termsAccepted || terms !== TERMS_VERSION))) return;
    setSaving(true);
    setSavedMsg('');
    try {
      const result = await boardRequest('POST', { name: form.name.trim(), photo: form.photo, khatmas: myKhatmas, ayahs: myAyahs }, moderated ? TERMS_VERSION : undefined);
      setEntries(result.entries);
      setPublished(result.published === true);
      setSubmission(result.submission || 'visible');
      setConsent(false);
      try { localStorage.setItem(FORM_KEY, JSON.stringify(form)); } catch {}
      setSavedMsg(result.submission === 'pending' ? (isRtl ? 'وصلت البطاقة للمراجعة، وما رح تظهر للناس قبل الموافقة.' : 'Your card was submitted for review. It is not visible yet.') : (isRtl ? 'اننشرت بطاقتك باللوحة المشتركة.' : 'Your card is on the shared leaderboard.'));
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      if (code==='paused') setSavedMsg(isRtl ? 'النشر متوقف مؤقتاً؛ يمكنك حفظ البطاقة على جهازك.' : 'Publishing is paused; you can save your card on your device.');
      else if (code === 'banned' || code === 'terms_required') {
        setSavedMsg(isRtl ? 'النشر غير متاح. حدّث اللوحة وتأكد من شروط النشر.' : 'Publishing is unavailable. Refresh the board and check the publishing terms.');
        await load();
      } else if (code === 'invalid') setSavedMsg(isRtl ? 'استخدم اسم عرض من حرفين على الأقل بدون رموز أو روابط.' : 'Use a display name of at least two characters, without symbols or links.');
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
      setSubmission('none');
      setEntries(v => v.filter(entry => !entry.mine));
      setSavedMsg(isRtl ? 'انشالت بطاقتك من اللوحة المشتركة.' : 'Your card was removed from the shared board.');
      await load();
    } catch { setSavedMsg(isRtl ? 'ما قدرنا نأكد الحذف. حدّث اللوحة وحاول مرة ثانية.' : 'Could not confirm removal. Refresh the board and retry.'); }
    finally { setSaving(false); }
  };

  const filteredEntries = entries
    .filter(e => !e.id || !blocked.includes(e.id))
    .slice()
    .sort((a, b) => (b.khatmas - a.khatmas) || (b.ayahs - a.ayahs));
  const updateBlock = (id: string, shouldBlock: boolean) => {
    if (!VALID_ID.test(id)) return;
    const next = shouldBlock ? [...new Set([...blocked, id])].slice(-2000) : blocked.filter(x => x !== id);
    setBlocked(next);
    try { localStorage.setItem(BLOCKED_KEY, JSON.stringify(next)); } catch { /* still hide for this session */ }
    setFlagNote(shouldBlock ? (isRtl ? 'تم حظر الناشر على هالجهاز.' : 'Publisher blocked on this device.') : (isRtl ? 'انفك الحظر على هالجهاز.' : 'Publisher unblocked on this device.'));
  };
  const sendFlag = async () => {
    if (!flag || flagBusy) return;
    const token = ownerToken(true);
    if (!token) return;
    setFlagBusy(true);
    try {
      const response = await fetch(BOARD_API + '/flag', {method:'POST',headers:{Authorization: 'Bearer ' + token,'Content-Type':'application/json'},
        body:JSON.stringify({id:flag.id,kind:flagKind,reason:flagReason}),credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)});
      const result = await response.json();
      if (!response.ok || !result?.reported) throw new Error('not_reported');
      setFlag(null);
      setFlagNote(isRtl ? 'وصل البلاغ للمراجعة. إذا بدك، فيك تحظر الناشر كمان.' : 'Report received for review. You can also block this publisher.');
    } catch { setFlagNote(isRtl ? 'ما قدرنا نأكد وصول البلاغ. جرّب مرة ثانية.' : 'Could not confirm the report. Try again.'); }
    finally { setFlagBusy(false); }
  };

  const myRank = filteredEntries.findIndex(e => e.mine) + 1;
  const visible = showAll ? filteredEntries : filteredEntries.slice(0, 5);

  return (
    <div className="max-w-2xl mx-auto p-3 sm:p-5 pb-28 flex flex-col gap-3 animate-fade-in khat-wrap" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="khat-head">
        <span className="khat-head-badge"><img src={khatTrophy} alt="" /></span>
        <div className="khat-head-text">
          <h2 className="khat-title">{isRtl ? 'لوحة الختمات' : 'Khatma leaderboard'}</h2>
          <p className="khat-sub">
            {isRtl
              ? 'لائحة الختمات المشتركة. الأرقام من جهاز صاحب البطاقة، وما منتحقق منها بشكل مستقل.'
              : 'Community khatmas. Reading counts come from each person’s device and aren’t independently verified.'}
          </p>
        </div>
      {state === 'ready' && filteredEntries.length > 0 && (
        <div className="khat-podium" dir="ltr">
          {[2, 1, 3].map((pos) => {
            const e = filteredEntries[pos - 1];
            if (!e) return <div key={pos} className="khat-pod khat-pod-empty" />;
            return (
              <div key={pos} className={`khat-pod khat-pod-${pos}`}>
                {pos === 1 && <img className="khat-crown" src={khatCrown} alt="" />}
                <div className={`khat-ava khat-ava-${pos}`}>
                  {e.photo ? <img src={e.photo} alt="" /> : <span>{e.name.trim().charAt(0)}</span>}
                </div>
                <p className="khat-pod-name">
                  <span>{e.name}</span>
                  <img className={`khat-pod-medal khat-pod-medal-${pos}`} src={KHAT_MEDAL[pos - 1]} alt="" />
                </p>
                <p className="khat-pod-meta">{num(e.khatmas)} {isRtl ? 'ختمة' : 'khatmas'}</p>
                <p className="khat-pod-meta khat-pod-ayah">{num(e.ayahs)} {isRtl ? 'آية مقروءة' : 'ayahs'}</p>
                <img className={`khat-base khat-base-${pos}`} src={KHAT_PED[pos - 1]} alt="" />
              </div>
            );
          })}
        </div>
      )}
      </div>

      <div className="khat-rank">
        <div className="khat-rank-ava">
          {form.photo ? <img src={form.photo} alt="" /> : <span className="khat-rank-ph" />}
          <button type="button" className="khat-rank-cam" onClick={() => fileRef.current?.click()} aria-label={isRtl ? 'اختر صورة' : 'Pick a photo'}>
            <Camera className="w-3 h-3" />
          </button>
        </div>
        <div className="khat-rank-main">
          <span className="khat-rank-label">{isRtl ? 'ترتيبك' : 'Your rank'}</span>
          <p className="khat-rank-name">{form.name.trim() || (isRtl ? 'اسمك هنا' : 'Your name here')}</p>
          <p className="khat-rank-meta">{num(myKhatmas)} {isRtl ? 'ختمة' : 'khatmas'} • {num(myAyahs)} {isRtl ? 'آية مقروءة' : 'ayahs read'}</p>
        </div>
        <div className="khat-rank-side">
          <span className="khat-rank-num">{myRank > 0 ? num(myRank) : '—'}</span>
          <span className="khat-rank-cap">{isRtl ? 'ترتيب الحالي' : 'current'}</span>
        </div>
      </div>

      <div className="khat-form">
        <div className="khat-form-head">
          <h3 className="khat-form-title">{isRtl ? 'سجل اسمي' : 'Register my name'}</h3>
          <span className="khat-spark">✦</span>
        </div>
        <div className="khat-form-row">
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
            className="khat-input"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="khat-cam"
            aria-label={isRtl ? 'اختر صورة' : 'Pick a photo'}
          >
            {form.photo ? <img src={form.photo} alt="" /> : <Camera className="w-5 h-5" />}
            <span className="khat-cam-plus">+</span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pickPhoto(e.target.files?.[0])} />
        </div>
        <div className="khat-stats">
          <span>{isRtl ? 'آيات مقروءة' : 'Ayahs read'}: <b>{num(myAyahs)}</b></span>
          <i className="khat-stats-sep" />
          <span>{isRtl ? 'ختماتك' : 'Your khatmas'}: <b>{num(myKhatmas)}</b></span>
        </div>
        {form.photo && <button type="button" className="khat-remove-photo" onClick={() => { setForm(v => ({ ...v, photo: null })); setConsent(false); }}>{isRtl ? 'إزالة الصورة' : 'Remove photo'}</button>}
        {moderated && <div className="space-y-2 my-3 p-3 rounded-xl border border-[var(--border2)]">
          <details><summary className="cursor-pointer font-semibold text-xs text-[var(--gold2)]">{isRtl ? 'شروط لوحة الختمات' : 'Leaderboard rules'}</summary>
            <p className="mt-2 text-xs text-[var(--text2)] leading-relaxed">{isRtl ? 'انشر باسم وصورة مسموح لك تستخدمهم. ممنوع الإساءة، الكراهية، الصور الجنسية أو العنيفة، انتحال الآخرين، كشف معلوماتهم الخاصة، الاحتيال أو الإزعاج. يراجع المشرف البطاقات وقد يشيل المحتوى أو يمنع النشر. فيك تبلّغ عن أي بطاقة وتحظر صاحبها على جهازك، أو تشيل بطاقتك أنت. الأرقام ما بنتحقق منها بشكل مستقل.' : 'Use a display name and photo you have permission to share. Harassment, hate, sexual or graphic content, impersonation, sharing private information, scams and spam are prohibited. Cards are reviewed; the moderator can remove content or prevent publishing. You can report any card, block its publisher on this device, or remove your own card. Reading counts are self-reported.'}</p>
          </details>
          <label className="flex gap-2 text-xs text-[var(--text2)]"><input type="checkbox" checked={termsAccepted} onChange={event=>setTermsAccepted(event.target.checked)} disabled={terms!==TERMS_VERSION || saving}/>{isRtl ? 'قرأت شروط اللوحة وبوافق عليها.' : 'I have read and agree to the leaderboard rules.'}</label>
          {terms!==TERMS_VERSION && <p className="text-xs text-[var(--text2)]">{isRtl ? 'حدّث التطبيق لقراءة أحدث شروط النشر.' : 'Update the app to read the latest rules before publishing.'}</p>}
        </div>}
        {postingPaused && <p className="text-xs text-[var(--text2)]">{isRtl ? 'نشر البطاقات متوقف مؤقتاً؛ القراءة والحفظ المحلي ما زالا متاحين.' : 'Posting cards is paused. Reading and local drafts remain available.'}</p>}
        {submission === 'pending' && <p className="text-xs text-[var(--gold2)]">{isRtl ? 'بطاقتك قيد المراجعة ومش ظاهرة للناس بعد.' : 'Your card is under review and not visible to others yet.'}</p>}
        {submission === 'banned' && <p className="text-xs text-[var(--text2)]">{isRtl ? 'النشر غير متاح لهالجهاز. فيك تتواصل مع الدعم من التطبيق.' : 'Publishing is disabled for this device. You can contact support in the app.'}</p>}
        <label className="flex items-start gap-2 py-2 text-xs text-[var(--text2)] leading-relaxed">
          <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} disabled={state !== 'ready' || saving} />
          {isRtl ? 'بوافق يننشر اسم العرض والصورة (إن وُجدت) وعدد الختمات والآيات بلوحة مفتوحة للجميع.' : 'I agree that anyone can see my display name, optional photo, and reading counts on the shared board.'}
        </label>
        <div className="khat-btns">
          <button type="button" onClick={submit} disabled={saving || postingPaused || !consent || form.name.trim().length < 2 || state !== 'ready' || submission === 'banned' || (moderated && (!termsAccepted || terms !== TERMS_VERSION))} className="khat-btn khat-btn-gold"><Share2 className="w-3.5 h-3.5" />{isRtl ? 'نشر باللوحة' : 'Publish to the board'}</button>
          <button type="button" onClick={saveLocal} disabled={saving} className="khat-btn khat-btn-ghost"><Download className="w-3.5 h-3.5" />{isRtl ? 'حفظ على الجهاز' : 'Save on this device'}</button>
          {published && <button type="button" onClick={remove} disabled={saving} className="khat-btn khat-btn-ghost">{isRtl ? 'إزالة بطاقتي من اللوحة' : 'Remove my public card'}</button>}
        </div>
        {savedMsg && <p role="status" className="text-xs text-[var(--text2)] mt-2">{savedMsg}</p>}
      </div>

      {moderated && <div className="text-xs space-y-2" aria-live="polite">
        {flagNote && <p className="text-[var(--text2)]" role="status">{flagNote}</p>}
        {blocked.length > 0 && <div className="bg-[var(--bg2)] border border-[var(--border2)] rounded-xl px-3 py-2">
          <button type="button" className="text-[var(--gold2)]" aria-expanded={blockedOpen} onClick={()=>setBlockedOpen(v=>!v)}>{isRtl ? `الناشرين المحظورين (${num(blocked.length)})` : `Blocked publishers (${blocked.length})`}</button>
          {blockedOpen && <ul className="mt-2 space-y-2">{blocked.map(id=><li key={id} className="flex items-center justify-between"><span>{entries.find(e=>e.id===id)?.name || `#${id.slice(0,8)}`}</span><button type="button" onClick={()=>updateBlock(id,false)} className="underline">{isRtl ? 'فك الحظر' : 'Unblock'}</button></li>)}</ul>}
        </div>}
      </div>}
      {moderated && flag && <section ref={flagRef} className="bg-[var(--bg2)] border border-[var(--gold)]/40 rounded-xl p-3 space-y-2" aria-label={isRtl?'الإبلاغ عن بطاقة':'Report card'}>
        <h3 className="text-sm text-[var(--gold2)]">{isRtl ? 'الإبلاغ عن: ' : 'Report: '}{flag.name}</h3>
        <label className="flex justify-between items-center gap-2 text-xs">{isRtl ? 'الإبلاغ عن' : 'Report'}<select className="max-w-[65%] bg-[var(--bg3)] border rounded px-2 py-1" value={flagKind} onChange={e=>setFlagKind(e.target.value==='profile'?'profile':'entry')}><option value="entry">{isRtl ? 'البطاقة' : 'Card'}</option><option value="profile">{isRtl ? 'الناشر' : 'Publisher'}</option></select></label>
        <label className="flex justify-between items-center gap-2 text-xs">{isRtl ? 'السبب' : 'Reason'}<select className="max-w-[65%] bg-[var(--bg3)] border rounded px-2 py-1" value={flagReason} onChange={e=>setFlagReason(e.target.value)}>{FLAG_REASONS.map(([id,ar,en])=><option key={id} value={id}>{isRtl?ar:en}</option>)}</select></label>
        <div className="flex gap-3 text-xs"><button disabled={flagBusy} type="button" onClick={sendFlag} className="bg-[var(--gold)] text-black rounded-md px-3 py-2 font-semibold">{isRtl ? 'إرسال البلاغ' : 'Send report'}</button><button disabled={flagBusy} type="button" onClick={()=>setFlag(null)}>{isRtl ? 'إلغاء' : 'Cancel'}</button></div>
      </section>}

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
      {(state === 'ready') && filteredEntries.length === 0 && (
        <p className="text-center text-[0.8rem] text-[var(--text3)] py-6">{isRtl ? 'لسا ما حدا سجّل — كون أول واحد! 🌟' : 'Nobody registered yet — be the first! 🌟'}</p>
      )}
      {(state === 'ready') && filteredEntries.length > 0 && (
        <div className="khat-list">
          {filteredEntries.length > 5 && !showAll && (
            <button type="button" className="khat-more" onClick={() => setShowAll(true)}>
              <RefreshCw className="w-3.5 h-3.5" /> {isRtl ? 'المزيد' : 'More'}
            </button>
          )}
          <div className="khat-list-head">
            <span className="khat-list-title">{isRtl ? 'الترتيب' : 'Ranking'}</span>
            <button type="button" onClick={load} className="khat-list-refresh"><RefreshCw className="w-3.5 h-3.5" /> {isRtl ? 'تحديث' : 'Refresh'}</button>
          </div>
          {visible.map((e, i) => {
            const rank = i + 1;
            return (
              <div key={e.id || e.name + i} className={`khat-row ${rank <= 3 ? 'khat-row-top' : ''}`}>
                <div className={`khat-row-ava khat-row-ava-${rank <= 3 ? rank : 0}`}>
                  {e.photo ? <img src={e.photo} alt="" loading="lazy" /> : <span>{e.name.trim().charAt(0)}</span>}
                </div>
                <p className="khat-row-name">{e.name}</p>
                <p className="khat-row-meta">{num(e.khatmas)} {isRtl ? 'ختمة' : 'k'} • {num(e.ayahs)} {isRtl ? 'آية' : 'a'}</p>
                {rank <= 3
                  ? <img className={`khat-row-shield khat-row-shield-${rank}`} src={KHAT_MEDAL[rank - 1]} alt={num(rank)} />
                  : <div className="khat-row-rank">{num(rank)}</div>}
                {moderated && e.id && VALID_ID.test(e.id) && !e.mine && <div className="khat-row-acts">
                  <button type="button" onClick={()=>{setFlagKind('entry');setFlagReason('abuse');setFlagNote('');setFlag({id:e.id!,name:e.name});}}>{isRtl ? 'إبلاغ' : 'Report'}</button>
                  <button type="button" onClick={()=>updateBlock(e.id!,true)}>{isRtl ? 'حظر الناشر' : 'Block publisher'}</button>
                </div>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
