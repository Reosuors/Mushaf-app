import React, { useState, useEffect } from 'react';
import {
  ReadingProgressData,
  loadReadingProgress,
  saveReadingProgress,
  calculateTotalReadAyahsCount,
  calculateQuranCompletionPercentage,
  TOTAL_QURAN_AYAHS,
  TOTAL_QURAN_SURAHS,
} from '../utils/readingProgress';
import { TRANSLATIONS } from '../data/translations';
import { getUIStrings } from '../utils/uiTranslations';
import { toArabicDigits } from '../utils/quranText';
import {
  Bookmark,
  Flame,
  ArrowRight,
  ArrowLeft,
  Play,
  Trash2,
} from 'lucide-react';

interface ReadingProgressTrackerProps {
  lang: string;
  onResumeReading?: (surahNumber: number, ayahNumber: number) => void;
  onResumeLastRead?: (surahNumber: number, ayahNumber: number) => void;
  onSelectBookmark?: (surahNumber: number, ayahNumber: number) => void;
  onOpenAllBookmarks?: () => void;
  /** the picture puts continue-reading in its own card below the khatma card */
  showContinue?: boolean;
}

export const ReadingProgressTracker: React.FC<ReadingProgressTrackerProps> = ({
  lang,
  onResumeReading,
  onResumeLastRead,
  onSelectBookmark,
  onOpenAllBookmarks,
  showContinue = true,
}) => {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.ar;
  const isRtl = lang === 'ar' || lang === 'ur' || lang === 'fa';
  const ui = getUIStrings(lang);

  const [progress, setProgress] = useState<ReadingProgressData>(loadReadingProgress());
  const [activeTab, setActiveTab] = useState<'overview' | 'bookmarks'>('overview');

  const handleNavigate = (surahNumber: number, ayahNumber: number) => {
    if (typeof onResumeReading === 'function') {
      onResumeReading(surahNumber, ayahNumber);
    } else if (typeof onResumeLastRead === 'function') {
      onResumeLastRead(surahNumber, ayahNumber);
    } else if (typeof onSelectBookmark === 'function') {
      onSelectBookmark(surahNumber, ayahNumber);
    }
  };

  useEffect(() => {
    const handleUpdate = () => setProgress(loadReadingProgress());
    window.addEventListener('mushaf_reading_progress_updated', handleUpdate);
    return () => window.removeEventListener('mushaf_reading_progress_updated', handleUpdate);
  }, []);

  const totalReadAyahs = calculateTotalReadAyahsCount(progress);
  const completionPercentage = calculateQuranCompletionPercentage(progress);
  const completedSurahsCount = progress.completedSurahs.length;
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const handleDeleteBookmark = (bmId: string) => {
    const updated = {
      ...progress,
      bookmarks: progress.bookmarks.filter((b) => b.id !== bmId),
    };
    saveReadingProgress(updated);
    setProgress(updated);
  };

  return (
    <div className="mq-progress bg-[var(--bg2)] border border-[var(--border2)] rounded-[22px] p-4 sm:p-5 shadow-md space-y-3.5 relative overflow-hidden">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="mq-progress-head flex items-center gap-2.5 min-w-0">
          <div className="mq-ring shrink-0" aria-hidden="true">
            <svg viewBox="0 0 44 44">
              <circle cx="22" cy="22" r="18.5" className="mq-ring-track" />
              <circle
                cx="22"
                cy="22"
                r="18.5"
                className="mq-ring-fill"
                strokeDasharray={`${Math.max(1.5, (completionPercentage / 100) * 116.2)} 116.2`}
              />
            </svg>
            <span className="mq-ring-label tabular-nums">{completionPercentage}%</span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-amiri text-base sm:text-lg font-bold text-[var(--gold2)] leading-none">
                {isRtl ? 'متابعة التلاوة والختمة' : `${t.navQuran || 'Quran'} · ${ui.khatmas}`}
              </h3>
              <span className="mq-pct-pill text-[0.68rem] px-2 py-0.5 rounded-full bg-[var(--gold)]/15 border border-[var(--gold)]/30 text-[var(--gold2)] font-bold tabular-nums">
                {completionPercentage}%
              </span>
            </div>
            <p className="text-[0.68rem] text-[var(--text3)] mt-1 tabular-nums">
              {completedSurahsCount}/{TOTAL_QURAN_SURAHS} {isRtl ? 'سورة' : 'surahs'} · {totalReadAyahs.toLocaleString()} / {TOTAL_QURAN_AYAHS.toLocaleString()} {ui.ayahsUnit}
              {progress.streakDays > 0 && (
                <span className="inline-flex items-center gap-0.5 text-amber-400 ms-2 font-bold">
                  <Flame className="w-3 h-3 fill-amber-400" />
                  {progress.streakDays}
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Overview / Bookmarks Pill Switch */}
        <div className="flex items-center bg-transparent p-0.5 rounded-full border border-[var(--gold)]/25 gap-0.5 text-[0.7rem]">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-3 py-1 rounded-full font-bold transition-all cursor-pointer border ${
              activeTab === 'overview'
                ? 'bg-[var(--gold)]/16 text-[var(--gold2)] border-[var(--gold)]/50'
                : 'text-[var(--text2)] border-transparent hover:text-[var(--text)]'
            }`}
          >
            {isRtl ? 'المتابعة' : 'Resume'}
          </button>
          <button
            onClick={() => setActiveTab('bookmarks')}
            className={`px-3 py-1 rounded-full font-bold transition-all cursor-pointer flex items-center gap-1 border ${
              activeTab === 'bookmarks'
                ? 'bg-[var(--gold)]/16 text-[var(--gold2)] border-[var(--gold)]/50'
                : 'text-[var(--text2)] border-transparent hover:text-[var(--text)]'
            }`}
          >
            <Bookmark className="w-3 h-3" />
            <span>
              {isRtl ? 'العلامات' : 'Bookmarks'} ({progress.bookmarks.length})
            </span>
          </button>
        </div>
      </div>

      {/* Hairline Gilded Progress Bar */}
      <div className="w-full h-1.5 bg-[var(--bg3)] rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-l from-[var(--gold2)] to-[var(--gold)] rounded-full transition-all duration-500"
          style={{ width: `${Math.max(2, completionPercentage)}%` }}
        />
      </div>

      {activeTab === 'overview' ? (
        showContinue ? (
        progress.lastRead ? (
          <div
            onClick={() => handleNavigate(progress.lastRead!.surahNumber, progress.lastRead!.ayahNumber)}
            className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[var(--bg3)]/70 border border-[var(--gold)]/25 hover:border-[var(--gold)]/60 transition-all cursor-pointer group active:scale-[0.99]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[var(--gold)] to-[var(--gold2)] text-black flex items-center justify-center shrink-0 shadow-sm">
                <Play className="w-4 h-4 fill-black" />
              </div>
              <div className="min-w-0">
                <div className="text-[0.65rem] text-[var(--gold)] font-bold">
                  {isRtl ? 'آخر موضع للقراءة' : 'Continue Reading'}
                </div>
                <div className="font-amiri text-base font-bold text-[var(--text)] truncate">
                  {isRtl
                    ? `سورة ${progress.lastRead.surahNameAr} · الآية ${toArabicDigits(progress.lastRead.ayahNumber)}`
                    : `Surah ${progress.lastRead.surahNameEn} · Ayah ${progress.lastRead.ayahNumber}`}
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--gold)]/15 border border-[var(--gold)]/35 text-[var(--gold2)] text-xs font-bold shrink-0 group-hover:bg-[var(--gold)] group-hover:text-black transition-all">
              <span>{isRtl ? 'أكمل' : 'Resume'}</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </span>
          </div>
        ) : (
          <div
            onClick={() => handleNavigate(1, 1)}
            className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[var(--bg3)]/55 border border-[var(--border2)] hover:border-[var(--gold)]/45 transition-all cursor-pointer group"
          >
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--text)]">
                {isRtl ? 'ابدأ تلاوتك من سورة الفاتحة' : 'Begin reading from Surah Al-Fatihah'}
              </div>
              <div className="text-[0.68rem] text-[var(--text3)] mt-0.5">
                {isRtl ? 'يُحفظ موضع قراءتك تلقائياً مع التمرير' : 'Your reading position saves automatically'}
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--gold)] text-black text-xs font-extrabold shrink-0">
              <span>{isRtl ? 'ابدأ الآن' : 'Start'}</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </span>
          </div>
        )
) : null
      ) : (
        <div className="space-y-2 max-h-56 overflow-y-auto pe-1">
          {onOpenAllBookmarks && (
            <button
              type="button"
              onClick={onOpenAllBookmarks}
              className="w-full mb-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[var(--gold)]/12 border border-[var(--gold)]/35 text-[var(--gold2)] text-[0.72rem] font-bold cursor-pointer"
            >
              {isRtl ? 'عرض كل العلامات المرجعية' : 'Open all bookmarks'}
              <ArrowIcon className="w-3.5 h-3.5" />
            </button>
          )}
          {progress.bookmarks.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--text3)] bg-[var(--bg3)]/40 rounded-2xl border border-[var(--border2)]">
              {isRtl
                ? 'لا توجد علامات مرجعية محفوظة بعد — اضغط على أيقونة العلامة بجانب أي آية لحفظها.'
                : 'No bookmarks saved yet — tap the bookmark icon on any ayah to save it.'}
            </div>
          ) : (
            progress.bookmarks.map((bm) => (
              <div
                key={bm.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg3)]/70 border border-[var(--border2)] hover:border-[var(--gold)]/45 transition-all"
              >
                <button
                  onClick={() => handleNavigate(bm.surahNumber, bm.ayahNumber)}
                  className="flex-1 min-w-0 text-start cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-amiri text-sm font-bold text-[var(--gold2)]">
                      {isRtl
                        ? `سورة ${bm.surahNameAr} · آية ${toArabicDigits(bm.ayahNumber)}`
                        : `${bm.surahNameEn} · Ayah ${bm.ayahNumber}`}
                    </span>
                  </div>
                  {bm.ayahSnippet && (
                    <p className="font-quran text-xs text-[var(--text2)] truncate mt-0.5 dir-rtl">
                      {bm.ayahSnippet}
                    </p>
                  )}
                </button>
                <button
                  onClick={() => handleDeleteBookmark(bm.id)}
                  className="w-7 h-7 rounded-lg bg-[var(--bg2)] border border-[var(--border2)] text-[var(--text3)] hover:text-red-400 flex items-center justify-center shrink-0 cursor-pointer"
                  title={isRtl ? 'حذف العلامة' : 'Delete bookmark'}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

/** Continue-reading card, on its own below the khatma card as in the picture. */
export const ContinueReadingCard: React.FC<{
  lang: string;
  onResumeReading?: (surahNumber: number, ayahNumber: number) => void;
}> = ({ lang, onResumeReading }) => {
  const isRtl = lang === 'ar' || lang === 'ur' || lang === 'fa';
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;
  const [progress, setProgress] = useState<ReadingProgressData>(loadReadingProgress());
  const handleNavigate = (surahNumber: number, ayahNumber: number) => {
    if (typeof onResumeReading === 'function') onResumeReading(surahNumber, ayahNumber);
  };
  useEffect(() => {
    const handleUpdate = () => setProgress(loadReadingProgress());
    window.addEventListener('mushaf_reading_progress_updated', handleUpdate);
    return () => window.removeEventListener('mushaf_reading_progress_updated', handleUpdate);
  }, []);

  return (
    <div className="mq-continue-card bg-[var(--bg2)] border border-[var(--border2)] rounded-[22px] p-3 shadow-md">
        {progress.lastRead ? (
          <div
            onClick={() => handleNavigate(progress.lastRead!.surahNumber, progress.lastRead!.ayahNumber)}
            className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[var(--bg3)]/70 border border-[var(--gold)]/25 hover:border-[var(--gold)]/60 transition-all cursor-pointer group active:scale-[0.99]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[var(--gold)] to-[var(--gold2)] text-black flex items-center justify-center shrink-0 shadow-sm">
                <Play className="w-4 h-4 fill-black" />
              </div>
              <div className="min-w-0">
                <div className="text-[0.65rem] text-[var(--gold)] font-bold">
                  {isRtl ? 'آخر موضع للقراءة' : 'Continue Reading'}
                </div>
                <div className="font-amiri text-base font-bold text-[var(--text)] truncate">
                  {isRtl
                    ? `سورة ${progress.lastRead.surahNameAr} · الآية ${toArabicDigits(progress.lastRead.ayahNumber)}`
                    : `Surah ${progress.lastRead.surahNameEn} · Ayah ${progress.lastRead.ayahNumber}`}
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--gold)]/15 border border-[var(--gold)]/35 text-[var(--gold2)] text-xs font-bold shrink-0 group-hover:bg-[var(--gold)] group-hover:text-black transition-all">
              <span>{isRtl ? 'أكمل' : 'Resume'}</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </span>
          </div>
        ) : (
          <div
            onClick={() => handleNavigate(1, 1)}
            className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[var(--bg3)]/55 border border-[var(--border2)] hover:border-[var(--gold)]/45 transition-all cursor-pointer group"
          >
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--text)]">
                {isRtl ? 'ابدأ تلاوتك من سورة الفاتحة' : 'Begin reading from Surah Al-Fatihah'}
              </div>
              <div className="text-[0.68rem] text-[var(--text3)] mt-0.5">
                {isRtl ? 'يُحفظ موضع قراءتك تلقائياً مع التمرير' : 'Your reading position saves automatically'}
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--gold)] text-black text-xs font-extrabold shrink-0">
              <span>{isRtl ? 'ابدأ الآن' : 'Start'}</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </span>
          </div>
        )}
    </div>
  );
};
