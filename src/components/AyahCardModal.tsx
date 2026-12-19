import React, { useEffect, useState, useRef } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { ayahCardImage } from '../utils/ayahCardImage';
import '../quranTypography.css';
import { 
  Image as ImageIcon, 
  Download, 
  Share2, 
  Copy, 
  Check, 
  X, 
  Sparkles, 
  Palette, 
  Type,
  BookOpen
} from 'lucide-react';
import { AyahCardData, QuranFontId } from '../types';
import { QURAN_FONTS } from '../data/designStyles';

const AndroidCard = registerPlugin<{
  save(options: { png: string; name: string }): Promise<{ cancelled?: boolean }>;
  share(options: { png: string; name: string; title: string }): Promise<void>;
}>('AyahCard');

const CARD_FONTS: Record<QuranFontId, string> = {
  amiri_quran: 'Mushaf Amiri Quran', scheherazade: 'Mushaf Scheherazade', noto_naskh: 'Mushaf Noto Naskh',
  reem_kufi: 'Mushaf Reem Kufi', amiri: 'Mushaf Amiri',
};

interface AyahCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: AyahCardData | null;
  lang: string;
}

interface CardThemeOption {
  id: string;
  nameAr: string;
  bgGradient: string;
  textColor: string;
  goldColor: string;
  borderColor: string;
  canvasBg: string[]; // For canvas gradient
}

const CARD_THEMES: CardThemeOption[] = [
  {
    id: 'royal-gold',
    nameAr: 'الليل والذهب الملكي',
    bgGradient: 'from-zinc-950 via-stone-900 to-black',
    textColor: '#f5eedb',
    goldColor: '#d4af37',
    borderColor: '#382f1b',
    canvasBg: ['#0d0d0d', '#17140e', '#050505'],
  },
  {
    id: 'kaaba-black',
    nameAr: 'كسوة الكعبة المشرفة',
    bgGradient: 'from-black via-zinc-950 to-neutral-950',
    textColor: '#ffffff',
    goldColor: '#f5c542',
    borderColor: '#3a3219',
    canvasBg: ['#000000', '#0a0a0a', '#000000'],
  },
  {
    id: 'emerald-oasis',
    nameAr: 'الزمرد الأخضر والروضة',
    bgGradient: 'from-emerald-950 via-teal-950 to-zinc-950',
    textColor: '#ecfdf5',
    goldColor: '#34d399',
    borderColor: '#064e3b',
    canvasBg: ['#021c10', '#062d1c', '#02120a'],
  },
  {
    id: 'andalus-navy',
    nameAr: 'كحلي الأندلس والياقوت',
    bgGradient: 'from-slate-950 via-sky-950 to-neutral-950',
    textColor: '#f0f9ff',
    goldColor: '#38bdf8',
    borderColor: '#0c4a6e',
    canvasBg: ['#041326', '#092140', '#020b17'],
  },
  {
    id: 'vintage-sepia',
    nameAr: 'ورق المصحف العتيق',
    bgGradient: 'from-amber-100 via-amber-50 to-stone-200',
    textColor: '#291e0b',
    goldColor: '#854d0e',
    borderColor: '#d1c094',
    canvasBg: ['#f7eedb', '#ede2c4', '#f5ebd3'],
  },
  {
    id: 'rose-ruby',
    nameAr: 'عقيق الصحراء والورد',
    bgGradient: 'from-rose-950 via-neutral-950 to-zinc-950',
    textColor: '#fff1f2',
    goldColor: '#fb7185',
    borderColor: '#881337',
    canvasBg: ['#1a040b', '#260812', '#0f0206'],
  },
];

