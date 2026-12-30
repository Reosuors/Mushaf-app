import React, { useRef } from 'react';
import { Section } from '../types';
import { TRANSLATIONS } from '../data/translations';
import { hapticFeedback } from '../utils/haptics';
import { SectionIcon } from './IslamicOrnaments';
import { getUIStrings } from '../utils/uiTranslations';

interface BottomNavProps {
  currentSection: Section;
  onSelectSection: (section: Section) => void;
  lang: string;
  onOpenMore?: () => void;
}

/** The picture's own glyphs for the five entries. */
const BarIcon: React.FC<{ id: string; active?: boolean; className?: string }> = ({ id, active, className }) => {
  const sw = active ? 1.9 : 1.6;
  if (id === 'azkar') {
    // misbaha: beads on a string with a tassel
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path d="M6 16.5C6 11.8 8.7 7.5 12 7.5s6 4.3 6 9" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" />
        <circle cx="6" cy="16.5" r="1.7" stroke="currentColor" strokeWidth={sw} />
        <circle cx="18" cy="16.5" r="1.7" stroke="currentColor" strokeWidth={sw} />
        <circle cx="9" cy="9.6" r="1.6" stroke="currentColor" strokeWidth={sw} />
        <circle cx="15" cy="9.6" r="1.6" stroke="currentColor" strokeWidth={sw} />
        <circle cx="12" cy="7" r="1.6" stroke="currentColor" strokeWidth={sw} />
        <path d="M12 18.5v2.5" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" />
      </svg>
    );
  }
  if (id === 'tasbih') {
    // beads in a closed ring
    const pts = [[12,3.6],[17.4,6.4],[19.6,12],[17.4,17.6],[12,20.4],[6.6,17.6],[4.4,12],[6.6,6.4]];
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        {pts.map(([cx, cy], k) => (
          <circle key={k} cx={cx} cy={cy} r="1.9" stroke="currentColor" strokeWidth={sw} />
        ))}
        <path d="M12 22.2v.1" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" />
      </svg>
    );
  }
  if (id === 'more') {
    // four dots
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        {[[8.5,8.5],[15.5,8.5],[8.5,15.5],[15.5,15.5]].map(([cx, cy], k) => (
          <circle key={k} cx={cx} cy={cy} r="2.1" fill="currentColor" />
        ))}
      </svg>
    );
  }
  return <SectionIcon id={id as Section} active={active} className={className} />;
};

export const BottomNav: React.FC<BottomNavProps> = ({
  currentSection,
  onSelectSection,
  lang,
  onOpenMore,
}) => {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.ar;
  const ui = getUIStrings(lang);
  const isRtl = lang === 'ar' || lang === 'ur' || lang === 'fa';

  // The picture's bar carries five entries; the rest live under المزيد.
  const navItems: { id: Section | 'more'; label: string }[] = [
    { id: 'quran', label: t.navQuran || 'القرآن' },
    { id: 'prayer', label: t.navPrayer || 'الصلاة' },
    { id: 'azkar', label: t.navAzkar || 'الأذكار' },
    { id: 'tasbih', label: t.navTasbih || 'التسبيح' },
    { id: 'more', label: isRtl ? 'المزيد' : 'More' },
  ];
  const moreSections: Section[] = ['ruqyah', 'asma', 'board', 'support', 'about'];
  const navRef = useRef<HTMLElement | null>(null);

  // Dragging a finger along the bar moves the glass highlight but fires no click.
  // Commit the tab the finger was released over. Document-level capture so no
  // child (or the glass kit) can swallow the gesture.
  React.useEffect(() => {
    const bar = navRef.current;
    if (!bar) return;
    let startX = 0, startY = 0, moved = false, tracking = false;
    const down = (e: PointerEvent) => {
      if (!bar.contains(e.target as Node)) return;
      tracking = true; moved = false; startX = e.clientX; startY = e.clientY;
    };
    const move = (e: PointerEvent) => {
      if (!tracking) return;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 8) moved = true;
    };
    const up = (e: PointerEvent) => {
      if (!tracking) return;
      tracking = false;
      if (!moved) return;
      const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('button[id^="nav-item-"]') as HTMLElement | null;
      if (hit && bar.contains(hit)) hit.click();
    };
    const cancel = () => { tracking = false; };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointermove', move, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', cancel, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointermove', move, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', cancel, true);
    };
  }, []);

  return (
    <nav
      id="bottom-navigation-bar"
      role="navigation"
      aria-label="Main Navigation"
      ref={navRef}
      className="bottom-nav shrink-0 bg-[var(--bg2)]/96 backdrop-blur-2xl border-t border-[var(--gold)]/20 flex items-center justify-around z-40 transition-colors px-1 sm:px-4 shadow-[0_-10px_32px_rgba(0,0,0,0.5)] select-none relative"
    >
      {/* Subtle illuminated top filament */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[1px]"
        style={{
          background:
            'linear-gradient(90deg, transparent 5%, color-mix(in srgb, var(--gold) 38%, transparent) 50%, transparent 95%)',
        }}
        aria-hidden="true"
      />

      <div className="w-full max-w-2xl mx-auto flex items-center justify-between gap-0.5 sm:gap-1">
        {navItems.map((item) => {
          const isActive = item.id === 'more'
            ? moreSections.includes(currentSection)
            : currentSection === item.id;
          return (
            <button
              key={item.id}
              id={`nav-item-${item.id}`}
              type="button"
              onClick={() => {
                hapticFeedback.navigation();
                if (item.id === 'more') { onOpenMore?.(); return; }
                onSelectSection(item.id as Section);
              }}
              className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-1 py-1.5 px-0.5 rounded-2xl transition-all duration-200 cursor-pointer touch-manipulation relative group ${
                isActive
                  ? 'text-[var(--gold2)]'
                  : 'text-[var(--text3)] hover:text-[var(--text2)] active:scale-95'
              }`}
            >
              {/* Gilded diamond + glow bar for active tab */}
              {isActive && (
                <span className="absolute -top-[1px] flex items-center justify-center">
                  <span className="w-7 h-[2.5px] rounded-full bg-gradient-to-r from-transparent via-[var(--gold)] to-transparent shadow-[0_0_10px_var(--gold)]" />
                </span>
              )}

              <span
                className={`w-8 h-7 rounded-xl flex items-center justify-center transition-all duration-200 ${
                  isActive
                    ? 'bg-[var(--gold)]/14 text-[var(--gold2)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--gold)_32%,transparent)]'
                    : 'group-hover:bg-[var(--bg3)]/70'
                }`}
              >
                <BarIcon id={item.id} active={isActive} className="w-[19px] h-[19px]" />
              </span>

              <span
                className={`text-[0.63rem] sm:text-[0.7rem] tracking-tight whitespace-nowrap leading-none truncate max-w-full ${
                  isActive ? 'font-extrabold text-[var(--gold2)]' : 'font-semibold'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
