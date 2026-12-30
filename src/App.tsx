import { INDEX, PRACTICE, pageForVerse, pageStart, readerHash, readReaderHash, validVerse, type Edition, type ReaderRoute, type VerseRef } from './utils/readerRoutes';
import { syncWidgetData } from './utils/widget';
import { loadMushafDesign, type MushafDesignId } from './data/mushafDesigns';
import React, { useState, useEffect, useRef, Suspense } from 'react';
import { Section, Reciter, RepeatSession, TafsirState, DesignStyleId, QuranFontId, AyahCardData } from './types';
import { SURAHS } from './data/surahs';
import { THEMES } from './data/themes';
import { TRANSLATIONS } from './data/translations';
import { 
  getGlobalAyahNumber, 
  getSurahAudioCandidates, 
  getAyahAudioCandidates 
} from './utils/quranAudio';

// Components
import { TopBar } from './components/TopBar';
import { UpdateNotice } from './components/UpdateNotice';
import { BottomNav } from './components/BottomNav';
import { MoreSheet } from './components/MoreSheet';
import { LanguageSheet } from './components/LanguageSheet';
import { AudioPlayerBar } from './components/AudioPlayerBar';
import { ThemeModal } from './components/ThemeModal';
import { TafsirModal } from './components/TafsirModal';
import { RepeatModal } from './components/RepeatModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { OfflineManagerModal } from './components/OfflineManagerModal';
import { AdhanActiveBanner } from './components/AdhanActiveBanner';
import { SidebarDashboardNav } from './components/SidebarDashboardNav';
import { DrawerMenu } from './components/DrawerMenu';
import { ReportFab, ReportCenter } from './components/ReportCenter';
import { BookmarksScreen } from './components/BookmarksScreen';
import { sectionLabelFor } from './utils/report';
import { TopNavbarHub } from './components/TopNavbarHub';
import { KhatmahModal } from './components/KhatmahModal';
import { AyahCardModal } from './components/AyahCardModal';
import { AmbientFocusAudio } from './components/AmbientFocusAudio';
import { getDownloadedSurahNumbers } from './utils/offlineStorage';

// Section Views
const MushafPager = React.lazy(() => import('./components/MushafPager').then(m => ({ default: m.MushafPager })));
const PrayerSection = React.lazy(() => import('./components/PrayerSection').then((m) => ({ default: m.PrayerSection })));
import { QuranSection } from './components/QuranSection';
import { SurahView } from './components/SurahView';
const MemTestSection = React.lazy(() => import('./components/MemTestSection').then((m) => ({ default: m.MemTestSection })));
const AzkarSection = React.lazy(() => import('./components/AzkarSection').then((m) => ({ default: m.AzkarSection })));
const TasbihSection = React.lazy(() => import('./components/TasbihSection').then((m) => ({ default: m.TasbihSection })));
const AsmaSection = React.lazy(() => import('./components/AsmaSection').then((m) => ({ default: m.AsmaSection })));
const AboutSection = React.lazy(() => import('./components/AboutSection').then((m) => ({ default: m.AboutSection })));
const LeaderboardSection = React.lazy(() => import('./components/LeaderboardSection').then((m) => ({ default: m.LeaderboardSection })));
const SupportSection = React.lazy(() => import('./components/SupportSection').then((m) => ({ default: m.SupportSection })));
import { RECITERS, loadSavedReciter, saveReciter } from './utils/quranAudio';
import { getDisplayAyahText, toArabicDigits } from './utils/quranText';
import { DesignHome, DesignReader } from './components/Designs';
import { DESIGN_IDS, QURAN_FONTS } from './data/designStyles';
import { stopRuqyah } from './utils/ruqyahPlayer';
import { listenForWidgetLaunch } from './utils/widget';
import { setBackgroundAudioActiveFor, onNativeAudioCommandFor, hasNativeAudioService, ownsBackgroundAudio } from './utils/backgroundAudio';
import { syncReminderNotifications, checkWebReminders } from './utils/dailyReminders';
const RuqyahSection = React.lazy(() => import('./components/RuqyahSection').then((m) => ({ default: m.RuqyahSection })));

const LEGACY_DESIGN: Record<string, DesignStyleId> = { mushaf_classic: 'mushaf_page', drawer_menu: 'drawer', sidebar_dashboard: 'grid', top_navbar: 'modern', portal_hub: 'modern' };
function initialDesign(): DesignStyleId {
  const saved = localStorage.getItem('mushaf_design_style') || 'modern';
  if ((DESIGN_IDS as string[]).includes(saved)) return saved as DesignStyleId;
  return LEGACY_DESIGN[saved] || 'modern';
}



// Languages the app ships with (src/data/translations.ts).
const SUPPORTED_LANGS = Object.keys(TRANSLATIONS);

/** Phone language -> app language, used until the user picks a language manually. */
function detectPhoneLang(): string {
  try {
    for (const n of [navigator.language, ...(navigator.languages || [])]) {
      const code = String(n || '').toLowerCase().split('-')[0];
      if (SUPPORTED_LANGS.includes(code)) return code;
    }
  } catch { /* keep default */ }
  return 'ar';
}

