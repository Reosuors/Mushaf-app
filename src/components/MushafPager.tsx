import { ClassicReaderLink } from './ClassicReaderLink';
import { type Edition, type VerseRef } from '../utils/readerRoutes';
import { ClassicPageJump } from './ClassicPageJump';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bookmark, BookmarkCheck, BookOpen, ChevronLeft, ChevronRight, List, Minus, Palette, Plus } from 'lucide-react';
import { SURAHS } from '../data/surahs';
import { type MushafDesignId } from '../data/mushafDesigns';
import { hapticFeedback } from '../utils/haptics';
import { getMushafPage, MUSHAF_PAGE_COUNT, type MushafPage, type PageReference, type PageVerse } from '../utils/mushafPages';
import { getPage, toArabicDigits } from '../utils/quranText';
import { loadReadingProgress, saveLastReadOnly, toggleBookmark } from '../utils/readingProgress';
import { MADINAH_1441_PAGE_STARTS } from '../data/madinah1441Pages';
import { getMadinah1441Page, getMadinah1441Plate, type PrintedPlate } from '../utils/madinah1441';
import { Madinah1441Plate } from '../components/Madinah1441Plate';
import './MushafPager.css';

type LoadedPage = MushafPage & { plate?: PrintedPlate; };
function pageFor(surah:number,ayah:number,printed:boolean){return printed ? getMadinah1441Page(surah,ayah) : getPage(surah,ayah);}
async function loadReaderPage(number:number,printed:boolean):Promise<LoadedPage>{
  const page=await getMushafPage(number,printed?MADINAH_1441_PAGE_STARTS:undefined);
  if(!printed)return page;
  try{return {...page,plate:await getMadinah1441Plate(page)};}catch{return page;}
}
type DragFrame = { preview: LoadedPage; direction: 1 | -1; progress: number; phase: 'drag' | 'commit' | 'cancel' };
type TouchContact = {x: number; y: number; width: number; id: number; axis?: 'horizontal' | 'vertical'};

type Props = {
  entryPage?: number; entryEdition?:Edition; onPageChange?:(page:number,edition:Edition,ref?:VerseRef)=>void;
  surah: number; initialAyah?: number; lang: string; design: MushafDesignId; fontFamily: string;
  activeSurah: number | null; activeAyah: number | null; onBack: () => void; onDesign: () => void;
  onVerses: (reference: PageReference) => void;
  onPlay: (surah: number, ayah: number) => void;
};

const initialFont = () => {
  const saved = Number(localStorage.getItem('quran_font_size') || 25);
  return Number.isFinite(saved) ? Math.max(18, Math.min(46, saved)) : 25;
};

