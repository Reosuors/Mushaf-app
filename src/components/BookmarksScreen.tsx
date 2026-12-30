import React, { useEffect, useState } from 'react';
import { ArrowRight, ArrowLeft, Bookmark, Trash2, X, Play } from 'lucide-react';
import {
  loadReadingProgress,
  saveReadingProgress,
  type BookmarkItem,
} from '../utils/readingProgress';
import { toArabicDigits } from '../utils/quranText';
import { hapticFeedback } from '../utils/haptics';

interface BookmarksScreenProps {
  open: boolean;
  onClose: () => void;
  onOpenBookmark: (surahNumber: number, ayahNumber: number) => void;
  lang: string;
}

/** Bookmarks, laid out like the reference mockup: a dark header with the title
 *  and a delete-all action, then gold-framed cards for every saved ayah. */
export const BookmarksScreen: React.FC<BookmarksScreenProps> = ({
  open,
  onClose,
  onOpenBookmark,
  lang,
}) => {
  const isRtl = lang === 'ar' || lang === 'ur' || lang === 'fa';
  const [items, setItems] = useState<BookmarkItem[]>([]);

  useEffect(() => {
    if (!open) return;
    setItems(loadReadingProgress().bookmarks || []);
  }, [open]);

  const persist = (next: BookmarkItem[]) => {
    const data = loadReadingProgress();
    saveReadingProgress({ ...data, bookmarks: next });
    setItems(next);
  };

  const remove = (id: string) => {
    hapticFeedback.medium();
    persist(items.filter((b) => b.id !== id));
  };

  const removeAll = () => {
    hapticFeedback.success();
    persist([]);
  };

  if (!open) return null;

  const Back = isRtl ? ArrowRight : ArrowLeft;

  return (
    <div className="bm-screen" data-lg-skip="1" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="bm-head">
        <button type="button" className="bm-icon" onClick={onClose} aria-label={isRtl ? 'رجوع' : 'Back'}>
          <Back className="w-[18px] h-[18px]" />
        </button>
        <h2 className="bm-title font-amiri">
          <Bookmark className="w-[18px] h-[18px]" />
          {isRtl ? 'العلامات المرجعية' : 'Bookmarks'}
        </h2>
        <button
          type="button"
          className="bm-icon"
          onClick={removeAll}
          disabled={!items.length}
          aria-label={isRtl ? 'حذف كل العلامات' : 'Delete all bookmarks'}
        >
          <Trash2 className="w-[17px] h-[17px]" />
        </button>
      </div>

      {items.length === 0 ? (
        <div className="bm-empty">
          <Bookmark className="w-7 h-7" />
          <p>
            {isRtl
              ? 'لا توجد علامات محفوظة بعد. اضغط أيقونة العلامة بجانب أي آية لحفظها.'
              : 'No bookmarks yet. Tap the bookmark icon beside any verse to save it.'}
          </p>
        </div>
      ) : (
        <div className="bm-list">
          {items
            .slice()
            .sort((a, b) => b.timestamp - a.timestamp)
            .map((bm) => (
              <div key={bm.id} className="bm-card">
                <button
                  type="button"
                  className="bm-medallion"
                  onClick={() => {
                    hapticFeedback.navigation();
                    onOpenBookmark(bm.surahNumber, bm.ayahNumber);
                  }}
                  aria-label={isRtl ? 'افتح العلامة' : 'Open bookmark'}
                >
                  <span className="bm-medallion-num">{toArabicDigits(bm.surahNumber)}</span>
                  <Play className="bm-medallion-play w-3 h-3 fill-current" />
                </button>

                <button
                  type="button"
                  className="bm-body"
                  onClick={() => {
                    hapticFeedback.navigation();
                    onOpenBookmark(bm.surahNumber, bm.ayahNumber);
                  }}
                >
                  <span className="bm-surah font-amiri">
                    {isRtl ? `سورة ${bm.surahNameAr}` : bm.surahNameEn}
                  </span>
                  <span className="bm-meta">
                    {isRtl
                      ? `آية ${toArabicDigits(bm.ayahNumber)}`
                      : `Ayah ${bm.ayahNumber}`}
                    {' · '}
                    {new Date(bm.timestamp).toLocaleDateString(isRtl ? 'ar-EG' : 'en-GB', {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </span>
                  {bm.textSnippet && <span className="bm-snippet font-quran">{bm.textSnippet}</span>}
                </button>

                <button
                  type="button"
                  className="bm-delete"
                  onClick={() => remove(bm.id)}
                  aria-label={isRtl ? 'حذف العلامة' : 'Delete bookmark'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
        </div>
      )}
    </div>
  );
};
