import React, { useState, useEffect } from 'react';
import { TASBIH_LIST } from '../data/tasbih';
import { TRANSLATIONS } from '../data/translations';
import { toArabicDigits } from '../utils/quranText';
import { RotateCcw, Minus, Award, Sparkles, X, Smartphone } from 'lucide-react';
import { hapticFeedback } from '../utils/haptics';
import { MihrabBackdrop } from './IslamicOrnaments';
import { AZKAR } from '../data/azkar';

interface TasbihSectionProps {
  lang: string;
}

export const TasbihSection: React.FC<TasbihSectionProps> = ({ lang }) => {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.ar;
  const isRtl = lang === 'ar' || lang === 'ur' || lang === 'fa';

  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [count, setCount] = useState<number>(() =>
    parseInt(localStorage.getItem('current_tasbih_count') || '0', 10)
  );
  const [target, setTarget] = useState<number>(33);
  const [totalLifetime, setTotalLifetime] = useState<number>(() =>
    parseInt(localStorage.getItem('tasbih_lifetime') || '0', 10)
  );
  const [hapticsOn, setHapticsOn] = useState<boolean>(() => hapticFeedback.isEnabled());
  const [pulseKey, setPulseKey] = useState<number>(0);
  const [virtueOpen, setVirtueOpen] = useState<boolean>(false);

  const selectedItem = TASBIH_LIST[selectedIdx] || TASBIH_LIST[0];

  // The virtue the app's own adhkar give this exact dhikr (exact match only: never borrow another dhikr's virtue)
  const normAr = (s: string) => s.replace(/[\u064B-\u0652\u0670\u06D6-\u06ED\s\u200f\u200e]/g, '');
  const virtueEntry = (() => {
    const key = normAr(selectedItem.text);
    const hits: { z: string; b: string }[] = [];
    for (const group of Object.values(AZKAR)) {
      for (const d of group as { z: string; b?: string }[]) {
        if (d.b && normAr(d.z).includes(key)) hits.push({ z: d.z, b: d.b });
      }
    }
    hits.sort((a, b) => a.z.length - b.z.length);
    return hits[0] || null;
  })();
  const virtue = virtueEntry?.b || '';

  const handleIncrement = () => {
    let nextCount = 0;
    setCount((prev) => {
      nextCount = prev + 1;
      localStorage.setItem('current_tasbih_count', String(nextCount));
      return nextCount;
    });

    setTotalLifetime((prev) => {
      const next = prev + 1;
      localStorage.setItem('tasbih_lifetime', String(next));
      return next;
    });

    setPulseKey((k) => k + 1);

    if (target > 0 && nextCount > 0 && nextCount % target === 0) {
      hapticFeedback.tasbihCycle();
    } else {
      hapticFeedback.tasbih();
    }
  };

  const handleDecrement = () => {
    hapticFeedback.light();
    setCount((prev) => {
      const next = Math.max(0, prev - 1);
      localStorage.setItem('current_tasbih_count', String(next));
      return next;
    });
  };

  const handleReset = () => {
    hapticFeedback.warning();
    setCount(0);
    localStorage.setItem('current_tasbih_count', '0');
  };

  const handleToggleHaptics = () => {
    const nextState = !hapticsOn;
    setHapticsOn(nextState);
    hapticFeedback.setEnabled(nextState);
    if (nextState) hapticFeedback.success();
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && e.target === document.body) {
        e.preventDefault();
        handleIncrement();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [target]);

  const progress = target > 0 ? (count % target) / target : 0;
  const displayProgress = count > 0 && count % target === 0 ? 1 : progress;
  const circ = 2 * Math.PI * 102;
  const strokeOffset = circ * (1 - displayProgress);
  const cyclesCompleted = target > 0 ? Math.floor(count / target) : 0;

  return (
    <div className="max-w-xl mx-auto p-3.5 sm:p-6 pb-28 space-y-5 animate-fade-in flex flex-col items-center">
      {/* Preset Dhikr Pills */}
      <div className="tas-pills w-full">
        {TASBIH_LIST.map((item, idx) => (
          <button
            key={idx}
            onClick={() => {
              hapticFeedback.selection();
              setSelectedIdx(idx);
              setTarget(item.n || 33);
            }}
            className={`tas-pill ${idx === selectedIdx ? 'tas-pill-on' : ''}`}
          >
            {item.text}
          </button>
        ))}
      </div>

      {/* Target & Haptics Controls */}
      <div className="w-full flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-[var(--bg2)] border border-[var(--border2)] p-1 rounded-xl">
          {[33, 99, 100, 1000].map((num) => (
            <button
              key={num}
              onClick={() => {
                hapticFeedback.selection();
                setTarget(num);
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer tabular-nums ${
                target === num
                  ? 'bg-[var(--gold)]/18 text-[var(--gold2)] border border-[var(--gold)]/35'
                  : 'text-[var(--text3)] hover:text-[var(--text)]'
              }`}
            >
              {num}
            </button>
          ))}
        </div>

        <button
          onClick={handleToggleHaptics}
          role="switch"
          aria-checked={hapticsOn}
          className="tas-hap"
        >
          <Smartphone className="w-3.5 h-3.5 tas-hap-ic" />
          <span className="tas-hap-label">
            {isRtl ? (hapticsOn ? 'الاهتزاز مفعل' : 'الاهتزاز موقف') : hapticsOn ? 'Vibration on' : 'Vibration off'}
          </span>
          <span className={`tas-switch ${hapticsOn ? 'on' : ''}`} dir="ltr" aria-hidden="true">
            <span className="tas-switch-knob" />
          </span>
        </button>
      </div>

      {/* Illuminated Sanctuary Counter Card */}
      <div className="tas-card w-full relative rounded-[28px] overflow-hidden border border-[var(--gold)]/30 bg-gradient-to-b from-[var(--bg3)]/90 via-[var(--bg2)] to-[var(--bg2)] p-6 sm:p-8 flex flex-col items-center text-center shadow-[0_20px_50px_-24px_rgba(0,0,0,0.85)]">
        <MihrabBackdrop className="opacity-75" />

        <div className="relative z-10 w-full flex flex-col items-center">

          {/* Tactile Illuminated Pearl Ring Button */}
          <div className="relative w-60 h-60 flex items-center justify-center my-1">
            {pulseKey > 0 && (
              <span
                key={pulseKey}
                className="pointer-events-none absolute inset-4 rounded-full border-2 border-[var(--gold)]/60 animate-pearl-pulse"
              />
            )}

            <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 240 240">
              {/* his rings: fine outer dots, dark track, one lit arc, a thin inner line */}
              <circle className="tas-ring-dots" cx="120" cy="120" r="114" fill="none" strokeWidth="1" strokeDasharray="3 5" />
              <circle className="tas-ring-inner" cx="120" cy="120" r="88" fill="none" strokeWidth="1" />
              <circle className="tas-ring-track" cx="120" cy="120" r="102" fill="none" strokeWidth="4" />
              <circle
                className="tas-ring-prog"
                cx="120"
                cy="120"
                r="102"
                fill="none"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={strokeOffset}
                style={{ transition: 'stroke-dashoffset .2s' }}
              />
              <circle
                className="tas-ring-deco"
                cx="120"
                cy="120"
                r="102"
                fill="none"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={`${circ * 0.13} ${circ}`}
                transform="rotate(12 120 120)"
              />
            </svg>

            <button
              type="button"
              onClick={handleIncrement}
              aria-label={t.tapToCount || 'اضغط للتسبيح'}
              className="tas-disc"
            >
              <span className="tas-disc-name font-quran">{selectedItem.text}</span>
              <span className="tas-disc-num" dir="ltr">{count}</span>
              <span className="tas-disc-goal">
                <Award className="w-3 h-3" />
                <span>{isRtl ? `الهدف ${target}` : `Goal ${target}`}</span>
              </span>
              <span className="tas-disc-sep" aria-hidden="true" />
              <span className="tas-disc-hint">{isRtl ? 'اضغط على الدائرة للتسبيح' : 'Tap the circle to count'}</span>
            </button>
          </div>

          {/* Cycles & Controls Row */}
          <div className="tas-foot">
            <button
              onClick={handleDecrement}
              className="tas-round"
              title={isRtl ? 'إنقاص ١' : 'Decrement'}
            >
              <Minus className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 text-xs">
              <span className="px-3 py-1 rounded-full bg-[var(--bg3)] border border-[var(--border2)] text-[var(--gold2)] font-bold">
                {isRtl ? `الدورات: ${cyclesCompleted}` : `Cycles: ${cyclesCompleted}`}
              </span>
              <span className="px-3 py-1 rounded-full bg-[var(--gold)]/10 border border-[var(--gold)]/30 text-[var(--text2)] font-bold inline-flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-[var(--gold)]" />
                <span>{totalLifetime.toLocaleString()}</span>
              </span>
            </div>

            <button
              onClick={handleReset}
              className="tas-round"
              title={isRtl ? 'تصفير العداد' : 'Reset Counter'}
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

        </div>
      </div>

      {virtue && (
        <button className="tas-virtue-pill" onClick={() => setVirtueOpen(true)}>
          <Sparkles className="w-3.5 h-3.5" />
          <span>{isRtl ? 'فضل الذكر' : 'Its virtue'}</span>
        </button>
      )}

      <div className="tas-skyline" aria-hidden="true">
        <svg viewBox="0 0 360 180" preserveAspectRatio="none">
          <g fill="none" stroke="rgba(246,227,168,.26)" strokeWidth="1.1">
            <path d="M0 140V104h52c0-16 10-27 26-27s26 11 26 27h18c0-30 22-52 50-52s50 22 50 52h18c0-16 10-27 26-27s26 11 26 27h68v36z" />
            <path d="M120 140V96h10v44zM230 140V96h10v44z" />
            <circle cx="125" cy="92" r="7" />
            <circle cx="235" cy="92" r="7" />
            <path d="M125 82v-8M235 82v-8" stroke="rgba(5,7,11,.94)" strokeWidth="2" />
            <path d="M172 74c0-5 3-8 8-8s8 3 8 8" />
            <path d="M60 140v-14h22v14zM278 140v-14h22v14z" opacity="0.7" />
          </g>
          <path d="M0 104h52c0-16 10-27 26-27s26 11 26 27h18c0-30 22-52 50-52s50 22 50 52h18c0-16 10-27 26-27s26 11 26 27h68" fill="none" stroke="rgba(246,227,168,.4)" strokeWidth="1.3" />
        </svg>
      </div>

      {virtueOpen && (
        <div className="tas-virtue-sheet" role="dialog" aria-modal="true">
          <div className="tas-virtue-card">
            <div className="tas-virtue-head">
              <span className="tas-virtue-title">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isRtl ? 'فضل الذكر' : 'Its virtue'}</span>
              </span>
              <button className="tas-virtue-x" onClick={() => setVirtueOpen(false)} aria-label={isRtl ? 'إغلاق' : 'Close'}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="tas-virtue-dhikr font-quran">{virtueEntry?.z || selectedItem.text}</p>
            <p className="tas-virtue-text">{virtue}</p>
          </div>
        </div>
      )}
    </div>
  );
};
