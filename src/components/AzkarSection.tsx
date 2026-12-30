import React, { useRef, useState } from 'react';
import { AZKAR } from '../data/azkar';
import { TRANSLATIONS } from '../data/translations';
import { toArabicDigits } from '../utils/quranText';
import {
  Check,
  RotateCcw,
  BookOpen,
  Shield,
  Sun,
  Moon,
  Sunset,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { hapticFeedback } from '../utils/haptics';

interface AzkarSectionProps {
  onOpenRuqyah?: () => void;
  lang: string;
}

export const AzkarSection: React.FC<AzkarSectionProps> = ({ lang, onOpenRuqyah }) => {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.ar;
  const isRtl = lang === 'ar' || lang === 'ur' || lang === 'fa';
  const [activeTab, setActiveTab] = useState<'sabah' | 'masa' | 'nawm' | 'ruqyah'>('sabah');
  const [userCounters, setUserCounters] = useState<Record<number, number>>({});
  const [idx, setIdx] = useState(0);
  const touchX = useRef<number | null>(null);

  const list = AZKAR[activeTab] || [];
  const item = list[Math.min(idx, Math.max(0, list.length - 1))];

  const handleIncrement = (index: number, maxCount: number) => {
    const current = userCounters[index] || 0;
    if (current < maxCount) {
      const next = current + 1;
      setUserCounters((prev) => ({ ...prev, [index]: next }));
      if (next === maxCount) hapticFeedback.success();
      else hapticFeedback.tap();
      const prevTotal = parseInt(localStorage.getItem('azkar_read') || '0', 10);
      localStorage.setItem('azkar_read', String(prevTotal + 1));
    }
  };

  const handleResetSection = () => {
    hapticFeedback.warning();
    setUserCounters({});
  };

  const go = (delta: number) => {
    if (!list.length) return;
    hapticFeedback.selection();
    setIdx((i) => Math.min(list.length - 1, Math.max(0, i + delta)));
  };

  const totalRequired = list.reduce((acc, curr) => acc + curr.r, 0);
  const totalCompleted = list.reduce((acc, curr, i) => acc + Math.min(curr.r, userCounters[i] || 0), 0);
  const pct = totalRequired > 0 ? Math.round((totalCompleted / totalRequired) * 100) : 0;

  const count = item ? userCounters[idx] || 0 : 0;
  const done = item ? count >= item.r : false;
  const ringR = 26;
  const ringC = 2 * Math.PI * ringR;

  const tabLabel =
    activeTab === 'sabah' ? t.sabah : activeTab === 'masa' ? t.masa : activeTab === 'nawm' ? t.nawm : 'الرقية';

  return (
    <div className="azkar max-w-3xl mx-auto p-3.5 sm:p-6 pb-28 space-y-3.5 animate-fade-in" dir={isRtl ? 'rtl' : 'ltr'}>
      {/* His one row of four categories, each with its mark */}
      <div className="azk-tabs">
        {(
          [
            ['sabah', t.sabah, Sun],
            ['masa', t.masa, Sunset],
            ['nawm', t.nawm, Moon],
            ['ruqyah', isRtl ? 'الرقية الشرعية' : 'Ruqyah', Shield],
          ] as const
        ).map(([id, label, Icon]) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => {
                hapticFeedback.selection();
                if (id === 'ruqyah' && onOpenRuqyah) {
                  onOpenRuqyah();
                  return;
                }
                setActiveTab(id);
                setUserCounters({});
                setIdx(0);
              }}
              className={`azk-tab ${isActive ? 'azk-tab-on' : ''}`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Session progress, with his ring and the dotted line under it */}
      <div className="azk-prog">
        <div className="azk-prog-ring">
          <svg viewBox="0 0 64 64" className="azk-ring-svg">
            <circle cx="32" cy="32" r={ringR} fill="none" stroke="rgba(212,175,55,.18)" strokeWidth="4" />
            <circle
              cx="32"
              cy="32"
              r={ringR}
              fill="none"
              stroke="url(#azkGrad)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={ringC}
              strokeDashoffset={ringC * (1 - pct / 100)}
              transform="rotate(-90 32 32)"
              className="transition-all duration-500"
            />
            <defs>
              <linearGradient id="azkGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#F6E3A8" />
                <stop offset="100%" stopColor="#C79A2E" />
              </linearGradient>
            </defs>
          </svg>
          <span className="azk-ring-pct" dir="ltr">{pct}%</span>
          <span className="azk-ring-note">{pct === 0 ? (isRtl ? 'لم يبدأ بعد' : 'not started') : (isRtl ? 'من أذكارك' : 'of your adhkar')}</span>
        </div>
        <div className="azk-prog-body">
          <div className="azk-prog-title">
            <span>{isRtl ? 'إنجاز أذكار هذه الجلسة' : 'Session progress'}</span>
            <button onClick={handleResetSection} className="azk-reset" aria-label={isRtl ? 'إعادة التصفير' : 'Reset'}>
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="azk-prog-sub">{isRtl ? 'أكمل أذكارك واجعلها عادة يومية' : 'Finish them and make it a daily habit'}</p>
          <div className="azk-prog-line">
            <span className="azk-prog-fill" style={{ width: `${pct}%` }} />
            <span className="azk-prog-dot" style={{ insetInlineStart: `calc(${pct}% - 4px)` }} />
          </div>
        </div>
      </div>

      {/* One dhikr at a time, as his card */}
      {item && (
        <div
          className="azk-card"
          onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            if (touchX.current === null) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            if (Math.abs(dx) > 60) go(dx > 0 ? -1 : 1);
            touchX.current = null;
          }}
        >
          <div className="azk-card-head">
            <span className="azk-card-pill">
              <BookOpen className="w-3.5 h-3.5" />
              <span>{tabLabel}</span>
            </span>
            <span className="azk-card-count">
              {toArabicDigits(idx + 1)} من {toArabicDigits(list.length)}
            </span>
          </div>

          <p className="azk-text font-quran">{item.z}</p>

          {item.b && (
            <div className="azk-virtue">
              <span className="azk-virtue-ic"><Shield className="w-3.5 h-3.5" /></span>
              <div className="azk-virtue-body">
                <span className="azk-virtue-label">{isRtl ? 'فضل الذكر' : 'Its virtue'}</span>
                <p className="azk-virtue-text">{item.b}</p>
              </div>
            </div>
          )}

          <div className="azk-counter-row">
            <button className="azk-arrow" onClick={() => go(-1)} disabled={idx === 0} aria-label={isRtl ? 'السابق' : 'Previous'}>
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              className={`azk-counter ${done ? 'azk-counter-done' : ''}`}
              onClick={() => handleIncrement(idx, item.r)}
              data-testid="azkar-counter"
            >
              <span className="azk-counter-num" dir="ltr">
                {count} / {item.r}
              </span>
              <span className="azk-counter-label">
                {done ? (<><Check className="w-3 h-3" />{isRtl ? 'تم بفضل الله' : 'Done'}</>) : (isRtl ? 'اضغط العدّ' : 'Tap to count')}
              </span>
              <span className="azk-counter-hint">{isRtl ? 'أو اضغط في أي مكان' : 'or tap anywhere'}</span>
            </button>

            <button
              className="azk-arrow"
              onClick={() => go(1)}
              disabled={idx >= list.length - 1}
              aria-label={isRtl ? 'التالي' : 'Next'}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="azk-swipe">
            <ChevronRight className="w-3.5 h-3.5" />
            <span>{isRtl ? 'اسحب للذكر التالي' : 'Swipe for the next'}</span>
            <ChevronLeft className="w-3.5 h-3.5" />
          </div>

          <div className="azk-dots">
            {list.map((_, i) => (
              <span key={i} className={`azk-dot ${i === idx ? 'azk-dot-on' : ''}`} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
