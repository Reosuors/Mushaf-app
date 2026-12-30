import React, { useState, useEffect, useRef } from 'react';
import { Section, DesignStyleId } from '../types';
import { TRANSLATIONS } from '../data/translations';
import { ChevronDown, Check, Search, HardDrive, Menu, Moon, Globe, CalendarDays } from 'lucide-react';
import { MushafLogoEmblem, SectionIcon } from './IslamicOrnaments';
import { hapticFeedback } from '../utils/haptics';

interface TopBarProps {
  lang: string;
  currentSection?: Section;
  currentDesignStyle?: DesignStyleId;
  onSelectSection?: (section: Section) => void;
  onSelectLang: (code: string) => void;
  onOpenThemeModal: () => void;
  onOpenOfflineModal?: () => void;
  onOpenDrawerMenu?: () => void;
  onOpenLanguageSheet?: () => void;
  compact?: boolean;
  onLogoClick: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  lang,
  currentSection,
  currentDesignStyle,
  onSelectSection,
  onSelectLang,
  onOpenThemeModal,
  onOpenOfflineModal,
  onOpenDrawerMenu,
  onOpenLanguageSheet,
  compact = false,
  onLogoClick,
}) => {
  const [hijriDate, setHijriDate] = useState<string>('');
  const [langOpen, setLangOpen] = useState(false);
  const [langSearch, setLangSearch] = useState('');
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const langRef = useRef<HTMLDivElement>(null);

  const t = TRANSLATIONS[lang] || TRANSLATIONS.ar;
  const isRtl = lang === 'ar' || lang === 'ur' || lang === 'fa';

  const navItems: { id: Section; label: string }[] = [
    { id: 'quran', label: t.navQuran || 'القرآن' },
    { id: 'prayer', label: t.navPrayer || 'الصلاة' },
    { id: 'azkar', label: t.navAzkar || 'الأذكار' },
    { id: 'tasbih', label: t.navTasbih || 'التسبيح' },
    { id: 'asma', label: t.navAsma || 'الأسماء' },
    { id: 'ruqyah', label: isRtl ? 'الرقية' : 'Ruqyah' },
    { id: 'support', label: t.navSupport || 'ادعمنا' },
  ];

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    async function fetchHijri() {
      try {
        if (navigator.onLine) {
          const today = new Date();
          const dd = `${today.getDate()}-${today.getMonth() + 1}-${today.getFullYear()}`;
          const res = await fetch(`https://api.aladhan.com/v1/gToH?date=${dd}`);
          const data = await res.json();
          const h = data.data?.hijri;
          if (h) {
            setHijriDate(`${h.day} ${h.month.ar} ${h.year}`);
            localStorage.setItem('cached_hijri', `${h.day} ${h.month.ar} ${h.year}`);
            return;
          }
        }
      } catch {}
      const cached = localStorage.getItem('cached_hijri');
      setHijriDate(cached || '١٤٤٧ هـ');
    }
    fetchHijri();
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (langRef.current && !langRef.current.contains(e.target as Node)) {
        setLangOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const languageList = Object.entries(TRANSLATIONS).map(([code, d]) => ({
    code,
    name: d.name || code,
    flag: d.flag || '🌐',
  }));

  const filteredLangs = languageList.filter(
    (l) =>
      l.name.toLowerCase().includes(langSearch.toLowerCase()) ||
      l.code.toLowerCase().includes(langSearch.toLowerCase())
  );

  return (
    <header className={`mhdr ${compact ? 'mhdr-compact' : ''}`}>
      {/* Mockup header: a row of circular glass icon buttons over the night scene */}
      <div className="mhdr-row">
        <button
          id="theme-toggle-btn"
          onClick={onOpenThemeModal}
          className="mhdr-ic"
          title={isRtl ? 'المظهر والتصميم والخطوط' : 'Themes & Layouts'}
          aria-label="Change Theme"
        >
          <Moon className="w-[18px] h-[18px]" />
        </button>

        {compact && onOpenOfflineModal && (
          <button
            id="offline-manager-btn"
            onClick={onOpenOfflineModal}
            className="mhdr-ic"
            title={isRtl ? 'التحميل والأوفلاين' : 'Offline Manager'}
            aria-label="Offline Manager"
          >
            <HardDrive className="w-[18px] h-[18px]" />
          </button>
        )}

        {onOpenDrawerMenu && (
          <button
            id="topbar-drawer-menu-btn"
            onClick={() => {
              hapticFeedback.tap();
              onOpenDrawerMenu();
            }}
            className="mhdr-ic"
            title={isRtl ? 'القائمة الرئيسية' : 'Main Menu'}
            aria-label="Open Navigation Menu"
          >
            <Menu className="w-[19px] h-[19px] stroke-[2.1]" />
          </button>
        )}

        <div className="relative" ref={langRef}>
          <button
            id="lang-selector-btn"
            onClick={() => (onOpenLanguageSheet ? onOpenLanguageSheet() : setLangOpen(!langOpen))}
            className={`mhdr-ic ${langOpen ? 'mhdr-ic-on' : ''}`}
            aria-label="Select Language"
          >
            <Globe className="w-[18px] h-[18px]" />
          </button>

          {langOpen && (
            <div className="absolute top-[calc(100%+8px)] end-0 bg-[var(--bg2)] border border-[var(--gold)]/30 rounded-2xl w-56 max-h-80 shadow-2xl z-[200] overflow-hidden flex flex-col animate-drop-in">
              <div className="p-2 border-b border-[var(--border2)] bg-[var(--bg2)] sticky top-0 z-10 flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-[var(--text3)]" />
                <input
                  type="text"
                  placeholder={isRtl ? 'بحث عن لغة...' : 'Search language...'}
                  value={langSearch}
                  onChange={(e) => setLangSearch(e.target.value)}
                  className="w-full bg-[var(--bg3)] border border-[var(--border2)] text-[var(--text)] text-xs rounded-lg px-2 py-1.5 outline-none focus:border-[var(--gold)]"
                />
              </div>

              <div className="overflow-y-auto flex-1 p-1 space-y-0.5">
                {filteredLangs.map((item) => {
                  const isSelected = item.code === lang;
                  return (
                    <button
                      key={item.code}
                      onClick={() => {
                        onSelectLang(item.code);
                        setLangOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--gold)]/15 text-[var(--gold2)] font-bold'
                          : 'text-[var(--text2)] hover:bg-[var(--bg3)] hover:text-[var(--text)]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-base leading-none">{item.flag}</span>
                        <span>{item.name}</span>
                      </div>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[var(--gold)]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mosque skyline behind the wordmark, as in the picture */}
      <div className="mhdr-mosque" aria-hidden="true" />

      {/* Gold calligraphic wordmark, as in the picture */}
      <div className="mhdr-brand">
        <button onClick={onLogoClick} className="mhdr-word font-amiri" aria-label={t.logo || 'مصحف'}>
          {t.logo || 'مصحف'}
        </button>
        {hijriDate && (
          <span className="mhdr-date">
            <CalendarDays className="mhdr-date-ic w-3 h-3" />
            <span>{hijriDate}</span>
            <span className="mhdr-date-dot">·</span>
            <span>{new Date().toLocaleDateString('ar', { day: 'numeric', month: 'long' })}</span>
          </span>
        )}
      </div>

      {/* Desktop-only section pill row (unchanged behaviour) */}
      {onSelectSection && (
        <nav aria-label="Desktop Navigation" className="hidden lg:flex items-center justify-center gap-0.5 bg-[var(--bg2)]/90 px-1.5 py-1 rounded-full border border-[var(--border2)] mx-auto mt-1 w-fit">
          {navItems.map((item) => {
            const isActive = currentSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  hapticFeedback.navigation();
                  onSelectSection(item.id);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-[var(--gold)] to-[var(--gold2)] text-black shadow-[0_2px_12px_rgba(212,175,55,0.35)]'
                    : 'text-[var(--text2)] hover:text-[var(--gold2)] hover:bg-[var(--bg3)]/70'
                }`}
              >
                <SectionIcon id={item.id} active={isActive} className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
};
