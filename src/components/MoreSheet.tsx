import React from 'react';
import { X, Shield, Sparkles, Trophy, Heart, Info, Brain, Search, Bookmark, Palette, HardDrive } from 'lucide-react';
import type { Section } from '../types';

interface MoreSheetProps {
  open: boolean;
  onClose: () => void;
  lang: string;
  onSelectSection: (section: Section) => void;
  onOpenMemTest: () => void;
  onOpenSearch: () => void;
  onOpenBookmarks: () => void;
  onOpenTheme: () => void;
  onOpenOffline?: () => void;
}

/** Everything the five-entry bar does not carry, in one sheet. */
export const MoreSheet: React.FC<MoreSheetProps> = ({
  open, onClose, lang, onSelectSection, onOpenMemTest, onOpenSearch, onOpenBookmarks, onOpenTheme, onOpenOffline,
}) => {
  if (!open) return null;
  const isRtl = lang === 'ar' || lang === 'ur' || lang === 'fa';

  const sections: { id: Section; label: string; Icon: typeof Shield }[] = [
    { id: 'ruqyah', label: isRtl ? 'الرقية الشرعية' : 'Ruqyah', Icon: Shield },
    { id: 'asma', label: isRtl ? 'الأسماء الحسنى' : 'Names of Allah', Icon: Sparkles },
    { id: 'board', label: isRtl ? 'لوحة الختمات' : 'Khatmas', Icon: Trophy },
    { id: 'support', label: isRtl ? 'ادعمنا' : 'Support', Icon: Heart },
    { id: 'about', label: isRtl ? 'عن التطبيق' : 'About', Icon: Info },
  ];

  const actions: { label: string; Icon: typeof Shield; run: () => void }[] = [
    { label: isRtl ? 'الحفظ' : 'Memorise', Icon: Brain, run: onOpenMemTest },
    { label: isRtl ? 'بحث الآيات' : 'Search', Icon: Search, run: onOpenSearch },
    { label: isRtl ? 'العلامات' : 'Bookmarks', Icon: Bookmark, run: onOpenBookmarks },
    { label: isRtl ? 'المظهر والخط' : 'Theme', Icon: Palette, run: onOpenTheme },
    ...(onOpenOffline
      ? [{ label: isRtl ? 'التحميل والأوفلاين' : 'Offline', Icon: HardDrive, run: onOpenOffline }]
      : []),
  ];

  const go = (fn: () => void) => { onClose(); fn(); };

  return (
    <div className="more-scrim" onClick={onClose}>
      <div className="more-sheet" onClick={(e) => e.stopPropagation()} dir={isRtl ? 'rtl' : 'ltr'}>
        <div className="more-head">
          <span className="more-title">{isRtl ? 'المزيد' : 'More'}</span>
          <button type="button" className="more-close" onClick={onClose} aria-label={isRtl ? 'إغلاق' : 'Close'}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="more-grid">
          {sections.map(({ id, label, Icon }) => (
            <button key={id} type="button" className="more-item" onClick={() => go(() => onSelectSection(id))}>
              <span className="more-ic"><Icon className="w-5 h-5" /></span>
              <span className="more-label">{label}</span>
            </button>
          ))}
        </div>

        <div className="more-sep" />

        <div className="more-grid">
          {actions.map(({ label, Icon, run }) => (
            <button key={label} type="button" className="more-item" onClick={() => go(run)}>
              <span className="more-ic"><Icon className="w-5 h-5" /></span>
              <span className="more-label">{label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
