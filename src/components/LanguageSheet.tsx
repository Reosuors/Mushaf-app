import React, { useMemo, useState } from 'react';
import { X, Search, Check, Globe } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';
import { hapticFeedback } from '../utils/haptics';

interface LanguageSheetProps {
  open: boolean;
  onClose: () => void;
  lang: string;
  onSelectLang: (code: string) => void;
}

/** The picture's language picker: a black and gold sheet over the dimmed home. */
export const LanguageSheet: React.FC<LanguageSheetProps> = ({ open, onClose, lang, onSelectLang }) => {
  const [q, setQ] = useState('');
  const isRtl = lang === 'ar' || lang === 'ur' || lang === 'fa';

  const languages = useMemo(
    () =>
      Object.entries(TRANSLATIONS).map(([code, d]: [string, any]) => ({
        code,
        name: d.name || code,
        flag: d.flag || '🌐',
      })),
    []
  );

  const filtered = languages.filter(
    (l) => l.name.toLowerCase().includes(q.toLowerCase()) || l.code.toLowerCase().includes(q.toLowerCase())
  );

  if (!open) return null;

  return (
    <div className="lang-scrim" onClick={onClose}>
      <div className="lang-sheet" dir={isRtl ? 'rtl' : 'ltr'} onClick={(e) => e.stopPropagation()}>
        <div className="lang-handle" aria-hidden="true" />

        <div className="lang-head">
          <button type="button" className="lang-head-ic" onClick={onClose} aria-label={isRtl ? 'إغلاق' : 'Close'}>
            <X className="w-[18px] h-[18px]" />
          </button>

          <div className="lang-title-wrap">
            <div className="lang-title">{isRtl ? 'اختيار اللغة' : 'Choose Language'}</div>
            <div className="lang-sub">{isRtl ? 'اختر لغة واجهة التطبيق' : 'Pick the app interface language'}</div>
          </div>

          <span className="lang-head-ic lang-head-ic-gold" aria-hidden="true">
            <Globe className="w-[18px] h-[18px]" />
          </span>
        </div>

        <div className="lang-search">
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={isRtl ? 'بحث عن لغة...' : 'Search a language...'}
            className="lang-search-input"
          />
          <Search className="lang-search-ic w-[18px] h-[18px]" />
        </div>

        <div className="lang-list">
          {filtered.map((l) => {
            const active = l.code === lang;
            return (
              <button
                key={l.code}
                type="button"
                className={`lang-row ${active ? 'lang-row-on' : ''}`}
                onClick={() => {
                  hapticFeedback.tap();
                  onSelectLang(l.code);
                  onClose();
                }}
              >
                <span className="lang-flag">{l.flag}</span>
                <span className="lang-name">{l.name}</span>
                {active && (
                  <span className="lang-check lang-check-on">
                    <Check className="w-[15px] h-[15px] stroke-[3]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
