import React, { useState } from 'react';
import { Play, Pause, SkipBack, SkipForward, BookOpen, X, Volume2, VolumeX, Gauge, Loader2, ChevronUp, ChevronDown, SlidersHorizontal, ArrowDown, Repeat } from 'lucide-react';
import { Reciter } from '../types';

interface AudioPlayerBarProps {
  visible: boolean;
  surahName: string;
  pageAyahLabel?: string;
  visibleTafsirLabel?: string;
  reciter: Reciter | null;
  isPlaying: boolean;
  isLoading?: boolean;
  currentTime: number;
  duration: number;
  onTogglePlay: () => void;
  onSeek: (seconds: number) => void;
  onSkipAyah: (direction: number) => void;
  onOpenTafsir: () => void;
  onClose: () => void;
  playbackRate?: number;
  onChangePlaybackRate?: (rate: number) => void;
  onOpenRepeat?: () => void;
  repeatActive?: boolean;
  repeatAyahText?: string;
}

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({
  visible,
  surahName,
  pageAyahLabel,
  visibleTafsirLabel,
  reciter,
  isPlaying,
  isLoading = false,
  currentTime,
  duration,
  onTogglePlay,
  onSeek,
  onSkipAyah,
  onOpenTafsir,
  onClose,
  playbackRate = 1,
  onChangePlaybackRate,
  onOpenRepeat,
  repeatActive = false,
  repeatAyahText = '',
}) => {
  const [isMuted, setIsMuted] = useState(false);
  const [expanded, setExpanded] = useState(false);

  if (!visible) return null;

  const formatTime = (seconds: number) => {
    if (isNaN(seconds) || seconds <= 0) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const speedOptions = [1, 1.25, 1.5];
  const nextSpeed = () => {
    if (!onChangePlaybackRate) return;
    const currentIndex = speedOptions.indexOf(playbackRate);
    const nextIdx = (currentIndex + 1) % speedOptions.length;
    onChangePlaybackRate(speedOptions[nextIdx]);
  };

  return (
    <>
    <div
      id="persistent-audio-player"
      className="fixed bottom-[calc(var(--nav-h)+env(safe-area-inset-bottom,0px)+8px)] lg:bottom-4 inset-x-2.5 sm:inset-x-6 z-50 max-w-3xl mx-auto rounded-2xl bg-[var(--bg2)]/95 backdrop-blur-2xl border border-[var(--gold)]/35 shadow-[0_14px_40px_rgba(0,0,0,0.65)] overflow-hidden animate-slide-up"
    >
      {/* Interactive top golden progress rail */}
      <div
        className="w-full h-1 bg-[var(--bg3)] cursor-pointer relative group"
        onClick={(e) => {
          if (!duration) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const clickX = e.clientX - rect.left;
          const ratio = Math.max(0, Math.min(1, clickX / rect.width));
          onSeek(ratio * duration);
        }}
      >
        <div
          className="h-full bg-gradient-to-r from-[var(--gold)] to-[var(--gold2)] shadow-[0_0_8px_var(--gold)] transition-all duration-150"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <div className="px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 sm:gap-3">
        {/* Start: Surah & Reciter */}
        <div className="ap-main flex items-center gap-2.5 min-w-0 flex-1">
          <div className="ap-icon w-9 h-9 rounded-xl bg-[var(--gold)]/12 border border-[var(--gold)]/30 flex items-center justify-center shrink-0">
            {isPlaying && !isLoading ? (
              <div className="flex items-end gap-0.5 h-3.5">
                <span className="w-[3px] bg-[var(--gold)] rounded-full animate-bounce [animation-delay:-0.3s] h-2.5" />
                <span className="w-[3px] bg-[var(--gold2)] rounded-full animate-bounce [animation-delay:-0.15s] h-3.5" />
                <span className="w-[3px] bg-[var(--gold)] rounded-full animate-bounce h-2" />
              </div>
            ) : isLoading ? (
              <Loader2 className="w-4 h-4 text-[var(--gold)] animate-spin" />
            ) : (
              <Volume2 className="w-4 h-4 text-[var(--gold)]" />
            )}
          </div>

          <div className="min-w-0">
            <div className="font-amiri text-sm sm:text-base font-bold text-[var(--gold2)] truncate leading-tight">
              {surahName || 'تلاوة القرآن الكريم'}{pageAyahLabel && <span className="block sm:inline" data-playing-verse-label>{pageAyahLabel}</span>}
            </div>
            <div className="text-[0.66rem] text-[var(--text2)] truncate flex items-center gap-1.5">
              <span className="truncate">{reciter ? reciter.name.split('(')[0].trim() : 'مشاري العفاسي'}</span>
              <span className="text-[var(--text3)] tabular-nums shrink-0" dir="ltr">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>
          </div>
          <span className="ap-wave" aria-hidden="true" />
        </div>

        {/* Center: Playback Controls */}
        <div className="ap-transport flex items-center gap-1 shrink-0" dir="ltr">
          <button
            onClick={() => onSkipAyah(-1)}
            className="w-8 h-8 flex items-center justify-center text-[var(--text2)] hover:text-[var(--gold2)] hover:bg-[var(--bg3)] active:scale-90 transition-all rounded-full cursor-pointer"
            title="الآية السابقة"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            onClick={onTogglePlay}
            disabled={isLoading}
            className="ap-play w-10 h-10 rounded-full bg-gradient-to-br from-[var(--gold)] to-[var(--gold2)] text-black flex items-center justify-center shadow-[0_0_18px_rgba(212,175,55,0.4)] hover:brightness-110 active:scale-95 transition-all cursor-pointer"
            title={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-black" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4 fill-black stroke-black" />
            ) : (
              <Play className="w-4 h-4 fill-black stroke-black ms-0.5" />
            )}
          </button>

          <button
            onClick={() => onSkipAyah(1)}
            className="w-8 h-8 flex items-center justify-center text-[var(--text2)] hover:text-[var(--gold2)] hover:bg-[var(--bg3)] active:scale-90 transition-all rounded-full cursor-pointer"
            title="الآية التالية"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        {/* End: Speed, Tafsir, Close */}
        <div className="ap-tools flex items-center gap-1 shrink-0">
          {onChangePlaybackRate && (
            <button
              onClick={nextSpeed}
              className="hidden sm:inline-flex items-center gap-0.5 px-2 h-8 rounded-lg bg-[var(--bg3)] border border-[var(--border2)] text-[0.68rem] font-bold text-[var(--gold2)] hover:border-[var(--gold)]/50 cursor-pointer"
              title="سرعة التلاوة"
            >
              <Gauge className="w-3 h-3" />
              <span>{playbackRate}×</span>
            </button>
          )}

          <button
            onClick={onOpenTafsir}
            className={`${visibleTafsirLabel ? 'flex gap-1 px-2 font-bold text-[0.65rem] text-[var(--gold2)]' : 'hidden xs:flex w-8 text-[var(--text2)]'} h-8 rounded-lg bg-[var(--bg3)] border border-[var(--border2)] items-center justify-center hover:text-[var(--gold2)] cursor-pointer`}
            aria-label={visibleTafsirLabel || 'تفسير الآية'}
            title="تفسير الآية"
          >
            <BookOpen className="w-3.5 h-3.5" />{visibleTafsirLabel}
          </button>

          <button
            onClick={() => setIsMuted((m) => !m)}
            className="hidden md:flex w-8 h-8 rounded-lg bg-[var(--bg3)] border border-[var(--border2)] items-center justify-center text-[var(--text2)] hover:text-[var(--gold2)] cursor-pointer"
            title={isMuted ? 'إلغاء الكتم' : 'كتم'}
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={() => setExpanded(true)}
            className="w-8 h-8 rounded-lg bg-[var(--bg3)] border border-[var(--border2)] flex items-center justify-center text-[var(--gold2)] hover:border-[var(--gold)]/60 cursor-pointer"
            title="المشغل الكامل"
            aria-label="Open full player"
          >
            <ChevronUp className="w-4 h-4" />
          </button>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-[var(--bg3)] border border-[var(--border2)] flex items-center justify-center text-[var(--text3)] hover:text-red-400 cursor-pointer"
            title="إغلاق المشغل"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>

    {/* Full player, laid out like the picture: medallion, title, slider,
        transport, then the playback options card */}
    {expanded && (
      <div className="fp" dir="rtl">
        <div className="fp-top">
          <button type="button" onClick={() => setExpanded(false)} className="fp-close" aria-label="رجوع">
            <ArrowDown className="w-5 h-5" />
          </button>
          <span className="fp-label">المشغل</span>
          <span className="fp-close" aria-hidden="true">
            <SlidersHorizontal className="w-4 h-4" />
          </span>
        </div>

        <div className="fp-medallion">
          <div className="fp-medallion-ring">
            <svg viewBox="0 0 200 200" className="fp-plate" aria-hidden="true">
              <defs>
                <radialGradient id="fpPlateFill" cx="50%" cy="42%" r="62%">
                  <stop offset="0%" stopColor="#F6E3A8" stopOpacity="0.30" />
                  <stop offset="60%" stopColor="#D9B65A" stopOpacity="0.10" />
                  <stop offset="100%" stopColor="#D9B65A" stopOpacity="0" />
                </radialGradient>
              </defs>
              <circle cx="100" cy="100" r="94" fill="url(#fpPlateFill)" stroke="rgba(233,199,102,.75)" strokeWidth="1.6" />
              <circle cx="100" cy="100" r="86" fill="none" stroke="rgba(246,227,168,.45)" strokeWidth="1" />
              <circle cx="100" cy="100" r="78" fill="none" stroke="rgba(233,199,102,.55)" strokeWidth="1.2" strokeDasharray="1.5 7" />
              {Array.from({ length: 24 }).map((_, i) => (
                <g key={i} transform={`rotate(${i * 15} 100 100)`}>
                  <path d="M100 10 l3.4 5.6 -3.4 5.6 -3.4 -5.6z" fill="rgba(246,227,168,.55)" />
                </g>
              ))}
              <text x="100" y="104" textAnchor="middle" fontFamily="Amiri, serif" fontSize="40" fontWeight="700" fill="#F6E3A8">
                مصحف
              </text>
              <text x="100" y="134" textAnchor="middle" fontFamily="Amiri, serif" fontSize="17" fill="#E9C766">
                القرآن الكريم
              </text>
            </svg>
          </div>
        </div>

        <h2 className="fp-title font-amiri">{surahName || 'تلاوة القرآن الكريم'}</h2>
        <p className="fp-reciter">
          القارئ: {reciter ? reciter.name.split('(')[0].trim() : 'مشاري العفاسي'}
          {pageAyahLabel ? ` · ${pageAyahLabel}` : ''}
        </p>

        {repeatActive && repeatAyahText && (
          <div className="fp-ayah">
            <span className="fp-ayah-tag">الآية المُتلوّة</span>
            <p className="fp-ayah-text font-quran">{repeatAyahText}</p>
          </div>
        )}

        <div className="fp-slider">
          <input
            type="range"
            min={0}
            max={Math.max(1, Math.floor(duration))}
            value={Math.min(Math.floor(currentTime), Math.max(1, Math.floor(duration)))}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="موضع التلاوة"
          />
          <div className="fp-times" dir="ltr">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        <div className="fp-transport">
          <button
            type="button"
            onClick={() => onOpenRepeat && onOpenRepeat()}
            className={`fp-side${repeatActive ? ' fp-side-on' : ''}`}
            title="تكرار التلاوة"
            aria-label="تكرار التلاوة"
          >
            <Repeat className="w-5 h-5" />
          </button>
          <button type="button" onClick={() => onSkipAyah(-1)} className="fp-skip" aria-label="الآية السابقة">
            <SkipBack className="w-6 h-6" />
          </button>
          <button type="button" onClick={onTogglePlay} disabled={isLoading} className="fp-play" aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}>
            {isLoading ? <Loader2 className="w-7 h-7 animate-spin" /> : isPlaying ? <Pause className="w-7 h-7 fill-current" /> : <Play className="w-7 h-7 fill-current" />}
          </button>
          <button type="button" onClick={() => onSkipAyah(1)} className="fp-skip" aria-label="الآية التالية">
            <SkipForward className="w-6 h-6" />
          </button>
          <button type="button" onClick={() => setIsMuted((m) => !m)} className="fp-side" title={isMuted ? 'إلغاء الكتم' : 'كتم'}>
            {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>

        <div className="fp-card">
          <div className="fp-card-title">
            <span>خيارات التشغيل</span>
            <ChevronDown className="w-4 h-4" />
          </div>
          <button type="button" className="fp-row" onClick={nextSpeed}>
            <span className="fp-row-ic"><Gauge className="w-4 h-4" /></span>
            <span className="fp-row-label">سرعة التشغيل</span>
            <span className="fp-row-value">{playbackRate}×</span>
          </button>
          <button type="button" className="fp-row" onClick={() => onOpenRepeat && onOpenRepeat()}>
            <span className="fp-row-ic"><Repeat className="w-4 h-4" /></span>
            <span className="fp-row-label">تكرار السورة</span>
            <span className="fp-row-value">{repeatActive ? 'جارٍ' : 'إعداد'}</span>
          </button>
          <div className="fp-row fp-row-static">
            <span className="fp-row-ic"><Volume2 className="w-4 h-4" /></span>
            <span className="fp-row-label">الاستماع في الخلفية</span>
            <span className="fp-row-value">مفعّل</span>
          </div>
          <button type="button" className="fp-row" onClick={onOpenTafsir}>
            <span className="fp-row-ic"><BookOpen className="w-4 h-4" /></span>
            <span className="fp-row-label">تفسير الآية</span>
            <span className="fp-row-value">{visibleTafsirLabel || 'عرض'}</span>
          </button>
          <button type="button" className="fp-row" onClick={() => setIsMuted((m) => !m)}>
            <span className="fp-row-ic">{isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}</span>
            <span className="fp-row-label">الصوت</span>
            <span className="fp-row-value">{isMuted ? 'مكتوم' : 'مسموع'}</span>
          </button>
        </div>
      </div>
    )}
    </>
  );
};