export const AyahCardModal: React.FC<AyahCardModalProps> = ({
  isOpen,
  onClose,
  data,
  lang,
}) => {
  const isRtl = lang === 'ar';
  const [selectedThemeId, setSelectedThemeId] = useState<string>('royal-gold');
  const [selectedFontId, setSelectedFontId] = useState<QuranFontId>('amiri_quran');
  const [includeTranslation, setIncludeTranslation] = useState<boolean>(true);
  const [includeBadge, setIncludeBadge] = useState<boolean>(true);
  const [copiedText, setCopiedText] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState(false);
  const [textSize, setTextSize] = useState(44);
  const [status, setStatus] = useState('');
  const [cardImage, setCardImage] = useState<{ key: string; url: string; file: File } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const currentTheme = CARD_THEMES.find((t) => t.id === selectedThemeId) || CARD_THEMES[0];
  const currentFont = QURAN_FONTS.find((f) => f.id === selectedFontId) || QURAN_FONTS[0];
  const badge = data ? (isRtl ? `سورة ${data.surahNameAr} • آية ${data.ayahNumber}` : `Surah ${data.surahNameAr} • Ayah ${data.ayahNumber}`) : '';
  const name = data ? `Ayah-${data.surahNumber}-${data.ayahNumber}.png` : '';
  const family = CARD_FONTS[currentFont.id];
  const translation = includeTranslation && data?.translationText ? data.translationText : undefined;
  const key = JSON.stringify([data?.ayahText, name, badge, translation, currentTheme.id, family, textSize, includeBadge]);
  const currentImage = cardImage?.key === key ? cardImage : null;
  useEffect(() => {
    if (!isOpen || !data) return;
    let active = true;
    let url: string | undefined;
    setStatus('');
    void ayahCardImage({ verse: data.ayahText, rtl: isRtl, translation, badge: includeBadge ? badge : undefined,
      header: '﷽', footer: 'روح المصحف الشريف', family, size: textSize, theme: currentTheme }).then(blob => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setCardImage({ key, url, file: new File([blob], name, { type: 'image/png' }) });
      }).catch(() => { if (active) setStatus(isRtl ? 'تعذّر إنشاء البطاقة. جرّب خطاً آخر.' : 'Could not prepare the card. Try another font.'); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); setCardImage(old => old?.key === key ? null : old); };
  }, [key, isOpen]);

  if (!isOpen || !data) return null;

  const handleCopyText = () => {
    const fullText = `﴿ ${data.ayahText} ﴾ [سورة ${data.surahNameAr}: ${data.ayahNumber}]${
      includeTranslation && data.translationText ? `\n"${data.translationText}"` : ''
    }\n— تم الإنشاء عبر تطبيق روح المصحف`;
    navigator.clipboard.writeText(fullText);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  async function imageAction(share: boolean) {
    if (!currentImage || isExporting) return;
    setIsExporting(true);
    setStatus('');
    try {
      if (Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('AyahCard')) {
        const png = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => { const encoded = typeof reader.result === 'string' ? reader.result.split(',', 2)[1] : undefined; if (encoded?.startsWith('iVBORw0KGgo')) resolve(encoded); else reject(new Error('Invalid PNG')); };
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(currentImage.file);
        });
        if (share) await AndroidCard.share({ png, name, title: badge });
        else if (!(await AndroidCard.save({ png, name })).cancelled) setStatus(isRtl ? 'حُفظت الصورة.' : 'Image saved.');
      } else if (share && navigator.canShare?.({ files: [currentImage.file] })) {
        await navigator.share({ files: [currentImage.file], title: badge });
      } else {
        const link = document.createElement('a');
        link.download = name; link.href = currentImage.url;
        document.body.append(link); link.click(); link.remove();
        setStatus(share ? (isRtl ? 'نُزّلت الصورة لتشاركها.' : 'The PNG was downloaded so you can share it.') : (isRtl ? 'بدأ تنزيل الصورة.' : 'Image download started.'));
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setStatus(isRtl ? 'تعذّر حفظ الصورة أو مشاركتها.' : 'Could not save or share the image.');
    } finally { setIsExporting(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
      <div 
        role="dialog" aria-modal="true" aria-label={isRtl ? 'تصميم ومشاركة بطاقة الآية' : 'Ayah Card Studio & Share'} className="relative w-full max-w-3xl max-h-[92vh] flex flex-col bg-[var(--bg)] border border-[var(--border2)] rounded-3xl shadow-2xl overflow-hidden text-[var(--text)]"
        dir={isRtl ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border2)] bg-[var(--bg2)]/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[var(--gold)]/15 border border-[var(--gold)]/30 flex items-center justify-center text-[var(--gold)]">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[var(--gold2)]">
                {isRtl ? 'تصميم ومشاركة بطاقة الآية' : 'Ayah Card Studio & Share'}
              </h2>
              <p className="text-xs text-[var(--text2)]">
                {isRtl ? `سورة ${data.surahNameAr} • آية ${data.ayahNumber}` : `Surah ${data.surahNameAr} • Ayah ${data.ayahNumber}`}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label={isRtl ? 'إغلاق' : 'Close'}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--text2)] hover:text-[var(--text)] hover:bg-[var(--bg3)] transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Studio Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* Visual Card Preview */}
          <div className="flex justify-center">
            <div
              ref={cardRef}
              className={`w-full max-w-lg rounded-3xl p-6 sm:p-8 bg-gradient-to-b ${currentTheme.bgGradient} border-2 shadow-2xl relative overflow-hidden text-center transition-all duration-300`}
              style={{ borderColor: currentTheme.goldColor }}
            >
              {/* Inner Decorative Double Border */}
              <div 
                className="absolute inset-3 rounded-2xl border pointer-events-none"
                style={{ borderColor: `${currentTheme.goldColor}40` }}
              />

              {/* Bismillah */}
              <div className="text-xl sm:text-2xl mb-4 select-none font-quran" style={{ color: currentTheme.goldColor }}>
                ﷽
              </div>

              {/* Badge */}
              {includeBadge && (
                <div 
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold mb-5 border select-none"
                  style={{ 
                    backgroundColor: `${currentTheme.goldColor}15`,
                    borderColor: `${currentTheme.goldColor}40`,
                    color: currentTheme.goldColor
                  }}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>سورة {data.surahNameAr} • آية {data.ayahNumber}</span>
                </div>
              )}

              {/* Ayah Quran Text */}
              <div 
                className="font-quran leading-loose text-lg sm:text-2xl dir-rtl select-text mb-6"
                style={{ 
                  fontFamily: `"${family}", ${currentFont.fontFamily}`,
                  fontSize: `calc(clamp(1.125rem, 4vw, 1.5rem) * ${textSize / 44})`,
                  color: currentTheme.textColor
                }}
              >
                ﴿ {data.ayahText} ﴾
              </div>

              {/* Translation Text */}
              {includeTranslation && data.translationText && (
                <div 
                  className="text-xs sm:text-sm italic leading-relaxed pt-4 border-t dir-ltr select-text opacity-90"
                  style={{ 
                    borderColor: `${currentTheme.goldColor}30`,
                    color: currentTheme.goldColor
                  }}
                >
                  "{data.translationText}"
                </div>
              )}

              {/* Watermark Footer */}
              <div 
                className="mt-6 text-[0.68rem] tracking-wider font-sans select-none"
                style={{ color: `${currentTheme.goldColor}80` }}
              >
                روح المصحف الشريف
              </div>
            </div>
          </div>

          {/* Customization Controls */}
          <div className="space-y-4 bg-[var(--bg2)]/50 border border-[var(--border2)] rounded-2xl p-4 sm:p-5">
            {/* Background Style Picker */}
            <div>
              <label className="text-xs font-bold text-[var(--gold2)] flex items-center gap-1.5 mb-2.5">
                <Palette className="w-3.5 h-3.5" />
                <span>{isRtl ? 'تخصيص نمط البطاقة والخلفية:' : 'Card Theme & Gradient:'}</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {CARD_THEMES.map((theme) => (
                  <button
                    key={theme.id}
                    onClick={() => setSelectedThemeId(theme.id)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all text-right flex items-center justify-between cursor-pointer ${
                      selectedThemeId === theme.id
                        ? 'border-[var(--gold)] bg-[var(--gold)]/15 text-[var(--gold2)] shadow-sm'
                        : 'border-[var(--border2)] bg-[var(--bg)] text-[var(--text2)] hover:border-[var(--gold)]/40'
                    }`}
                  >
                    <span>{theme.nameAr}</span>
                    <span 
                      className="w-3.5 h-3.5 rounded-full border border-white/20"
                      style={{ backgroundColor: theme.goldColor }}
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* Font Family Picker */}
            <div>
              <label className="text-xs font-bold text-[var(--gold2)] flex items-center gap-1.5 mb-2.5">
                <Type className="w-3.5 h-3.5" />
                <span>{isRtl ? 'الخط القرآني:' : 'Quranic Font:'}</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {QURAN_FONTS.slice(0, 3).map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setSelectedFontId(f.id)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      selectedFontId === f.id
                        ? 'border-[var(--gold)] bg-[var(--gold)]/15 text-[var(--gold2)]'
                        : 'border-[var(--border2)] bg-[var(--bg)] text-[var(--text2)] hover:border-[var(--gold)]/40'
                    }`}
                  >
                    {isRtl ? f.nameAr : f.nameEn}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex flex-wrap items-center gap-2 text-xs font-bold text-[var(--gold2)]">
              <span>{isRtl ? 'حجم نص الآية' : 'Verse text size'}</span>
              <select value={textSize} onChange={event => setTextSize(Number(event.currentTarget.value))}
                className="min-h-9 rounded-xl border border-[var(--border2)] bg-[var(--bg)] px-2 text-[var(--text)]">
                <option value={36}>{isRtl ? 'صغير' : 'Small'}</option>
                <option value={44}>{isRtl ? 'متوسط' : 'Medium'}</option>
                <option value={52}>{isRtl ? 'كبير' : 'Large'}</option>
              </select>
            </label>

            {/* Toggle Switches */}
            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[var(--border2)]/50 text-xs">
              <label className="flex items-center gap-2 cursor-pointer text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={includeTranslation}
                  onChange={(e) => setIncludeTranslation(e.target.checked)}
                  className="rounded border-[var(--border2)] text-[var(--gold)] focus:ring-[var(--gold)] cursor-pointer"
                />
                <span>{isRtl ? 'إدراج الترجمة الإنجليزية' : 'Include English translation'}</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={includeBadge}
                  onChange={(e) => setIncludeBadge(e.target.checked)}
                  className="rounded border-[var(--border2)] text-[var(--gold)] focus:ring-[var(--gold)] cursor-pointer"
                />
                <span>{isRtl ? 'إدراج اسم السورة ورقم الآية' : 'Include Surah badge'}</span>
              </label>
            </div>
          </div>
        </div>

        {status && <p role="status" className="px-6 pt-2 text-xs text-[var(--text2)]">{status}</p>}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-[var(--border2)] bg-[var(--bg2)]/80">
          <button
            onClick={handleCopyText}
            className="px-4 py-2.5 rounded-xl bg-[var(--bg3)] border border-[var(--border2)] hover:border-[var(--gold)] text-xs font-bold text-[var(--text)] flex items-center gap-2 cursor-pointer transition-all active:scale-95"
          >
            {copiedText ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copiedText ? (isRtl ? 'تم نسخ النص!' : 'Copied!') : (isRtl ? 'نسخ النص' : 'Copy Text')}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => void imageAction(true)}
              disabled={!currentImage || isExporting}
              className="px-4 py-2.5 rounded-xl bg-[var(--bg3)] border border-[var(--border2)] hover:border-[var(--gold)] text-xs font-bold text-[var(--gold2)] flex items-center gap-2 cursor-pointer transition-all active:scale-95"
            >
              <Share2 className="w-4 h-4" />
              <span>{isRtl ? 'مشاركة الصورة' : 'Share image'}</span>
            </button>

            <button
              onClick={() => void imageAction(false)}
              disabled={!currentImage || isExporting}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[var(--gold)] to-amber-500 text-black font-bold text-xs flex items-center gap-2 hover:brightness-110 active:scale-95 transition-all cursor-pointer shadow-lg disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>{isExporting ? (isRtl ? 'جارِ التوليد...' : 'Exporting...') : (isRtl ? 'تحميل كصورة عالية الدقة (PNG)' : 'Download Image')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
