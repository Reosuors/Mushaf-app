import { useFeaturePaused } from '../utils/featureStatus';
import React, { useState, useEffect, useMemo } from 'react';
import { TRANSLATIONS } from '../data/translations';
import {
  Heart,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  ChevronLeft,
  ShoppingBag,
  Lock,
  Infinity as InfinityIcon,
} from 'lucide-react';
import {
  getDonationMode,
  loadSupportProducts,
  donate,
  finishPendingDonations,
  type DonationMode,
  type SupportProduct,
} from '../utils/donations';
import { MihrabBackdrop, GoldDivider } from './IslamicOrnaments';
import { loadReadingProgress } from '../utils/readingProgress';
import { DONATION_LINKS } from '../data/supportEndpoint';

interface SupportSectionProps {
  lang: string;
}

/**
 * One design for every build; only the payment block changes.
 *  play     → Google Play Billing only (no external link, Play policy)
 *  samsung  → Samsung Galaxy Store build (Samsung IAP)
 *  external → APK / website / Windows / Mac: PayPal + Stripe, custom amount
 */
type SupportVariant = 'play' | 'samsung' | 'external';


/* Official brand marks (Simple Icons paths), used instead of a letter placeholder. */
const PayPalMark: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M15.607 4.653H8.941L6.645 19.251H1.82L4.862 0h7.995c3.754 0 6.375 2.294 6.473 5.513-.648-.478-2.105-.86-3.722-.86m6.57 5.546c0 3.41-3.01 6.853-6.958 6.853h-2.493L11.595 24H6.74l1.845-11.538h3.592c4.208 0 7.346-3.634 7.153-6.949a5.24 5.24 0 0 1 2.848 4.686M9.653 5.546h6.408c.907 0 1.942.222 2.363.541-.195 2.741-2.655 5.483-6.441 5.483H8.714Z" />
  </svg>
);

const StripeMark: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z" />
  </svg>
);

const KOFI_URL = DONATION_LINKS.kofi;
const PAYPAL_URL = DONATION_LINKS.paypal || KOFI_URL;
const STRIPE_URL = DONATION_LINKS.stripe || KOFI_URL;
const SAMSUNG_AMOUNTS = [5, 10, 25, 50, 100];
const EXTERNAL_AMOUNTS = [5, 10, 25, 50];

