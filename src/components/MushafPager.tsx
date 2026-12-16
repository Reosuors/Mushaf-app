import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bookmark, BookmarkCheck, BookOpen, ChevronLeft, ChevronRight, List, Minus, Palette, Play, Plus, X } from 'lucide-react';
import { SURAHS } from '../data/surahs';
import { type MushafDesignId } from '../data/mushafDesigns';
import { hapticFeedback } from '../utils/haptics';
import { getMushafPage, MUSHAF_PAGE_COUNT, type MushafPage, type PageReference, type PageVerse } from '../utils/mushafPages';
import { getPage, toArabicDigits } from '../utils/quranText';
import { loadReadingProgress, saveLastReadOnly, toggleBookmark } from '../utils/readingProgress';
import './MushafPager.css';

type Props = {
  surah: number; initialAyah?: number; lang: string; design: MushafDesignId; fontFamily: string;
  activeSurah: number | null; activeAyah: number | null; onBack: () => void; onDesign: () => void;
  onVerses: (reference: PageReference) => void;
  onPlay: (surah: number, ayah: number) => void;
  onTafsir: (surah: number, ayah: number, text: string) => void;
};

const initialFont = () => {
  const saved = Number(localStorage.getItem('quran_font_size') || 25);
  return Number.isFinite(saved) ? Math.max(18, Math.min(46, saved)) : 25;
};

