import React from 'react';
import { Section } from '../types';
import { TRANSLATIONS } from '../data/translations';
import {
  X,
  Search,
  Palette,
  HardDrive,
  Brain,
  MessageSquare,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { MihrabBackdrop, MushafLogoEmblem, SectionIcon } from './IslamicOrnaments';
import { hapticFeedback } from '../utils/haptics';

interface DrawerMenuProps {
  isOpen: boolean;
  onClose: () => void;
  currentSection: Section;
  onSelectSection: (section: Section) => void;
  lang: string;
  onOpenThemeModal: () => void;
  onOpenOfflineModal: () => void;
  onOpenGlobalSearch: () => void;
  onOpenMemTest: () => void;
  onOpenKhatmahModal?: () => void;
  onOpenReport?: () => void;
}

/** The picture's side drawer: gold emblem header, 2x2 quick actions,
    grouped rows with gilt icon squares, utilities at the foot. */
export const DrawerMenu: React.FC<DrawerMenuProps> = ({
  isOpen,
  onClose,
  currentSection,
  onSelectSection,
  lang,
  onOpenThemeModal,
  onOpenOfflineModal,
  onOpenGlobalSearch,
  onOpenMemTest,
  onOpenKhatmahModal,
  onOpenReport,
}) => {
  if (!isOpen) return null;

  const t = TRANSLATIONS[lang] || TRANSLATIONS.ar;
  const isRtl = lang === 'ar' || lang === 'ur' || lang === 'fa';
  const ArrowIcon = isRtl ? ChevronLeft : ChevronRight;

  const rows: Record<string, { label: string; desc: string }> = {
    quran: { label: t.navQuran || 'القرآن', desc: isRtl ? 'تلاوة، تفسير، وعلامات' : 'Recitation, tafsir & bookmarks' },
    prayer: { label: t.navPrayer || 'الصلاة', desc: isRtl ? 'الأذان والقبلة والعد التنازلي' : 'Adhan, Qibla & countdown' },
    asma: { label: isRtl ? 'الأسماء' : 'Names of Allah', desc: isRtl ? 'التدبر والمعاني والنطق' : 'Reflection, meanings & audio' },
    board: { label: isRtl ? 'لوحة الختمات' : 'Khatma board', desc: isRtl ? 'الأكثر ختماً للقرآن — سجّل اسمك' : 'Most khatmas — add your name' },
    ruqyah: { label: isRtl ? 'الرقية الشرعية' : 'Ruqyah', desc: isRtl ? 'آيات وأدعية — قراءة واستماع' : 'Verses & duas, read or listen' },
    azkar: { label: isRtl ? 'الأذكار' : 'Adhkar', desc: isRtl ? 'أذكار الصباح والمساء والنوم' : 'Morning, evening & sleep adhkar' },
    tasbih: { label: isRtl ? 'التسبيح' : 'Tasbih', desc: isRtl ? 'عداد التسبيح والاستغفار' : 'Tasbih & istighfar counter' },
    support: { label: isRtl ? 'ادعمنا' : 'Support us', desc: isRtl ? 'صدقة جارية لاستمرار التطبيق' : 'Keep the app running' },
    about: { label: isRtl ? 'عن التطبيق والمصادر' : 'About & sources', desc: isRtl ? 'مصدر نص القرآن والتلاوات' : 'Quran text & recitation credits' },
  };

  const groups: { title: string; ids: Section[] }[] = [
    { title: isRtl ? 'القراءة والتدبر' : 'Reading', ids: ['quran', 'prayer', 'asma', 'board'] },
    { title: isRtl ? 'العبادة والأذكار' : 'Worship', ids: ['ruqyah', 'azkar', 'tasbih'] },
    { title: isRtl ? 'التطبيق' : 'App', ids: ['support', 'about'] },
  ];

  const quick: { label: string; Icon: typeof Search; run: () => void; gold?: boolean }[] = [
    { label: isRtl ? 'بحث في الآيات' : 'Search ayahs', Icon: Search, run: onOpenGlobalSearch },
    ...(onOpenKhatmahModal ? [{ label: isRtl ? 'مخطط الختمة' : 'Khatma plan', Icon: CalendarCheck, run: onOpenKhatmahModal }] : []),
    { label: isRtl ? 'اختبار الحفظ' : 'Memorise', Icon: Brain, run: onOpenMemTest },
    { label: isRtl ? 'المظهر والخط' : 'Look & font', Icon: Palette, run: onOpenThemeModal, gold: true },
  ];

  return (
    <div className="drw-root" dir={isRtl ? 'rtl' : 'ltr'}>
      <div onClick={onClose} className="drw-scrim" />

      <aside className="drw-panel">
        <MihrabBackdrop className="opacity-60" />

        <div className="drw-head">
          <div className="drw-brand">
            <MushafLogoEmblem className="drw-emblem" />
            <h2 className="drw-word">{t.logo || 'مصحف'}</h2>
          </div>
          <p className="drw-tagline">
            <span className="drw-tag-line" />
            <span>{isRtl ? 'القرآن الكريم · بالرسم العثماني' : 'The Noble Quran · Uthmani script'}</span>
            <span className="drw-tag-line" />
          </p>
          <button type="button" className="drw-close" onClick={onClose} aria-label={isRtl ? 'إغلاق' : 'Close'}>
            <X className="w-[17px] h-[17px]" />
          </button>
        </div>

        <div className="drw-body">
          <div className="drw-quick">
            {quick.map(({ label, Icon, run, gold }) => (
              <button
                key={label}
                type="button"
                className={`drw-quick-btn ${gold ? 'drw-quick-btn-gold' : ''}`}
                onClick={() => { onClose(); run(); }}
              >
                <span className="drw-quick-ic"><Icon className="w-[17px] h-[17px]" /></span>
                <span className="drw-quick-label">{label}</span>
              </button>
            ))}
          </div>

          {groups.map((g) => (
            <section key={g.title} className="drw-group">
              <div className="drw-group-head">
                <span className="drw-group-line" />
                <span className="drw-group-gem" aria-hidden="true">◆</span>
                <span className="drw-group-title">{g.title}</span>
                <span className="drw-group-gem" aria-hidden="true">◆</span>
                <span className="drw-group-line" />
              </div>

              {g.ids.map((id) => {
                const row = rows[id];
                const active = currentSection === id;
                return (
                  <button
                    key={id}
                    type="button"
                    className={`drw-row ${active ? 'drw-row-on' : ''}`}
                    onClick={() => {
                      hapticFeedback.navigation();
                      onSelectSection(id);
                      onClose();
                    }}
                  >
                    <ArrowIcon className="drw-chev" />
                    <div className="drw-row-text">
                      <span className="drw-row-label">{row.label}</span>
                      <span className="drw-row-desc">{row.desc}</span>
                    </div>
                    <span className="drw-row-ic">
                      <SectionIcon id={id} active={active} className="w-[19px] h-[19px]" />
                    </span>
                  </button>
                );
              })}
            </section>
          ))}

          <div className="drw-utils">
            <button type="button" className="drw-row drw-util" onClick={() => { onClose(); onOpenOfflineModal(); }}>
              <ArrowIcon className="drw-chev" />
              <span className="drw-row-label">{isRtl ? 'إدارة التحميل بدون إنترنت' : 'Offline downloads'}</span>
              <span className="drw-row-ic"><HardDrive className="w-[19px] h-[19px]" /></span>
            </button>
            {onOpenReport && (
              <button type="button" className="drw-row drw-util" onClick={() => { onClose(); onOpenReport(); }}>
                <ArrowIcon className="drw-chev" />
                <span className="drw-row-label">{isRtl ? 'إبلاغ عن مشكلة / بلاغاتي' : 'Report a problem'}</span>
                <span className="drw-row-ic"><MessageSquare className="w-[19px] h-[19px]" /></span>
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