export const SupportSection: React.FC<SupportSectionProps> = ({ lang }) => {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.ar;
  const paymentsPaused = useFeaturePaused('app_support');
  const isRtl = lang === 'ar' || lang === 'ur' || lang === 'fa';
  const ar = lang === 'ar';

  const [stats, setStats] = useState({ surahs: 0, azkar: 0, tasbih: 0 });
  const [mode, setMode] = useState<DonationMode | null>(null);

  useEffect(() => {
    let alive = true;
    getDonationMode().then((m) => alive && setMode(m));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    // Real usage only: never show invented counts to a new user.
    const progress = loadReadingProgress();
    setStats({
      surahs: progress.completedSurahs.length,
      azkar: parseInt(localStorage.getItem('azkar_read') || '0', 10) || 0,
      tasbih: parseInt(localStorage.getItem('tasbih_lifetime') || '0', 10) || 0,
    });
  }, []);

  const forced = (window as any).__mushafSupportVariant as SupportVariant | undefined;
  const variant: SupportVariant = forced || (mode === 'play' ? 'play' : 'external');

  const heroTitle =
    t.supportHeroTitle || (ar ? 'ساهم في استمرار التطوير والصدقة الجارية' : 'Support ongoing development and a lasting charity');
  const heroDesc =
    t.supportHeroDesc ||
    (ar
      ? 'مصحف هو تطبيق وقفي مجاني بالكامل وخالٍ من الإعلانات. دعمك يساهم في تغطية تكاليف الخوادم وتطوير مزايا إسلامية جديدة للجميع.'
      : 'Mushaf is a fully free, ad-free waqf app. Your support covers server costs and new Islamic features for everyone.');

  return (
    <div className="sup-wrap" data-variant={variant}>
      <div className="sup-grid">
        <section className="sup-hero">
          <div className="sup-heart">
            <Heart />
          </div>
          <h2 className="sup-title">{heroTitle}</h2>
          <p className="sup-desc">{heroDesc}</p>

          {paymentsPaused ? (
            <p className="sup-note">
              {isRtl ? 'دفعات الدعم متوقفة مؤقتاً.' : 'Support payments are temporarily paused.'}
            </p>
          ) : variant === 'play' ? (
            <PlayBlock lang={lang} />
          ) : variant === 'samsung' ? (
            <SamsungBlock lang={lang} />
          ) : (
            <ExternalBlock lang={lang} />
          )}
        </section>

        <div className="sup-side">
          <div className="sup-card">
            <div className="sup-card-head">
              <Sparkles />
              <h3>{isRtl ? 'سجل عباداتك في التطبيق' : 'Your App Activity Log'}</h3>
            </div>
            <div className="sup-tiles">
              <div className="sup-tile">
                <span className="sup-tile-num">{stats.surahs}</span>
                <span className="sup-tile-lbl">{isRtl ? 'سور مقروءة' : 'Surahs Read'}</span>
              </div>
              <div className="sup-tile">
                <span className="sup-tile-num">{stats.azkar}</span>
                <span className="sup-tile-lbl">{isRtl ? 'أذكار مقروءة' : 'Azkar Read'}</span>
              </div>
              <div className="sup-tile">
                <span className="sup-tile-num">{stats.tasbih}</span>
                <span className="sup-tile-lbl">{isRtl ? 'تسبيحة' : 'Tasbih Done'}</span>
              </div>
            </div>
          </div>

          <div className="sup-privacy">
            <div className="sup-privacy-icon">
              <ShieldCheck />
            </div>
            <div>
              <h4>{isRtl ? '١٠٠٪ بدون إعلانات وتتبع' : '100% Ad-Free & Private'}</h4>
              <p>
                {isRtl
                  ? 'لا نعرض إعلانات تجارية. اقرأ سياسة الخصوصية من قسم «عن التطبيق» لتعرف كيف تعمل الميزات الاختيارية.'
                  : 'No commercial ads. See About for the privacy policy and how optional features use data.'}
              </p>
            </div>
          </div>
        </div>
      </div>

      <section className="sup-dua">
        <span className="sup-dua-lbl">{isRtl ? 'دعاء للمستخدمين والداعمين' : 'Dua for Supporters'}</span>
        <GoldDivider className="w-32 mx-auto opacity-65" />
        <p className="sup-dua-text">
          «اللَّهُمَّ اجْعَلِ القُرْآنَ العَظِيمَ رَبِيعَ قُلُوبِنَا، وَنُورَ صُدُورِنَا، وَجَلَاءَ أَحْزَانِنَا، وَذَهَابَ هُمُومِنَا»
        </p>
      </section>
    </div>
  );
};

/* ---------------------------------------------------------------- Play ---- */