export function MushafPager({ surah, initialAyah, lang, design, fontFamily, activeSurah, activeAyah, onBack, onDesign, onVerses, onPlay, onTafsir }: Props) {
  const arabic = ['ar','ur','fa'].includes(lang);
  const label = (ar: string, en: string) => arabic ? ar : en;
  const digits = (n: number) => arabic ? toArabicDigits(n) : String(n);
  const initialRef = { surah, ayah: initialAyah || 1 };
  const initialPage = getPage(surah, initialRef.ayah);
  const [request, setRequest] = useState({ number: initialPage, direction: 0 });
  const [sheet, setSheet] = useState<MushafPage | null>(null);
  const [oldSheet, setOldSheet] = useState<{ sheet: MushafPage; direction: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [focus, setFocus] = useState<PageReference>(initialRef);
  const [selection, setSelection] = useState<PageVerse | null>(null);
  const [selectedSaved, setSelectedSaved] = useState(false);
  const [size, setSize] = useState(initialFont);
  const [jump, setJump] = useState('');
  const paper = useRef<HTMLDivElement>(null);
  const turnTimer = useRef<number | undefined>(undefined);
  const contact = useRef<{ x: number; y: number; id: number } | null>(null);
  const skipClick = useRef(0);
  const latestSheet = useRef<MushafPage | null>(null);
  const firstLoad = useRef(true);
  const desiredInitial = useRef(initialRef);
  const admittedTurn = useRef(false);

  useEffect(() => {
    desiredInitial.current = { surah, ayah: initialAyah || 1 };
    firstLoad.current = true;
    setFocus(desiredInitial.current);
    setRequest({ number: getPage(surah, initialAyah || 1), direction: 0 });
  }, [surah, initialAyah]);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    getMushafPage(request.number).then(next => {
      if (!alive) return;
      const old = latestSheet.current;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const motion = old && old.number !== next.number && request.direction !== 0 && !reduced;
      if (motion) {
        window.clearTimeout(turnTimer.current);
        setOldSheet({ sheet: old, direction: request.direction });
        turnTimer.current = window.setTimeout(() => {setOldSheet(null); admittedTurn.current = false;}, 390);
      } else {setOldSheet(null); admittedTurn.current = false;}
      const reference = firstLoad.current ? desiredInitial.current : next.start;
      firstLoad.current = false;
      latestSheet.current = next;
      setSheet(next);
      setFocus(reference);
      setSelection(null);
      const info = SURAHS[reference.surah - 1];
      saveLastReadOnly(reference.surah, reference.ayah, info.ar, info.en);
      if (old && old.number !== next.number) paper.current?.closest('main')?.scrollTo({ top: 0, behavior: 'instant' });
    }).catch(() => { if (alive) {setFailed(true); admittedTurn.current = false;} });
    return () => {alive = false;};
  }, [request]);
  useEffect(() => () => window.clearTimeout(turnTimer.current), []);

  const changePage = (n: number) => {
    if (!Number.isInteger(n) || n < 1 || n > MUSHAF_PAGE_COUNT || n === request.number || admittedTurn.current) return;
    admittedTurn.current = true;
    hapticFeedback.navigation();
    setRequest({ number: n, direction: n > request.number ? 1 : -1 });
  };
  const chooseVerse = (v: PageVerse) => {
    setFocus(v); setSelection(v);
    const info = SURAHS[v.surah - 1];
    saveLastReadOnly(v.surah, v.ayah, info.ar, info.en);
    setSelectedSaved(loadReadingProgress().bookmarks.some(b => b.surahNumber === v.surah && b.ayahNumber === v.ayah));
  };
  const changeFont = (by: number) => setSize(previous => {
    const next = Math.max(18, Math.min(46, previous + by));
    localStorage.setItem('quran_font_size', String(next));
    return next;
  });
  const jumpTo = (e: React.FormEvent) => {
    e.preventDefault();
    const input = jump.trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));
    if (!/^\d{1,3}$/.test(input) || Number(input) < 1 || Number(input) > MUSHAF_PAGE_COUNT) return;
    changePage(Number(input)); setJump('');
  };
  const sheetText = (data: MushafPage, outgoing = false) => (
    <article className="mp-folio" aria-hidden={outgoing || undefined} data-mushaf-page={outgoing ? undefined : data.number} dir="rtl">
      <header className="mp-paper-head"><span>{SURAHS[data.start.surah - 1].ar}</span><span>الجزء {toArabicDigits(data.juz)}</span></header>
      <div className="mp-writing" style={{ fontFamily, fontSize: `${size}px` }}>
        {data.groups.map(group => <section key={group.surah} data-page-surah={group.surah}>
          {group.verses[0].ayah === 1 && <h2 className="mp-cartouche">سورة {SURAHS[group.surah - 1].ar}</h2>}
          {group.basmala && <div className="mp-basmala">{group.basmala}</div>}
          <p>
            {group.verses.map(verse => {
              const active = !outgoing && activeSurah === verse.surah && activeAyah === verse.ayah;
              const classes = `mp-ayah${active ? ' mp-active-ayah' : ''}`;
              return <React.Fragment key={verse.ayah}>
                {outgoing ? <span className={classes}>{verse.text}<b className="mp-marker">{toArabicDigits(verse.ayah)}</b></span> :
                  <span role="button" tabIndex={0} onClick={() => chooseVerse(verse)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') {e.preventDefault(); chooseVerse(verse);}}} data-verse={`${verse.surah}:${verse.ayah}`} className={classes}>{verse.text}<b className="mp-marker" aria-label={`آية ${verse.ayah}`}>{toArabicDigits(verse.ayah)}</b></span>}{' '}
              </React.Fragment>;
            })}
          </p>
        </section>)}
      </div>
      <footer className="mp-paper-foot"><span className="mp-page-medallion">{toArabicDigits(data.number)}</span></footer>
    </article>
  );

  const number = sheet?.number ?? initialPage;
  const locked = !sheet || request.number !== number || !!oldSheet;
  return <div className="mushaf-pager" data-testid="mushaf-pager" dir={arabic ? 'rtl' : 'ltr'}>
    <div className="mp-toolbar">
      <button type="button" onClick={onBack}><ArrowRight size={17} />{label('الفهرس','Index')}</button>
      <div className="mp-mode" aria-label={label('طريقة العرض','Reading mode')}>
        <button type="button" onClick={() => onVerses(focus)} aria-label={label('عرض آية بآية','Verse-by-verse view')}><List size={15} />{label('آية بآية','Verses')}</button>
        <button type="button" aria-pressed="true"><BookOpen size={15} />{label('مصحف صفحات','Mushaf pages')}</button>
      </div>
      <button type="button" onClick={onDesign} className="mp-theme" aria-label={label('تصميم المصحف','Mushaf design')}><Palette size={18} /></button>
    </div>
    <div className="mp-location">
      <div className="mp-count" role="status" aria-live="polite">{label('صفحة','Page')} {digits(number)} <span>/ {digits(MUSHAF_PAGE_COUNT)}</span></div>
      <form onSubmit={jumpTo} className="mp-jump"><input aria-label={label('رقم الصفحة','Page number')} inputMode="numeric" value={jump} maxLength={3} onChange={e=>setJump(e.currentTarget.value)} placeholder={label('رقم الصفحة','Page number')} /><button type="submit" disabled={locked}>{label('انتقال','Go')}</button></form>
      <div className="mp-text-size" aria-label={label('حجم خط المصحف','Mushaf text size')}><button type="button" onClick={()=>changeFont(-2)} aria-label={label('تصغير الخط','Smaller text')}><Minus size={15}/></button><button type="button" onClick={()=>changeFont(2)} aria-label={label('تكبير الخط','Larger text')}><Plus size={15}/></button></div>
    </div>
    {failed && <div className="mp-error" role="alert">{label('تعذّر تحميل الصفحة من نص القرآن المحفوظ.','Could not load the page from the bundled Quran text.')} <button type="button" onClick={()=>setRequest(q=>({...q}))}>{label('إعادة المحاولة','Retry')}</button></div>}
    {!sheet && !failed && <p className="mp-hint" role="status">{label('جاري فتح المصحف…','Opening the Mushaf…')}</p>}
    {sheet && <>
      <div className="mp-page-nav" dir="rtl">
        <button type="button" disabled={number === 1 || locked} onClick={() => changePage(number-1)}><ChevronRight size={19}/>{label('الصفحة السابقة','Previous page')}</button>
        <span>{label('اسحب يمينًا للتقدّم','Swipe right to advance')}</span>
        <button type="button" disabled={number === MUSHAF_PAGE_COUNT || locked} onClick={() => changePage(number+1)}>{label('الصفحة التالية','Next page')}<ChevronLeft size={19}/></button>
      </div>
      <div ref={paper} className="mp-book" data-design={design} data-turn={oldSheet ? oldSheet.direction : undefined} tabIndex={0}
        aria-label={label('صفحة المصحف، اسحب للتقليب','Mushaf page, swipe to turn')}
        onKeyDown={e => {if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); changePage(number + (e.key === 'ArrowRight' ? 1 : -1)); }}}
        onPointerDown={e => {if (e.isPrimary && (e.pointerType !== 'mouse' || e.button === 0)) contact.current = {x:e.clientX,y:e.clientY,id:e.pointerId};}}
        onPointerCancel={() => {contact.current=null;}}
        onPointerUp={e => {
          const s=contact.current; contact.current=null;
          if (!s || s.id !== e.pointerId) return;
          const dx=e.clientX-s.x,dy=e.clientY-s.y;
          if (Math.abs(dx) >= 48 && Math.abs(dx) >= Math.abs(dy)*1.4) {skipClick.current=Date.now()+350;changePage(number + (dx > 0 ? 1 : -1));}
        }}
        onClickCapture={e => {if (Date.now()<skipClick.current) {e.preventDefault();e.stopPropagation();}}}
      >
        {sheetText(sheet)}
        {oldSheet && <div className="mp-outgoing" aria-hidden="true">{sheetText(oldSheet.sheet,true)}</div>}
      </div>

    </>}
    {selection && <div className="mp-actions" role="region" aria-label={label('خيارات الآية','Verse actions')}>
      <header><b>{SURAHS[selection.surah - 1].ar} · {digits(selection.ayah)}</b><button type="button" aria-label={label('إغلاق خيارات الآية','Close verse actions')} onClick={()=>setSelection(null)}><X size={18}/></button></header>
      <div><button type="button" onClick={()=>{onPlay(selection.surah,selection.ayah);setSelection(null);}}><Play size={17}/>{label('استماع','Listen')}</button>
      <button type="button" onClick={()=>{onTafsir(selection.surah,selection.ayah,selection.text);setSelection(null);}}><BookOpen size={17}/>{label('تفسير','Tafsir')}</button>
      <button type="button" aria-pressed={selectedSaved} onClick={()=>{const s=SURAHS[selection.surah-1];setSelectedSaved(toggleBookmark(selection.surah,selection.ayah,s.ar,s.en,selection.text));}}>{selectedSaved?<BookmarkCheck size={17}/>:<Bookmark size={17}/>} {label('علامة','Bookmark')}</button></div>
    </div>}
  </div>;
}
