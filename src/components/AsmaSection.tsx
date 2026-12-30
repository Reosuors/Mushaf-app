import React, { useRef, useState } from 'react';
import { ASMA } from '../data/asma';
import { AsmaItem } from '../types';
import { TRANSLATIONS } from '../data/translations';
import { toArabicDigits } from '../utils/quranText';
import { Search, Play, Star, SlidersHorizontal, Hash, ArrowDownAZ } from 'lucide-react';

interface AsmaSectionProps {
  lang: string;
}

/** The hijri day the header already shows, so "today" here matches it. */
function todayHijri(): { day: number; text: string } {
  const cached = (typeof localStorage !== 'undefined' && localStorage.getItem('cached_hijri')) || '';
  const parts = cached.split(' ');
  const day = parseInt(parts[0] || '', 10);
  return { day: Number.isFinite(day) && day > 0 ? day : 1, text: parts.slice(1).join(' ') };
}

export const AsmaSection: React.FC<AsmaSectionProps> = ({ lang }) => {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.ar;
  const isRtl = lang === 'ar' || lang === 'ur' || lang === 'fa';
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedName, setSelectedName] = useState<AsmaItem | null>(null);
  const [sortOpen, setSortOpen] = useState(false);
  const [sort, setSort] = useState<'num' | 'alpha'>('num');
  const heroRef = useRef<HTMLDivElement | null>(null);

  const hijri = todayHijri();
  const dayName = ASMA[(hijri.day - 1) % ASMA.length] || ASMA[0];

  const filteredNames = ASMA.filter((item) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      item.ar.includes(q) ||
      (item.en && item.en.toLowerCase().includes(q)) ||
      (item.tr && item.tr.toLowerCase().includes(q)) ||
      item.n.toString() === q
    );
  }).sort((a, b) => (sort === 'alpha' ? (a.en || '').localeCompare(b.en || '') : a.n - b.n));

  const handleSpeakName = (name: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(name);
      utterance.lang = 'ar-SA';
      utterance.rate = 0.85;
      window.speechSynthesis.speak(utterance);
    }
  };

  const getMeaning = (item: AsmaItem) => {
    if (lang === 'ar') return item.meaning?.ar || '';
    if (lang === 'ur') return item.meaning?.ur || item.meaning?.en || '';
    if (lang === 'bn') return item.meaning?.bn || item.meaning?.en || '';
    return item.meaning?.en || item.meaning?.ar || '';
  };

  const hero = selectedName || dayName;

  const pickName = (item: AsmaItem) => {
    setSelectedName(item);
    const el = heroRef.current;
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="asma max-w-3xl mx-auto p-3.5 sm:p-6 pb-28 space-y-4 animate-fade-in" dir="rtl">
      {/* His hero card: the name in its ornamented medallion, its meaning beside it */}
      <div className="asma-hero" ref={heroRef}>
        <span className="asma-hero-orn" aria-hidden="true">✦</span>

        <div className="asma-hero-top">
          <span className="asma-pill asma-pill-star">
            <span>{isRtl ? 'اسم اليوم' : "Today's Name"}</span>
            <Star className="w-3 h-3" />
          </span>
          <span className="asma-pill">
            {isRtl ? `اليوم ${toArabicDigits(hijri.day)}${hijri.text ? ` • ${hijri.text}` : ''}` : `Day ${hijri.day}`}
          </span>
        </div>

        <div className="asma-hero-body">
          <div className="asma-hero-text">
            <div className="asma-latin" dir="ltr">{hero.en}</div>
            <p className="asma-meaning">{getMeaning(hero)}</p>
            {hero.tr && hero.tr !== hero.en && (
              <div className="asma-mean-en" dir="ltr">{hero.tr}</div>
            )}
            <button className="asma-listen" onClick={() => handleSpeakName(hero.ar)}>
              <span>{isRtl ? 'تدبر واستماع' : 'Reflect & Listen'}</span>
              <Play className="w-3.5 h-3.5 fill-current" />
            </button>
          </div>

          <div className="asma-medallion">
            <svg className="asma-medallion-art" viewBox="0 0 120 120" aria-hidden="true">
              <g fill="none" stroke="currentColor" strokeWidth="0.6">
                <path d="M60 8 74 32 100 24 92 50 116 60 92 70 100 96 74 88 60 112 46 88 20 96 28 70 4 60 28 50 20 24 46 32Z" />
                <path d="M60 20 84 60 60 100 36 60Z" />
                <circle cx="60" cy="60" r="26" strokeDasharray="2 4" />
              </g>
            </svg>
            <span className="asma-medallion-name font-quran">{hero.ar}</span>
          </div>
        </div>

        <span className="asma-wave" aria-hidden="true" />
      </div>

      {/* His search row, with a working sort control */}
      <div className="asma-search">
        <button
          type="button"
          className={`asma-filter ${sortOpen ? 'asma-filter-on' : ''}`}
          onClick={() => setSortOpen((v) => !v)}
          aria-label={isRtl ? 'ترتيب الأسماء' : 'Sort the names'}
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--gold)]/70 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.asmaSearchPh}
            className="w-full bg-[var(--bg)]/80 border border-[var(--border2)] text-[var(--text)] placeholder:text-[var(--text3)] ps-10 pe-8 py-2.5 rounded-2xl text-xs sm:text-sm outline-none focus:border-[var(--gold)]"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute end-3 top-1/2 -translate-y-1/2 text-xs text-[var(--text3)] hover:text-[var(--text)] cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {sortOpen && (
        <div className="asma-sort">
          <button className={`asma-sort-btn ${sort === 'num' ? 'on' : ''}`} onClick={() => { setSort('num'); setSortOpen(false); }}>
            <Hash className="w-3.5 h-3.5" />
            <span>{isRtl ? toArabicDigits(99) : '99'}</span>
          </button>
          <button className={`asma-sort-btn ${sort === 'alpha' ? 'on' : ''}`} onClick={() => { setSort('alpha'); setSortOpen(false); }}>
            <ArrowDownAZ className="w-3.5 h-3.5" />
            <span>A–Z</span>
          </button>
        </div>
      )}

      {/* His section line: the title with its underline, the hint, and how many */}
      <div className="asma-sec">
        <div className="asma-sec-title">
          <span className="asma-sec-head">{isRtl ? 'جميع الأسماء' : 'All the Names'}</span>
          <span className="asma-sec-sub">{isRtl ? 'اضغط على أي اسم للتدبر والاستماع' : 'Tap any Name to reflect on its meaning'}</span>
        </div>
        <span className="asma-pill asma-pill-star">
          <span>{isRtl ? `${toArabicDigits(ASMA.length)} اسمًا` : `${ASMA.length} names`}</span>
          <Star className="w-3 h-3" />
        </span>
      </div>

      {/* His two-column name cards */}
      <div className="asma-grid">
        {filteredNames.map((item) => (
          <button
            key={item.n}
            onClick={() => pickName(item)}
            className={`asma-card ${hero.n === item.n ? 'asma-card-on' : ''}`}
          >
            <span className="asma-num">{isRtl ? toArabicDigits(item.n) : item.n}</span>
            <span className="asma-ar font-quran">{item.ar}</span>
            <span className="asma-en" dir="ltr">{item.en}</span>
            <span className="asma-tr" dir="ltr">{item.tr}</span>
            <span className="asma-chev" aria-hidden="true">‹</span>
          </button>
        ))}
      </div>

      {filteredNames.length === 0 && (
        <div className="py-14 text-center text-xs text-[var(--text3)] bg-[var(--bg2)] rounded-3xl border border-[var(--border2)]">
          {isRtl ? 'لا توجد نتائج' : 'No results'}
        </div>
      )}
    </div>
  );
};