const PlayBlock: React.FC<{ lang: string }> = ({ lang }) => {
  const ar = lang === 'ar';
  const [products, setProducts] = useState<SupportProduct[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<null | 'success' | 'pending' | 'error'>(null);

  useEffect(() => {
    let alive = true;
    let stop = () => {};
    loadSupportProducts().then((list) => {
      if (!alive) return;
      setProducts(list);
      const sorted = [...list].sort((a, b) => (a.priceMicros || 0) - (b.priceMicros || 0));
      const middle = sorted[Math.min(2, sorted.length - 1)];
      setPicked(middle ? middle.productId : null);
    });
    finishPendingDonations(() => alive && setNote('success')).then((r) => (stop = r));
    return () => {
      alive = false;
      stop();
    };
  }, []);

  const give = async () => {
    if (busy || !picked) return;
    setBusy(true);
    setNote(null);
    const status = await donate(picked);
    setBusy(false);
    if (status !== 'cancelled') setNote(status);
  };

  if (products === null) {
    return (
      <p id="play-donation-loading" className="sup-note animate-pulse">
        {ar ? 'جارِ تحميل خيارات الدعم…' : 'Loading support options…'}
      </p>
    );
  }

  if (products.length === 0) {
    return (
      <div id="play-donation-unavailable" className="sup-unavailable">
        {ar ? 'التبرع عبر جوجل بلاي غير متاح حالياً' : 'Donating through Google Play is not available right now'}
        <span className="block">
          {ar ? 'جزاك الله خيراً على نيّتك، حاول لاحقاً إن شاء الله' : 'Thank you for the thought, please try again later'}
        </span>
      </div>
    );
  }

  return (
    <div id="play-donation" className="sup-pay">
      <div className="sup-chips">
        {products.map((p) => (
          <button
            key={p.productId}
            data-product={p.productId}
            onClick={() => setPicked(p.productId)}
            className={`sup-chip${picked === p.productId ? ' is-on' : ''}`}
          >
            {picked === p.productId && <CheckCircle2 className="sup-chip-tick" />}
            <span dir="ltr">{p.price}</span>
          </button>
        ))}
      </div>

      <button
        id="play-donation-btn"
        onClick={give}
        disabled={busy || !picked}
        className="sup-btn sup-btn-play"
      >
        <span className="sup-btn-label">
          {busy ? '…' : ar ? 'تبرع الآن عبر Google Play' : 'Donate now with Google Play'}
        </span>
        <span className="sup-btn-icon">
          <Heart />
        </span>
      </button>

      <div className="sup-secure">
        <span className="sup-secure-line" />
        <span className="sup-secure-lbl">
          <ShieldCheck />
          {ar ? 'الدفع الآمن عبر Google Play' : 'Secure payment through Google Play'}
        </span>
        <span className="sup-play-mark" aria-hidden="true">
          ▶
        </span>
        <span className="sup-secure-line" />
      </div>

      <p className="sup-fine">
        {ar
          ? 'سيتم خصم المبلغ من رصيدك أو وسيلة الدفع في حسابك. يمكنك إدارة تبرعاتك من متجر Play.'
          : 'The amount is charged to your balance or payment method. You can review your purchases in the Play Store.'}
      </p>

      <div className="sup-strip">
        {ar ? 'تبرع اختياري • دفعة واحدة • بدون اشتراك' : 'Optional • one-time • no subscription'}
      </div>

      {note === 'success' && (
        <div id="play-donation-thanks" className="sup-thanks">
          <CheckCircle2 />
          <span>
            {ar
              ? 'جزاك الله خيراً! وصل دعمك، شكراً لأنك ساهمت في استمرار التطبيق'
              : 'Thank you! Your support arrived and helps keep the app going'}
          </span>
        </div>
      )}
      {note === 'pending' && (
        <p className="sup-note">
          {ar ? 'الدفع قيد المعالجة، وسيُحتسب دعمك فور اكتماله' : 'Your payment is processing; it will count once it completes'}
        </p>
      )}
      {note === 'error' && (
        <p className="sup-note">{ar ? 'لم تكتمل العملية، حاول مرة أخرى' : 'The payment did not go through, please try again'}</p>
      )}
    </div>
  );
};

/* ------------------------------------------------------------- Samsung ---- */

const SamsungBlock: React.FC<{ lang: string }> = ({ lang }) => {
  const ar = lang === 'ar';
  const [amount, setAmount] = useState(10);

  return (
    <div id="samsung-donation" className="sup-pay">
      <div className="sup-pick-lbl">
        <ChevronLeft className="sup-pick-chev" />
        <span>{ar ? 'اختر مبلغ الدعم' : 'Choose a support amount'}</span>
      </div>

      <div className="sup-chips sup-chips-5">
        {SAMSUNG_AMOUNTS.map((v) => (
          <button
            key={v}
            data-amount={v}
            onClick={() => setAmount(v)}
            className={`sup-chip${amount === v ? ' is-on' : ''}`}
          >
            <span dir="rtl">{v} ر.س</span>
          </button>
        ))}
      </div>

      <a
        id="samsung-donation-btn"
        href={KOFI_URL}
        target="_blank"
        rel="noopener noreferrer"
        data-pending="samsung-iap"
        className="sup-btn sup-btn-samsung"
      >
        <span className="sup-btn-icon">
          <ShoppingBag />
        </span>
        <span className="sup-btn-label">{ar ? 'تبرع الآن عبر Samsung' : 'Donate now with Samsung'}</span>
        <ChevronLeft className="sup-btn-chev" />
      </a>

      <p className="sup-lock">
        <Lock />
        {ar ? 'دفع آمن ومشفّر عبر متجر Samsung Galaxy' : 'Secure, encrypted payment through the Samsung Galaxy Store'}
      </p>
      <p className="sup-fine">
        {ar
          ? 'سيتم خصم المبلغ من رصيد حساب Samsung الخاص بك. جزاك الله خيراً على نيتك.'
          : 'The amount is charged to your Samsung account balance. May Allah reward your intention.'}
      </p>
    </div>
  );
};

/* ------------------------------------------------------------ External ---- */

const ExternalBlock: React.FC<{ lang: string }> = ({ lang }) => {
  const ar = lang === 'ar';
  const [amount, setAmount] = useState<number | 'custom'>(25);
  const [custom, setCustom] = useState('');
  const isCustom = amount === 'custom';
  const value = useMemo(() => (isCustom ? custom : String(amount)), [isCustom, custom, amount]);

  const withAmount = (base: string) => (value ? `${base}${base.includes('?') ? '&' : '?'}amount=${encodeURIComponent(value)}` : base);
  const paypalHref = useMemo(() => withAmount(PAYPAL_URL), [value]);
  const stripeHref = useMemo(() => withAmount(STRIPE_URL), [value]);

  return (
    <div id="external-donation" className="sup-pay">
      <p className="sup-sub">{ar ? 'صدقتك الجارية تصل مباشرة لدعم استمرار المشروع' : 'Your sadaqah goes straight to keeping the project going'}</p>

      <div className="sup-pick-lbl">
        <span className="sup-pick-line" />
        <span>{ar ? 'اختر مبلغ التبرع' : 'Choose a donation amount'}</span>
        <span className="sup-pick-line" />
      </div>

      <div className="sup-chips sup-chips-5">
        {EXTERNAL_AMOUNTS.map((v) => (
          <button
            key={v}
            data-amount={v}
            onClick={() => setAmount(v)}
            className={`sup-chip${amount === v ? ' is-on' : ''}`}
          >
            {amount === v && <CheckCircle2 className="sup-chip-tick" />}
            <span dir="ltr">${v}</span>
          </button>
        ))}
        <button
          data-amount="custom"
          onClick={() => setAmount('custom')}
          className={`sup-chip${isCustom ? ' is-on' : ''}`}
        >
          {ar ? 'مبلغ آخر' : 'Other'}
        </button>
      </div>

      <label className="sup-custom">
          <span className="sup-custom-sym">$</span>
          <input
            type="number"
            min={1}
            inputMode="decimal"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
          placeholder={ar ? 'أدخل مبلغاً مخصصاً (بالدولار الأمريكي)' : 'Enter a custom amount (USD)'}
        />
      </label>

      <div className="sup-pay-btns">
        <a
          id="kofi-donation-btn"
          href={paypalHref}
          target="_blank"
          rel="noopener noreferrer"
          data-pending="paypal"
          className="sup-pay-btn sup-pay-paypal"
        >
          <span className="sup-pay-mark sup-pay-word">PayPal</span>
          <span className="sup-pay-txt">{ar ? 'تبرع عبر PayPal' : 'Donate with PayPal'}</span>
          <span className="sup-pay-glyph" aria-hidden="true">
            <PayPalMark />
          </span>
        </a>
        <a
          id="stripe-donation-btn"
          href={stripeHref}
          target="_blank"
          rel="noopener noreferrer"
          data-pending="stripe"
          className="sup-pay-btn sup-pay-stripe"
        >
          <span className="sup-pay-mark sup-pay-word sup-pay-word-stripe">stripe</span>
          <span className="sup-pay-txt">{ar ? 'تبرع عبر Stripe' : 'Donate with Stripe'}</span>
          <Lock className="sup-pay-lock" />
        </a>
      </div>

      <div className="sup-trust">
        <span>
          <ShieldCheck /> {ar ? 'دفع آمن ومشفّر ١٠٠٪' : '100% secure payment'}
        </span>
        <span>
          <Heart /> {ar ? 'صدقة جارية بإذن الله' : 'A lasting charity, in sha Allah'}
        </span>
        <span>
          <InfinityIcon /> {ar ? 'تبرع لمرة واحدة' : 'One-time donation'}
        </span>
      </div>

      <p className="sup-fine">
        {ar
          ? 'بالضغط على أي زر تبرع سيتم تحويلك إلى صفحة الدفع الآمنة الخاصة بـ PayPal أو Stripe لإتمام عملية التبرع.'
          : 'Tapping either button takes you to the secure PayPal or Stripe payment page to finish the donation.'}
      </p>
    </div>
  );
};