export function MushafPager({ entryPage, entryEdition, onPageChange, surah, initialAyah, lang, design, fontFamily, activeSurah, activeAyah, onBack, onDesign, onVerses, onPlay }: Props) {
  const arabic = ['ar','ur','fa'].includes(lang);
  const label = (ar: string, en: string) => arabic ? ar : en;
  const digits = (n: number) => arabic ? toArabicDigits(n) : String(n);
  const initialRef = { surah, ayah: initialAyah || 1 };
  const [printed, setPrinted] = useState(() => entryEdition ? entryEdition==='madinah-1441' : localStorage.getItem('mushaf_classic_page_edition') !== 'flow');
  const [zoom, setZoom] = useState(1);
  const [fitHeight, setFitHeight] = useState(360);
  const artViewport = useRef<HTMLDivElement>(null);
  const initialPage = entryPage ?? pageFor(surah, initialRef.ayah, printed);
  const [request, setRequest] = useState({ number: initialPage, direction: 0 });
  const [sheet, setSheet] = useState<LoadedPage | null>(null);
  const [dragFrame, setDragFrame] = useState<DragFrame | null>(null);
  const dragState = useRef<DragFrame | null>(null);
  const dragSettling = useRef<number | undefined>(undefined);
  const neighbors = useRef(new Map<number, LoadedPage>());
  const [oldSheet, setOldSheet] = useState<{ sheet: LoadedPage; direction: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [focus, setFocus] = useState<PageReference>(initialRef);
  const [selection, setSelection] = useState<PageVerse | null>(null);
  const [selectedSaved, setSelectedSaved] = useState(false);
  const [size, setSize] = useState(initialFont);
  const paper = useRef<HTMLDivElement>(null);
  const turnTimer = useRef<number | undefined>(undefined);
  const contact = useRef<TouchContact | null>(null);
  const skipClick = useRef(0);
  const latestSheet = useRef<LoadedPage | null>(null);
  const firstLoad = useRef(true);
  const desiredInitial = useRef(initialRef);
  const admittedTurn = useRef(false);
  const updateDrag = (frame: DragFrame | null) => {dragState.current=frame;setDragFrame(frame);};
  const resetDrag = () => {window.clearTimeout(dragSettling.current);updateDrag(null);};

  useEffect(() => {
    if(entryPage)return;
    resetDrag();
    desiredInitial.current = { surah, ayah: initialAyah || 1 };
    firstLoad.current = true;
    setFocus(desiredInitial.current);
    setRequest({ number: pageFor(surah, initialAyah || 1, printed), direction: 0 });
  }, [surah, initialAyah]);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    loadReaderPage(request.number, printed).then(next => {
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
      resetDrag();
      setSheet(next);
      setFocus(reference);
      setSelection(null);
      const info = SURAHS[reference.surah - 1];
      saveLastReadOnly(reference.surah, reference.ayah, info.ar, info.en);
      if (old && old.number !== next.number) paper.current?.closest('main')?.scrollTo({ top: 0, behavior: 'instant' });
    }).catch(() => { if (alive) {setFailed(true); admittedTurn.current = false;} });
    return () => {alive = false;};
  }, [request, printed]);
  useEffect(() => () => {window.clearTimeout(turnTimer.current);window.clearTimeout(dragSettling.current);}, []);
  useEffect(() => {
    if (!sheet) return;
    const nearby = new Map<number,LoadedPage>(); neighbors.current=nearby;
    for (const n of [sheet.number-1,sheet.number+1]) if(n>=1&&n<=MUSHAF_PAGE_COUNT) {
      void loadReaderPage(n, printed).then(page=>nearby.set(n,page)).catch(()=>{});
    }
  },[sheet, printed]);

  useEffect(()=>{
    const el=artViewport.current,main=el?.closest('main');if(!el||!main)return;
    const resize=()=>setFitHeight(Math.max(115,Math.floor(main.clientHeight-(el.getBoundingClientRect().top-main.getBoundingClientRect().top+main.scrollTop)-16)));
    const observer=new ResizeObserver(resize);observer.observe(main);if(el.previousElementSibling)observer.observe(el.previousElementSibling);resize();return()=>observer.disconnect();
  },[sheet?.plate,selection]);
  const togglePrinted=()=>{
    const next=!printed;localStorage.setItem('mushaf_classic_page_edition',next?'madinah-1441':'flow');
    window.clearTimeout(turnTimer.current);resetDrag();setOldSheet(null);setSheet(null);setSelection(null);setZoom(1);
    latestSheet.current=null;firstLoad.current=true;desiredInitial.current=focus;admittedTurn.current=false;
    const dest=pageFor(focus.surah,focus.ayah,next);setPrinted(next);setRequest({number:dest,direction:0});onPageChange?.(dest,next?'madinah-1441':'flow',focus);
  };
  const changePage = (n: number) => {
    if (!Number.isInteger(n) || n < 1 || n > MUSHAF_PAGE_COUNT || n === request.number || admittedTurn.current || dragState.current) return;
    admittedTurn.current = true;
    hapticFeedback.navigation();
    setRequest({ number: n, direction: n > request.number ? 1 : -1 });
    onPageChange?.(n,printed?'madinah-1441':'flow');
  };
  const chooseVerse = (v: PageVerse) => {
    setFocus(v); setSelection(v); onPlay(v.surah, v.ayah);
    const info = SURAHS[v.surah - 1];
    saveLastReadOnly(v.surah, v.ayah, info.ar, info.en);
    setSelectedSaved(loadReadingProgress().bookmarks.some(b => b.surahNumber === v.surah && b.ayahNumber === v.ayah));
  };
  const changeFont = (by: number) => setSize(previous => {
    const next = Math.max(18, Math.min(46, previous + by));
    localStorage.setItem('quran_font_size', String(next));
    return next;
  });
  const sheetText = (data: LoadedPage, outgoing = false) => data.plate ? <Madinah1441Plate data={data} plate={data.plate} decorative={outgoing} activeSurah={activeSurah} activeAyah={activeAyah} onVerse={chooseVerse} arabic={arabic} /> : (
    <article className="mp-folio" aria-hidden={outgoing || undefined} data-mushaf-page={outgoing ? undefined : data.number} dir="rtl">
      <header className="mp-paper-head"><span>{SURAHS[data.start.surah - 1].ar}</span>
        {!outgoing && selection && <button type="button" className="mp-bookmark" aria-label={label('علامة للآية المحددة','Bookmark selected verse')} aria-pressed={selectedSaved}
          onClick={()=>{const v=SURAHS[selection.surah-1];setSelectedSaved(toggleBookmark(selection.surah,selection.ayah,v.ar,v.en,selection.text));}}>{selectedSaved?<BookmarkCheck size={15}/>:<Bookmark size={15}/>} {label('علامة','Bookmark')}</button>}
        <span>الجزء {toArabicDigits(data.juz)}</span></header>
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

  const finishContact = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const s=contact.current;if(!s||s.id!==e.pointerId)return;
    contact.current=null;
    const dx=e.clientX-s.x,dy=e.clientY-s.y;
    const sideways=s.axis==='horizontal' || (s.axis!=='vertical' && Math.abs(dx)>=48 && Math.abs(dx)>=Math.abs(dy)*1.4);
    if(sideways) skipClick.current=Date.now()+350;
    const frame=dragState.current;
    const threshold=Math.min(78,Math.max(45,s.width*.17));
    const shouldCommit=!cancelled && sideways && Math.abs(dx)>=threshold;
    if(!frame) {if(shouldCommit)changePage(number+(dx>0?1:-1));return;}
    const agreesWithPreview=(dx>0?1:-1)===frame.direction;
    if(shouldCommit&&agreesWithPreview) {
      admittedTurn.current=true;hapticFeedback.navigation();
      updateDrag({...frame,phase:'commit',progress:1});
      dragSettling.current=window.setTimeout(()=>{setRequest({number:frame.preview.number,direction:0});onPageChange?.(frame.preview.number,printed?'madinah-1441':'flow');},185);
    }else{
      updateDrag({...frame,phase:'cancel',progress:0});
      dragSettling.current=window.setTimeout(()=>updateDrag(null),185);
    }
  };
  const number = sheet?.number ?? initialPage;
  const locked = !sheet || request.number !== number || !!oldSheet || !!dragFrame;
  return <div className="mushaf-pager" data-testid="mushaf-pager" data-printed={sheet?.plate ? "true" : undefined} dir={arabic ? 'rtl' : 'ltr'}>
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
      <ClassicPageJump lang={lang} pager disabled={locked} onGo={changePage} />
      {sheet?.plate ? <div className="mp-text-size" aria-label={label('تكبير الصفحة','Page zoom')}><button type="button" onClick={()=>setZoom(z=>Math.max(1,z-.25))} aria-label={label('تصغير الصفحة','Zoom out')}><Minus size={15}/></button><button type="button" onClick={()=>setZoom(z=>Math.min(3,z+.25))} aria-label={label('تكبير الصفحة','Zoom in')}><Plus size={15}/></button></div> : <div className="mp-text-size" aria-label={label('حجم خط المصحف','Mushaf text size')}><button type="button" onClick={()=>changeFont(-2)} aria-label={label('تصغير الخط','Smaller text')}><Minus size={15}/></button><button type="button" onClick={()=>changeFont(2)} aria-label={label('تكبير الخط','Larger text')}><Plus size={15}/></button></div>}
    </div>
    {failed && <div className="mp-error" role="alert">{label('تعذّر تحميل الصفحة من نص القرآن المحفوظ.','Could not load the page from the bundled Quran text.')} <button type="button" onClick={()=>setRequest(q=>({...q}))}>{label('إعادة المحاولة','Retry')}</button></div>}
    {!sheet && !failed && <p className="mp-hint" role="status">{label('جاري فتح المصحف…','Opening the Mushaf…')}</p>}
    {sheet && <>
      <div className="mp-page-nav" dir="rtl">
        <button type="button" disabled={number === 1 || locked} onClick={() => changePage(number-1)}><ChevronRight size={19}/>{label('الصفحة السابقة','Previous page')}</button>
        <span>{label('اسحب يمينًا للتقدّم','Swipe right to advance')}</span>
        <button type="button" disabled={number === MUSHAF_PAGE_COUNT || locked} onClick={() => changePage(number+1)}>{label('الصفحة التالية','Next page')}<ChevronLeft size={19}/></button>
      </div>
      <div className="mp-edition-tools">
        <span>{printed?label('مصحف المدينة · حفص ١٤٤١ هـ','Madinah Mushaf · Hafs 1441 AH'):label('عرض نصي مرن','Flexible text layout')}</span>
        {sheet.plate&&selection&&<button type="button" aria-label={label('علامة للآية المحددة','Bookmark selected verse')} aria-pressed={selectedSaved} onClick={()=>{const v=SURAHS[selection.surah-1];setSelectedSaved(toggleBookmark(selection.surah,selection.ayah,v.ar,v.en,selection.text));}}>{label('علامة','Bookmark')}</button>}
        {sheet.plate&&zoom>1&&<button type="button" onClick={()=>{setZoom(1);artViewport.current?.scrollTo(0,0);}}>{label('ملاءمة الصفحة','Fit page')}</button>}
        <button type="button" disabled={locked} onClick={togglePrinted}>{printed?label('العرض المرن','Flexible layout'):label('طبعة المدينة','Printed Madinah')}</button>
        <ClassicReaderLink route={{kind:'page',edition:printed?'madinah-1441':'flow',page:number}} rtl={arabic} label={label('مشاركة رابط الصفحة','Share page link')} />
        {printed&&!sheet.plate&&<p role="status">{label('صورة الطبعة غير متاحة. نعرض النص المطابق للصفحة.','Printed image unavailable. Showing the text for the same edition and page.')}</p>}
      </div>
      <div ref={sheet.plate?artViewport:undefined} className={sheet.plate?'mp-art-scroller':undefined} data-zoomed={sheet.plate&&zoom>1?'true':undefined}
        style={sheet.plate?{'--mp-height':`${fitHeight}px`,'--mp-zoom':zoom,'--mp-aspect':sheet.plate.box[0]/sheet.plate.box[1]} as React.CSSProperties:undefined}>
      <div ref={paper} className={`mp-book${sheet.plate?' mp-book-printed':''}`} data-design={design} data-turn={oldSheet ? oldSheet.direction : undefined}
        data-drag-phase={dragFrame?.phase} data-drag-direction={dragFrame?.direction} data-drag-progress={dragFrame?.progress.toFixed(2)} tabIndex={0}
        aria-label={label('صفحة المصحف، اسحب للتقليب','Mushaf page, swipe to turn')}
        onKeyDown={e => {if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); changePage(number + (e.key === 'ArrowRight' ? 1 : -1)); }}}
        onPointerDown={e => {
          if(!(sheet.plate&&zoom>1) && !locked && e.isPrimary && (e.pointerType!=='mouse'||e.button===0)) {skipClick.current=0;contact.current={x:e.clientX,y:e.clientY,width:e.currentTarget.clientWidth,id:e.pointerId};}
        }}
        onPointerMove={e => {
          const s=contact.current;if(!s||s.id!==e.pointerId||s.axis==='vertical')return;
          const dx=e.clientX-s.x,dy=e.clientY-s.y;
          if(!s.axis){
            if(Math.abs(dx)<9&&Math.abs(dy)<9)return;
            if(Math.abs(dy)>=Math.abs(dx)*1.15){s.axis='vertical';return;}
            if(Math.abs(dx)<Math.abs(dy)*1.25)return;
            s.axis='horizontal';try{e.currentTarget.setPointerCapture(e.pointerId);}catch{/* pointer ended */}
          }
          if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
          const direction=dx>=0?1:-1, preview=neighbors.current.get(number+direction);
          if(!preview){if(dragState.current)updateDrag(null);return;}
          const progress=Math.min(.92, Math.max(0,(Math.abs(dx)-7)/(Math.max(s.width,1)*.93)));
          updateDrag({preview,direction,progress,phase:'drag'});
        }}
        onPointerCancel={e=>finishContact(e,true)}
        onPointerUp={e=>finishContact(e)}
        onClickCapture={e => {if (Date.now()<skipClick.current) {e.preventDefault();e.stopPropagation();}}}
      >
        {dragFrame && <div className="mp-drag-under" aria-hidden="true">{sheetText(dragFrame.preview,true)}</div>}
        <div className="mp-drag-face" style={dragFrame ? {transform:`rotateY(${dragFrame.direction * Math.acos(1-dragFrame.progress)*180/Math.PI}deg)`} : undefined}>{sheetText(sheet)}</div>
        {oldSheet && <div className="mp-outgoing" aria-hidden="true">{sheetText(oldSheet.sheet,true)}</div>}
      </div>

      </div>
    </>}

  </div>;
}