export const App: React.FC = () => {
  // 1. Language & Theme State
  // A saved choice always wins (manual override); with no saved choice, follow the phone language.
  const [lang, setLangState] = useState<string>(() => localStorage.getItem('mushaf_lang') || detectPhoneLang());
  const setLang = (code: string) => {
    localStorage.setItem('mushaf_lang', code);
    setLangState(code);
  };
  const [currentTheme, setCurrentTheme] = useState<string>(() => {
    const saved = localStorage.getItem('mushaf_theme') || 'dark-gold';
    return THEMES.some((t) => t.id === saved) ? saved : 'dark-gold';
  });
  const [currentDesignStyle, setCurrentDesignStyle] = useState<DesignStyleId>(initialDesign);
  const [currentQuranFont, setCurrentQuranFont] = useState<QuranFontId>(
    () => (localStorage.getItem('quran_font_family') as QuranFontId) || 'amiri_quran'
  );
  const [isDrawerMenuOpen, setIsDrawerMenuOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);

  // 2. Navigation State
  const [navigation,setNavigation]=useState(()=>({...readReaderHash(window.location.hash),entry:0,anchor:undefined as VerseRef|undefined}));
  const {route,invalid,entry,anchor}=navigation;
  const lastHash=useRef(window.location.hash);
  const prefersPages=useRef(['continuous','pages'].includes(localStorage.getItem('mushaf_reader_view')||''));
  const currentPage=route.kind==='page'?route:undefined;
  const readingRef=currentPage?pageStart(currentPage):undefined;
  const currentSection=route.kind==='section'?route.section:'quran';
  const selectedSurahNumber=route.kind==='verse'||route.kind==='surah'?route.surah:anchor?.surah??readingRef?.surah??null;
  const selectedAyahNumber=route.kind==='verse'?route.ayah:anchor?.ayah??readingRef?.ayah;
  const isMemTestOpen=route.kind==='memorization';
  function navigate(next:ReaderRoute,nextAnchor?:VerseRef,fromPager=false){
    const hash=readerHash(next);
    if(lastHash.current===hash&&!invalid){if(nextAnchor)setNavigation(prev=>({...prev,anchor:nextAnchor}));return;}
    window.history.pushState({...window.history.state,classicReaderAnchor:nextAnchor},'',`${window.location.pathname}${window.location.search}${hash}`);
    lastHash.current=hash;
    setNavigation(prev=>({route:next,invalid:false,entry:prev.entry+(fromPager?0:1),anchor:nextAnchor}));
    if(!fromPager)document.querySelector('main')?.scrollTo(0,0);
  }
  const goIndex=()=>navigate(INDEX);
  const selectSection=(section:Section)=>navigate({kind:'section',section});
  const edition=():Edition=>localStorage.getItem('mushaf_classic_page_edition')==='flow'?'flow':'madinah-1441';
  const rememberMode=(pages:boolean)=>{prefersPages.current=pages;localStorage.setItem('mushaf_reader_view',pages?'pages':'verse');};
  const openVerses=(surah:number,ayah?:number)=>{if(validVerse(surah,ayah??1))navigate(ayah?{kind:'verse',surah,ayah}:{kind:'surah',surah});};
  const openPages=(surah:number,ayah:number)=>{if(validVerse(surah,ayah))navigate(pageForVerse(surah,ayah,edition()),{surah,ayah});};
  const openFromIndex=(surah:number,ayah?:number)=>prefersPages.current?openPages(surah,ayah??1):openVerses(surah,ayah);
  useEffect(()=>{
    const sync=()=>{
      const hash=window.location.hash;if(lastHash.current===hash)return;lastHash.current=hash;
      const result=readReaderHash(hash), saved=window.history.state?.classicReaderAnchor as VerseRef|undefined, next=result.route;
      const matched=next.kind==='page' && saved && validVerse(saved.surah,saved.ayah) && pageForVerse(saved.surah,saved.ayah,next.edition).page===next.page;
      setNavigation(prev=>({...result,entry:prev.entry+1,anchor:matched?saved:undefined}));
      document.querySelector('main')?.scrollTo(0,0);
    };
    window.addEventListener('popstate',sync);window.addEventListener('hashchange',sync);
    return ()=>{window.removeEventListener('popstate',sync);window.removeEventListener('hashchange',sync);};
  },[]);
  const [mushafDesign, setMushafDesign] = useState<MushafDesignId>(loadMushafDesign);
  const [themeEntry, setThemeEntry] = useState<'designs' | 'mushaf'>('designs');
  const showMushafDesigns = () => { setThemeEntry('mushaf'); setIsThemeModalOpen(true); };
  useEffect(() => { localStorage.setItem('mushaf_page_design', mushafDesign); }, [mushafDesign]);


  // 3. Location State
  const [city, setCity] = useState<string>(() => localStorage.getItem('mushaf_city') || '');
  // Keep the home-screen widget fed with the city the user picked, so it can fetch its own times
  // even before the prayer screen has been opened in this session.
  React.useEffect(() => {
    const country = localStorage.getItem('mushaf_country') || '';
    syncWidgetData({ city, country, accent: '#D4AF37' });
  }, [city]);
  const [country, setCountry] = useState<string>(() => localStorage.getItem('mushaf_country') || '');

  // 4. Reciters & Audio State
  const [reciters] = useState<Reciter[]>(RECITERS);
  const [selectedReciter, setSelectedReciterState] = useState<Reciter | null>(() => loadSavedReciter());
  const setSelectedReciter = (r: Reciter) => {
    saveReciter(r);
    setSelectedReciterState(r);
  };
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [audioVisible, setAudioVisible] = useState(false);
  const [currentPlayingAyah, setCurrentPlayingAyah] = useState<number | null>(null);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);

  // 5. Repetition Session Engine
  const [repeatSession, setRepeatSession] = useState<RepeatSession | null>(null);
  const [repeatPaused, setRepeatPaused] = useState(false);
  const [activeRepeatAyahText, setActiveRepeatAyahText] = useState('');

  // 6. Modals & Offline
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [isRepeatModalOpen, setIsRepeatModalOpen] = useState(false);
  const [isBookmarksOpen, setIsBookmarksOpen] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [isLangSheetOpen, setIsLangSheetOpen] = useState(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [isOfflineModalOpen, setIsOfflineModalOpen] = useState(false);
  const [isKhatmahModalOpen, setIsKhatmahModalOpen] = useState(false);
  const [ayahCardData, setAyahCardData] = useState<AyahCardData | null>(null);
  const [downloadedSurahs, setDownloadedSurahs] = useState<number[]>([]);
  const [tafsirState, setTafsirState] = useState<TafsirState>({
    isOpen: false,
    surahNumber: 1,
    ayahNumber: 1,
    ayahArabicText: '',
    tafsirText: '',
    sourceSlug: 'تفسير الميسر',
    isLoading: false,
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const curSurahAudioPlaying = useRef<number | null>(null);
  const curAyahAudioPlaying = useRef<number | null>(null);
  const singleVersePlayback = useRef(false);
  const candidatesQueueRef = useRef<string[]>([]);
  const candidateIndexRef = useRef<number>(0);
  const callbacksRef = useRef<{
    onEnded?: () => void;
    tryNextCandidate?: () => void;
  }>({});

  // Sync Downloaded Surahs
  useEffect(() => {
    getDownloadedSurahNumbers().then((nums) => setDownloadedSurahs(nums)).catch(() => {});
  }, []);

  // Sync Theme & RTL & Design Style
  useEffect(() => {
    const themeObj = THEMES.find((t) => t.id === currentTheme) || THEMES[0];
    if (themeObj && themeObj.vars) {
      const root = document.documentElement;
      Object.entries(themeObj.vars).forEach(([key, val]) => {
        root.style.setProperty(key, val);
      });
    }
    document.body.className = `theme-${currentTheme}${themeObj?.light ? ' theme-light' : ' theme-dark'}`;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeObj?.vars['--bg'] || '#080808');
    localStorage.setItem('mushaf_theme', currentTheme);
  }, [currentTheme]);

  // Android home-screen widgets open the app at their ayah / at prayer times
  useEffect(() => {
    let off: () => void = () => {};
    listenForWidgetLaunch((t) => {
      if (t.surah) {
        openVerses(t.surah,t.ayah);
      } else if (t.section === 'prayer') {
        selectSection('prayer');
      }
    }).then((f) => (off = f));
    return () => off();
  }, []);

  // Ruqyah playlist and the main player never talk over each other
  const quranInterruptedByRuqyah = useRef(false);
  useEffect(() => {
    const onRuqyah = () => {
      quranInterruptedByRuqyah.current = true;
      audioRef.current?.pause();
      if (!hasNativeAudioService && ownsBackgroundAudio('quran') && navigator.mediaSession) {
        navigator.mediaSession.playbackState = 'none';
        navigator.mediaSession.metadata = null;
      }
      setBackgroundAudioActiveFor('quran', 'stopped', '', '', false);
      setIsPlaying(false);
      setIsAudioLoading(false);
    };
    window.addEventListener('ruqyah_play', onRuqyah);
    return () => window.removeEventListener('ruqyah_play', onRuqyah);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-design-style', currentDesignStyle);
    localStorage.setItem('mushaf_design_style', currentDesignStyle);
  }, [currentDesignStyle]);

  useEffect(() => {
    const isRtl = lang === 'ar' || lang === 'ur' || lang === 'fa';
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [lang]);

  // Set up persistent audio callbacks
  const tryNextAudioCandidate = () => {
    if (!audioRef.current || quranInterruptedByRuqyah.current) return;
    const queue = candidatesQueueRef.current;
    const nextIdx = candidateIndexRef.current + 1;
    if (nextIdx < queue.length) {
      candidateIndexRef.current = nextIdx;
      const nextUrl = queue[nextIdx];
      audioRef.current.src = nextUrl;
      audioRef.current.playbackRate = playbackRate;
      audioRef.current
        .play()
        .then(() => {
          setIsPlaying(true);
          setIsAudioLoading(false);
        })
        .catch((err) => {
          if (err?.name !== 'AbortError') tryNextAudioCandidate();
        });
    } else {
      setIsAudioLoading(false);
      setIsPlaying(false);
    }
  };

  const handleAudioEnded = () => {
    if (quranInterruptedByRuqyah.current) return;
    if (singleVersePlayback.current) {setIsPlaying(false);return;}
    // If in repetition session
    if (repeatSession && !repeatSession.stopped) {
      handleRepeatNextStep();
      return;
    }

    // Keep the playback queue tied to the recitation, not the currently open screen.
    const sn = curSurahAudioPlaying.current;
    const an = curAyahAudioPlaying.current;
    if (sn && an) {
      const curSurahInfo = SURAHS.find((s) => s.n === sn);
      if (curSurahInfo && an < curSurahInfo.a) {
        playAyahAudio(sn, an + 1);
      } else {
        setIsPlaying(false);
        setCurrentPlayingAyah(null);
      }
    } else {
      setIsPlaying(false);
    }
  };

  // Keep callback refs updated with latest state closures
  useEffect(() => {
    callbacksRef.current = {
      onEnded: handleAudioEnded,
      tryNextCandidate: tryNextAudioCandidate,
    };
  });

  // Daily reminders (Ayah of the Day morning notification + evening reading ward reminder)
  useEffect(() => {
    void syncReminderNotifications();
    checkWebReminders();
    const t = setInterval(() => checkWebReminders(), 60_000);
    return () => clearInterval(t);
  }, []);

  // Initialize single persistent Audio element (never wiped during re-renders)
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audioRef.current = audio;

    const onTimeUpdate = () => setAudioCurrentTime(audio.currentTime);
    const onLoadedMetadata = () => {
      setAudioDuration(audio.duration);
      setIsAudioLoading(false);
    };
    const onWaiting = () => setIsAudioLoading(true);
    const onCanPlay = () => setIsAudioLoading(false);
    const onPlaying = () => {
      setIsPlaying(true);
      setIsAudioLoading(false);
    };
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      setIsPlaying(false);
      callbacksRef.current.onEnded?.();
    };
    const onError = () => {
      callbacksRef.current.tryNextCandidate?.();
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.pause();
      audio.src = '';
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, []);

  // Update playback rate when changed
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Background & lock-screen playback: Media Session metadata (web) + native foreground service (Android).
  useEffect(() => {
    const surahNum = curSurahAudioPlaying.current;
    const surah = surahNum ? SURAHS.find((s) => s.n === surahNum) : null;
    const ayahNum = curAyahAudioPlaying.current;
    const title = surah ? `سورة ${surah.ar}${ayahNum ? ` · الآية ${ayahNum}` : ''}` : 'مصحف';
    const artist = selectedReciter?.name || '';
    const audio = audioRef.current;
    const state = isPlaying && audio && !audio.paused && !audio.ended
      ? 'playing' : audio?.src && !audio.ended ? 'paused' : 'stopped';
    const wasOwner = ownsBackgroundAudio('quran');
    setBackgroundAudioActiveFor('quran', state, title, artist, !!(surahNum && ayahNum));
    const ms = navigator.mediaSession;
    if (!hasNativeAudioService && ms && typeof MediaMetadata !== 'undefined'
        && (wasOwner || ownsBackgroundAudio('quran'))) {
      try {
        ms.metadata = state === 'stopped' ? null : new MediaMetadata({ title, artist, album: 'مصحف' });
        ms.playbackState = state === 'stopped' ? 'none' : state;
      } catch {
        /* older WebViews */
      }
    }
  }, [isPlaying, currentPlayingAyah, selectedReciter]);

  // Lock-screen / notification controls are routed to the active player.
  useEffect(() => {
    const resume = () => audioRef.current?.play().catch(() => {});
    const pause = () => audioRef.current?.pause();
    const ms = navigator.mediaSession;
    if (!hasNativeAudioService && ms && ownsBackgroundAudio('quran')) {
      const on = (action: MediaSessionAction, fn: () => void) => {
        try {
          ms.setActionHandler(action, () => { if (ownsBackgroundAudio('quran')) fn(); });
        } catch {
          /* unsupported action */
        }
      };
      on('play', resume);
      on('pause', pause);
      on('previoustrack', () => handleSkipAyah(-1));
      on('nexttrack', () => handleSkipAyah(1));
      on('stop', pause);
    }
    return onNativeAudioCommandFor('quran', (cmd) => {
      if (cmd === 'play') resume();
      else if (cmd === 'pause') pause();
      else if (cmd === 'stop') {
        pause();
        setBackgroundAudioActiveFor('quran', 'stopped', '', '', false);
      }
      else if (cmd === 'next') handleSkipAyah(1); else if (cmd === 'prev') handleSkipAyah(-1);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, selectedSurahNumber, currentPlayingAyah]);

  // Master audio starter with automatic candidate failover
  const playAudioWithCandidates = (candidates: string[]) => {
    if (!audioRef.current || candidates.length === 0) return;
    stopRuqyah();
    quranInterruptedByRuqyah.current = false;
    candidatesQueueRef.current = candidates;
    candidateIndexRef.current = 0;
    setIsAudioLoading(true);

    const primaryUrl = candidates[0];
    audioRef.current.src = primaryUrl;
    audioRef.current.playbackRate = playbackRate;
    audioRef.current
      .play()
      .then(() => {
        setIsPlaying(true);
        setIsAudioLoading(false);
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') tryNextAudioCandidate();
      });
  };

  // Play full surah audio via reciter candidates with failover
  const playSurahAudio = (surahNumber: number) => {
    if (!audioRef.current) return;

    if (curSurahAudioPlaying.current === surahNumber && !audioRef.current.paused) {
      audioRef.current.pause();
      setIsPlaying(false);
      return;
    }

    singleVersePlayback.current = false;
    curSurahAudioPlaying.current = surahNumber;
    curAyahAudioPlaying.current = null;
    setCurrentPlayingAyah(null);

    const candidates = getSurahAudioCandidates(surahNumber, selectedReciter);
    playAudioWithCandidates(candidates);
    setAudioVisible(true);
  };

  // Play single ayah audio using high-availability candidate CDNs
  const playAyahAudio = async (surahNumber: number, ayahNumber: number, single = false) => {
    if (!audioRef.current) return;
    singleVersePlayback.current = single;
    if (single && repeatSession) setRepeatSession(null);
    curSurahAudioPlaying.current = surahNumber;
    curAyahAudioPlaying.current = ayahNumber;
    setCurrentPlayingAyah(ayahNumber);

    const candidates = getAyahAudioCandidates(surahNumber, ayahNumber, selectedReciter);
    playAudioWithCandidates(candidates);
    setAudioVisible(true);
  };

  // Toggle Audio Play/Pause
  const toggleAudioPlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
    } else {
      stopRuqyah();
      quranInterruptedByRuqyah.current = false;
      audioRef.current.play().catch((err) => {
        if (err?.name !== 'AbortError') tryNextAudioCandidate();
      });
    }
  };

  const handleAudioSeek = (seconds: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = seconds;
  };

  const handleSkipAyah = (direction: number) => {
    const sn = curSurahAudioPlaying.current;
    const an = curAyahAudioPlaying.current;
    const info = SURAHS.find((s) => s.n === sn);
    if (info && sn && an) {
      const target = Math.max(1, Math.min(info.a, an + direction));
      if (target !== an) playAyahAudio(sn, target, singleVersePlayback.current);
    }
  };

  // Repetition Session Engine execution
  const handleStartRepeat = (session: RepeatSession) => {
    setRepeatSession(session);
    setRepeatPaused(false);
    setIsRepeatModalOpen(true);

    if (session.mode === 'ayah' && session.sn && session.from) {
      playRepeatAyahStep(session.sn, session.from, 0, session);
    } else if (session.mode === 'surah' && session.s1) {
      playRepeatSurahStep(session.s1, 0, session);
    }
  };

  const playRepeatAyahStep = async (
    surahN: number,
    ayahN: number,
    currentRep: number,
    session: RepeatSession
  ) => {
    if (!audioRef.current || session.stopped) return;
    try {
      const candidates = getAyahAudioCandidates(surahN, ayahN, session.rec);
      playAudioWithCandidates(candidates);

      // Arabic text for the banner (local Tanzil text)
      setActiveRepeatAyahText(await getDisplayAyahText(surahN, ayahN));
    } catch {}
  };

  const playRepeatSurahStep = (
    surahN: number,
    currentRep: number,
    session: RepeatSession
  ) => {
    if (!audioRef.current || session.stopped) return;
    const candidates = getSurahAudioCandidates(surahN, session.rec);
    playAudioWithCandidates(candidates);
  };

  const handleRepeatNextStep = () => {
    if (!repeatSession || repeatSession.stopped) return;

    if (repeatSession.mode === 'ayah') {
      const { sn, from = 1, to = 1, times, rep } = repeatSession;
      const curAyah = (repeatSession as any).curAyah || from;

      if (curAyah < to) {
        // Move to next ayah in the interval
        const nextAyah = curAyah + 1;
        setRepeatSession((prev) => (prev ? { ...prev, curAyah: nextAyah } as any : null));
        if (sn) playRepeatAyahStep(sn, nextAyah, rep, repeatSession);
      } else {
        // Reached end of interval, increment repetition cycle
        const nextRep = rep + 1;
        if (nextRep < times) {
          setRepeatSession((prev) =>
            prev ? { ...prev, rep: nextRep, curAyah: from } as any : null
          );
          if (sn) playRepeatAyahStep(sn, from, nextRep, repeatSession);
        } else {
          // Completed full repeat session!
          setRepeatSession((prev) => (prev ? { ...prev, stopped: true, rep: times } : null));
          alert(lang === 'ar' ? '🎉 تم إكمال جلسة التكرار بنجاح!' : 'Repetition session completed!');
        }
      }
    } else {
      const { s1 = 1, s2 = 1, times, rep } = repeatSession;
      const curS = (repeatSession as any).curS || s1;

      if (curS < s2) {
        const nextS = curS + 1;
        setRepeatSession((prev) => (prev ? { ...prev, curS: nextS } as any : null));
        playRepeatSurahStep(nextS, rep, repeatSession);
      } else {
        const nextRep = rep + 1;
        if (nextRep < times) {
          setRepeatSession((prev) =>
            prev ? { ...prev, rep: nextRep, curS: s1 } as any : null
          );
          playRepeatSurahStep(s1, nextRep, repeatSession);
        } else {
          setRepeatSession((prev) => (prev ? { ...prev, stopped: true, rep: times } : null));
          alert(lang === 'ar' ? '🎉 تم إكمال تكرار السور بنجاح!' : 'Repetition session completed!');
        }
      }
    }
  };

  const handleToggleRepeatPause = () => {
    if (!audioRef.current) return;
    if (repeatPaused) {
      stopRuqyah();
      quranInterruptedByRuqyah.current = false;
      audioRef.current.play().catch(() => {});
      setRepeatPaused(false);
    } else {
      audioRef.current.pause();
      setRepeatPaused(true);
    }
  };

  const handleStopRepeat = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setRepeatSession(null);
    setIsRepeatModalOpen(false);
    setActiveRepeatAyahText('');
  };

  // Open Tafsir Modal
  const handleOpenTafsir = (
    surahNumber: number,
    ayahNumber: number,
    arabicText: string
  ) => {
    setTafsirState({
      isOpen: true,
      surahNumber,
      ayahNumber,
      ayahArabicText: arabicText,
      tafsirText: '',
      sourceSlug: '',
      isLoading: false,
    });
  };

  const isMushafPageOpen = !isMemTestOpen && currentPage != null && selectedSurahNumber !== null;
  const audioSurahInfo = SURAHS.find(s => s.n === curSurahAudioPlaying.current);
  const tafsirSurahInfo = SURAHS.find(s => s.n === tafsirState.surahNumber);

  return (
    <div className="app-shell h-[100dvh] max-h-screen w-full bg-[var(--bg)] text-[var(--text)] flex flex-col font-sans transition-colors relative selection:bg-[var(--gold)] selection:text-black overflow-hidden">
      {/* Top App Bar (the Minimal design hides all chrome) */}
      {currentDesignStyle !== 'minimal' && (
      <TopBar
        lang={lang}
        currentSection={currentSection}
        currentDesignStyle={currentDesignStyle}
        onSelectSection={(sec) => {
          selectSection(sec);
        }}
        onSelectLang={(code) => setLang(code)}
        onOpenThemeModal={() => setIsThemeModalOpen(true)}
        onOpenOfflineModal={() => setIsOfflineModalOpen(true)}
        onOpenDrawerMenu={() => setIsDrawerMenuOpen(true)}
        onOpenLanguageSheet={() => setIsLangSheetOpen(true)}
        compact={currentSection !== 'quran'}
        onLogoClick={() => {
          selectSection('quran');
        }}
      />
      )}

      <UpdateNotice lang={lang} />

      {/* Live Adhan Screen Banner */}

      <AdhanActiveBanner lang={lang} />

      {/* Top tabs navigation for the Mushaf Page design */}
      {currentDesignStyle === 'mushaf_page' && selectedSurahNumber === null && (
        <TopNavbarHub
          currentSection={currentSection}
          onSelectSection={(sec) => {
            selectSection(sec);
          }}
          lang={lang}
          onOpenGlobalSearch={() => setIsSearchModalOpen(true)}
        />
      )}

      {/* Main Body Workspace Container */}
      <div className="flex-1 flex overflow-hidden min-h-0 relative">
        {/* Persistent Side Navigation Bar for Sidebar Dashboard Layout */}
        {currentDesignStyle === 'grid' && (
          <div className="hidden md:flex shrink-0 h-full">
            <SidebarDashboardNav
              currentSection={currentSection}
              onSelectSection={(sec) => {
                selectSection(sec);
              }}
              lang={lang}
              onOpenThemeModal={() => setIsThemeModalOpen(true)}
              onOpenOfflineModal={() => setIsOfflineModalOpen(true)}
              onOpenGlobalSearch={() => setIsSearchModalOpen(true)}
              onLogoClick={() => {
                selectSection('quran');
              }}
            />
          </div>
        )}

        {/* Main Content Area - Scrollable */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden min-h-0 relative pb-6">
          <Suspense fallback={<div className="flex items-center justify-center py-24 text-[var(--gold)] text-sm">جاري التحميل…</div>}>
          {invalid && <p role="alert" className="m-3 rounded-xl border border-[var(--border2)] bg-[var(--bg2)] p-3 text-sm text-[var(--gold2)]">{lang==='ar'?'هذا الرابط لا يشير إلى سورة أو آية أو صفحة صالحة.':'This link does not point to a valid surah, verse or page.'}</p>}
          {/* If Memorization Test is active */}
          {isMemTestOpen ? (
            <MemTestSection
              lang={lang}
              onBack={goIndex}
            />
          ) : currentPage != null && selectedSurahNumber !== null ? (
            <MushafPager
              key={entry}
              entryPage={currentPage.page}
              entryEdition={currentPage.edition}
              onPageChange={(page,edition,ref)=>navigate({kind:'page',page,edition},ref,true)}
              surah={selectedSurahNumber}
              initialAyah={selectedAyahNumber}
              lang={lang}
              design={mushafDesign}
              fontFamily={(QURAN_FONTS.find(f => f.id === currentQuranFont) || QURAN_FONTS[0]).fontFamily}
              activeSurah={curSurahAudioPlaying.current}
              activeAyah={currentPlayingAyah}
              onBack={goIndex}
              onDesign={showMushafDesigns}
              onVerses={({surah, ayah}) => {rememberMode(false);openVerses(surah,ayah);}}
              onPlay={(surah,ayah) => playAyahAudio(surah,ayah,true)}
            />
          ) : selectedSurahNumber !== null && !['modern', 'mushaf_page'].includes(currentDesignStyle) ? (
            <DesignReader
              design={currentDesignStyle}
              onOpenMushafPages={(ayah) => {rememberMode(true);openPages(selectedSurahNumber,ayah||selectedAyahNumber||1);}}
              onOpenMushafDesigns={showMushafDesigns}
              surahNumber={selectedSurahNumber}
              initialAyahNumber={selectedAyahNumber}
              fontFamily={(QURAN_FONTS.find((f) => f.id === currentQuranFont) || QURAN_FONTS[0]).fontFamily}
              currentPlayingAyah={currentPlayingAyah}
              isPlaying={isPlaying}
              onBack={goIndex}
              onPlaySurah={(sn) => playSurahAudio(sn)}
              onPlayAyah={(sn, an) => playAyahAudio(sn, an)}
              onOpenTafsir={(sn, an, text) => handleOpenTafsir(sn, an, text)}
              onNavigateSurah={sn=>openVerses(sn)}
            />
          ) : selectedSurahNumber !== null ? (
            /* Surah Reader View */
            <SurahView
              onOpenMushafPages={(ayah) => {rememberMode(true);openPages(selectedSurahNumber,ayah||selectedAyahNumber||1);}}
              onOpenMushafDesigns={showMushafDesigns}
              surahNumber={selectedSurahNumber}
              initialAyahNumber={selectedAyahNumber}
              lang={lang}
              reciters={reciters}
              selectedReciter={selectedReciter}
              currentPlayingAyah={currentPlayingAyah}
              isPlaying={isPlaying}
              currentQuranFont={currentQuranFont}
              onBack={goIndex}
              onSelectReciter={(r) => setSelectedReciter(r)}
              onPlaySurah={(sn) => playSurahAudio(sn)}
              onPlayAyah={(sn, an) => playAyahAudio(sn, an)}
              onOpenRepeatModal={(sn) => {
                if(sn!==selectedSurahNumber)openVerses(sn);
                setIsRepeatModalOpen(true);
              }}
              onOpenTafsir={(sn, an, text) => handleOpenTafsir(sn, an, text)}
              onOpenAyahCard={(cardData) => setAyahCardData(cardData)}
              onNavigateSurah={sn=>openVerses(sn)}
            />
          ) : (
            /* Main Sections */
            <>
              {currentSection === 'prayer' && (
                <PrayerSection
                  lang={lang}
                  city={city}
                  country={country}
                  onUpdateLocation={(c, co) => {
                    setCity(c);
                    setCountry(co);
                    localStorage.setItem('mushaf_city', c);
                    localStorage.setItem('mushaf_country', co);
                  }}
                />
              )}

              {currentSection === 'quran' && currentDesignStyle !== 'modern' && (
                <DesignHome
                  design={currentDesignStyle}
                  onSelectSurah={openFromIndex}
                  onSelectSection={(sec) => selectSection(sec)}
                  onOpenGlobalSearch={() => setIsSearchModalOpen(true)}
                  onOpenKhatmah={() => setIsKhatmahModalOpen(true)}
                  onOpenDrawer={() => setIsDrawerMenuOpen(true)}
                />
              )}
              {currentSection === 'ruqyah' && (
                <RuqyahSection
                  reciters={reciters}
                  selectedReciter={selectedReciter}
                  onSelectReciter={(r) => setSelectedReciter(r)}
                />
              )}
              {currentSection === 'quran' && currentDesignStyle === 'modern' && (
                <QuranSection
                  lang={lang}
                  downloadedSurahs={downloadedSurahs}
                  onSelectSurah={openFromIndex}
                  onSelectPage={(page)=>navigate({kind:'page',edition:edition(),page})}
                  onOpenGlobalSearch={() => setIsSearchModalOpen(true)}
                  onOpenMemorizationTest={() => navigate(PRACTICE)}
                  onOpenOfflineManager={() => setIsOfflineModalOpen(true)}
                  onOpenKhatmahModal={() => setIsKhatmahModalOpen(true)}
                  onOpenBookmarks={() => setIsBookmarksOpen(true)}
                  onOpenRepeatModal={(sn) => {
                    if (sn) openVerses(sn);
                    setIsRepeatModalOpen(true);
                  }}
                />
              )}

              {currentSection === 'azkar' && <AzkarSection lang={lang} onOpenRuqyah={() => selectSection('ruqyah')} />}

              {currentSection === 'tasbih' && <TasbihSection lang={lang} />}

              {currentSection === 'asma' && <AsmaSection lang={lang} />}

              {currentSection === 'support' && <SupportSection lang={lang} />}

              {currentSection === 'about' && <AboutSection lang={lang} />}

              {currentSection === 'board' && <LeaderboardSection lang={lang} />}

            </>
          )}
                  </Suspense>
        </main>
      </div>


      {/* Report-a-problem floating button (with a badge when the developer replied) */}
      <div className={isMushafPageOpen ? 'hidden' : 'contents'}><ReportFab audioVisible={audioVisible} onOpen={() => setIsReportOpen(true)} /></div>

      {/* Persistent Floating Audio Player Bar */}
      <AudioPlayerBar
        visible={audioVisible}
        surahName={
          audioSurahInfo
            ? audioSurahInfo[lang as keyof typeof audioSurahInfo] || audioSurahInfo.ar
            : 'تلاوة القرآن الكريم'
        }
        pageAyahLabel={isMushafPageOpen && currentPlayingAyah ? (['ar','fa','ur'].includes(lang) ? `الآية ${toArabicDigits(currentPlayingAyah)}` : `Verse ${currentPlayingAyah}`) : undefined}
        visibleTafsirLabel={isMushafPageOpen && currentPlayingAyah ? (['ar','fa','ur'].includes(lang) ? 'التفسير' : 'Tafsir') : undefined}
        reciter={selectedReciter}
        isPlaying={isPlaying}
        isLoading={isAudioLoading}
        currentTime={audioCurrentTime}
        duration={audioDuration}
        onTogglePlay={toggleAudioPlay}
        onSeek={handleAudioSeek}
        onSkipAyah={handleSkipAyah}
        playbackRate={playbackRate}
        onChangePlaybackRate={setPlaybackRate}
        onOpenRepeat={() => setIsRepeatModalOpen(true)}
        repeatActive={!!repeatSession}
        repeatAyahText={activeRepeatAyahText}
        onOpenTafsir={() => {
          const sn=curSurahAudioPlaying.current, an=curAyahAudioPlaying.current;
          if (sn && an) void getDisplayAyahText(sn,an).catch(()=> '').then(text=>handleOpenTafsir(sn,an,text));
        }}
        onClose={() => {
          if (audioRef.current) audioRef.current.pause();
          setAudioVisible(false);
          setIsPlaying(false);
        }}
      />

      <BookmarksScreen
        open={isBookmarksOpen}
        onClose={() => setIsBookmarksOpen(false)}
        lang={lang}
        onOpenBookmark={(sn, an) => {
          setIsBookmarksOpen(false);
          openVerses(sn, an);
        }}
      />

      {/* While a repeat session runs, the ayah being recited stays in front of him */}
      {repeatSession && !repeatSession.stopped && !isRepeatModalOpen && (
        <div
          className="repeat-now"
          dir="rtl"
          role="button"
          tabIndex={0}
          onClick={() => setIsRepeatModalOpen(true)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setIsRepeatModalOpen(true); }}
        >
          <div className="repeat-now-head">
            <span className="repeat-now-title">
              {['ar', 'fa', 'ur'].includes(lang) ? 'جارٍ التكرار' : 'Repeating'}
              {' · '}
              {SURAHS[(((repeatSession as any).curS || repeatSession.sn || repeatSession.s1 || 1) as number) - 1]?.ar}
            </span>
            <span className="repeat-now-count">
              {repeatSession.rep}/{repeatSession.times}
            </span>
          </div>
          {activeRepeatAyahText ? (
            <p className="repeat-now-ayah font-quran">{activeRepeatAyahText}</p>
          ) : (
            <p className="repeat-now-note">
              {repeatSession.mode === 'surah'
                ? (['ar', 'fa', 'ur'].includes(lang) ? 'تكرار السورة كاملة — اضغط لعرض التفاصيل' : 'Repeating the whole surah — tap for details')
                : (['ar', 'fa', 'ur'].includes(lang) ? 'جاري تحميل الآية…' : 'Loading the verse…')}
            </p>
          )}
        </div>
      )}

      {/* Bottom App Navigation (completely hidden if Top Navbar, Drawer Menu, or Portal Hub layout is selected) */}
      <div
        className={
          currentDesignStyle === 'mushaf_page' ||
          currentDesignStyle === 'drawer' ||
          currentDesignStyle === 'minimal'
            ? 'hidden'
            : currentDesignStyle === 'grid'
            ? 'md:hidden'
            : currentDesignStyle === 'cards'
            ? 'cards-tabbar'
            : 'lg:hidden'
        }
      >
        <BottomNav
          currentSection={currentSection}
          onSelectSection={(sec) => {
            selectSection(sec);
          }}
          lang={lang}
          onOpenMore={() => setIsMoreOpen(true)}
        />
      </div>

      {/* Slide-out Drawer Hamburger Menu */}
      <DrawerMenu
        isOpen={isDrawerMenuOpen}
        onClose={() => setIsDrawerMenuOpen(false)}
        currentSection={currentSection}
        onSelectSection={(sec) => {
          selectSection(sec);
          setIsDrawerMenuOpen(false);
        }}
        lang={lang}
        onOpenThemeModal={() => setIsThemeModalOpen(true)}
        onOpenOfflineModal={() => setIsOfflineModalOpen(true)}
        onOpenGlobalSearch={() => setIsSearchModalOpen(true)}
        onOpenKhatmahModal={() => setIsKhatmahModalOpen(true)}
        onOpenMemTest={() => {
          navigate(PRACTICE);
          setIsDrawerMenuOpen(false);
        }}
        onOpenReport={() => {
          setIsDrawerMenuOpen(false);
          setIsReportOpen(true);
        }}
      />

      <LanguageSheet
        open={isLangSheetOpen}
        onClose={() => setIsLangSheetOpen(false)}
        lang={lang}
        onSelectLang={(code) => setLang(code)}
      />

      <MoreSheet
        open={isMoreOpen}
        onClose={() => setIsMoreOpen(false)}
        lang={lang}
        onSelectSection={(sec) => { setIsMoreOpen(false); selectSection(sec); }}
        onOpenMemTest={() => { setIsMoreOpen(false); navigate(PRACTICE); }}
        onOpenSearch={() => { setIsMoreOpen(false); setIsSearchModalOpen(true); }}
        onOpenBookmarks={() => { setIsMoreOpen(false); setIsBookmarksOpen(true); }}
        onOpenTheme={() => { setIsMoreOpen(false); setIsThemeModalOpen(true); }}
        onOpenOffline={() => { setIsMoreOpen(false); setIsOfflineModalOpen(true); }}
      />

      {/* إبلاغ عن مشكلة / بلاغاتي */}
      <ReportCenter open={isReportOpen} onClose={() => setIsReportOpen(false)} initialSection={sectionLabelFor(currentSection, audioVisible)} />

      {/* Theme & Design Picker Modal */}
      <ThemeModal
        isOpen={isThemeModalOpen}
        initialTab={themeEntry}
        currentMushafDesign={mushafDesign}
        onSelectMushafDesign={setMushafDesign}
        currentThemeId={currentTheme}
        currentDesignStyle={currentDesignStyle}
        currentQuranFont={currentQuranFont}
        onSelectTheme={(themeId) => {
          setCurrentTheme(themeId);
          const t = THEMES.find((x) => x.id === themeId);
          if (t?.design) setCurrentDesignStyle(t.design);
        }}
        onSelectDesignStyle={(designId) => {
          setCurrentDesignStyle(designId);
        }}
        onSelectQuranFont={(fontId) => {
          setCurrentQuranFont(fontId);
          localStorage.setItem('quran_font_family', fontId);
        }}
        onClose={() => {setIsThemeModalOpen(false);setThemeEntry('designs');}}
        lang={lang}
      />

      {/* Quran Khatmah Goal Planner Modal */}
      <KhatmahModal
        isOpen={isKhatmahModalOpen}
        onClose={() => setIsKhatmahModalOpen(false)}
        lang={lang}
      />

      {/* Visual Ayah Card Studio & Export Modal */}
      <AyahCardModal
        isOpen={!!ayahCardData}
        onClose={() => setAyahCardData(null)}
        data={ayahCardData}
        lang={lang}
      />

      {/* Ambient Nature Focus Soundscapes (Rain, Birds, Waves, Breeze) */}
      <div className={isMushafPageOpen ? 'hidden' : 'contents'}><AmbientFocusAudio lang={lang} /></div>

      {/* Multilingual Tafsir & Translation Modal */}
      <TafsirModal
        isOpen={tafsirState.isOpen}
        surahNumber={tafsirState.surahNumber}
        ayahNumber={tafsirState.ayahNumber}
        surahName={
          tafsirSurahInfo
            ? String(tafsirSurahInfo[lang as keyof typeof tafsirSurahInfo] || tafsirSurahInfo.ar)
            : ''
        }
        ayahArabicText={tafsirState.ayahArabicText}
        initialTafsirText={tafsirState.tafsirText}
        initialSourceSlug={tafsirState.sourceSlug}
        lang={lang}
        onPlayAyah={() => {
          if (tafsirState.surahNumber && tafsirState.ayahNumber) {
            playAyahAudio(tafsirState.surahNumber, tafsirState.ayahNumber, isMushafPageOpen);
          }
        }}
        onClose={() => setTafsirState((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* Repeat Recitation Modal */}
      <RepeatModal
        isOpen={isRepeatModalOpen}
        currentSurahNumber={selectedSurahNumber || 1}
        reciters={reciters}
        selectedReciter={selectedReciter}
        activeSession={repeatSession}
        isPaused={repeatPaused}
        activeAyahText={activeRepeatAyahText}
        onStartSession={handleStartRepeat}
        onTogglePause={handleToggleRepeatPause}
        onStopSession={handleStopRepeat}
        onClose={() => setIsRepeatModalOpen(false)}
        lang={lang}
      />

      {/* Global Quran Search Modal */}
      <GlobalSearchModal
        isOpen={isSearchModalOpen}
        onClose={() => setIsSearchModalOpen(false)}
        lang={lang}
        onSelectAyahResult={(surahNum, ayahNum) => {
          openVerses(surahNum,ayahNum);
          setCurrentPlayingAyah(ayahNum);
          playAyahAudio(surahNum, ayahNum);
        }}
      />

      {/* Offline Storage & Downloads Manager Modal */}
      <OfflineManagerModal
        isOpen={isOfflineModalOpen}
        onClose={() => setIsOfflineModalOpen(false)}
        lang={lang}
        isOnline={navigator.onLine}
        onDownloadedChange={(list) => setDownloadedSurahs(list)}
      />
    </div>
  );
};
export default App;
