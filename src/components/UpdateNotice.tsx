import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Download } from 'lucide-react';
import { getDonationMode } from '../utils/donations';
import { availableUpdate, DOWNLOAD_URL, RELEASE_API, type ReleaseAsset } from '../utils/releaseUpdate';

const DISMISSED_KEY = 'mushaf_dismissed_update_version';
const CHECK_GAP_MS = 6 * 60 * 60 * 1000;

async function platformAsset(): Promise<ReleaseAsset | null> {
  if (Capacitor.getPlatform() === 'android') {
    // Play installs update through the store. Don't point them at a sideloaded APK.
    return (await getDonationMode()) === 'external' ? 'Mushaf.apk' : null;
  }
  if (location.protocol === 'app:' && location.hostname === 'mushaf') {
    if (/Windows/i.test(navigator.userAgent)) return 'Mushaf-Setup.exe';
    if (/Macintosh/i.test(navigator.userAgent)) return 'Mushaf.dmg';
  }
  // Regular websites and installed PWAs update via their web assets, not a binary.
  return null;
}

export function UpdateNotice({ lang }: { lang: string }) {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    const buildVersion = import.meta.env.VITE_APP_VERSION;
    if (!buildVersion) return;
    let cancelled = false;
    let request: AbortController | undefined;
    let checkedAt = 0;
    const check = async () => {
      if (cancelled || document.hidden || navigator.onLine === false || Date.now() - checkedAt < CHECK_GAP_MS) return;
      checkedAt = Date.now();
      const asset = await platformAsset();
      if (cancelled || !asset) return;
      request = new AbortController();
      const timeout = setTimeout(() => request?.abort(), 8000);
      try {
        const response = await fetch(RELEASE_API, { signal: request.signal, cache: 'no-store' });
        const latest = response.ok ? availableUpdate(buildVersion, await response.json(), asset) : null;
        let dismissed: string | null = null;
        try { dismissed = localStorage.getItem(DISMISSED_KEY); } catch { /* optional */ }
        if (!cancelled && latest && dismissed !== latest) setVersion(latest);
      } catch { /* an offline app should open normally */ }
      finally { clearTimeout(timeout); }
    };
    void check();
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    return () => {
      cancelled = true;
      request?.abort();
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
    };
  }, []);
  if (!version) return null;
  const ar = lang === 'ar';
  const desktop = location.protocol === 'app:';
  return (
    <aside dir={ar ? 'rtl' : 'ltr'} aria-live="polite" className="mx-auto flex w-full max-w-5xl shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--border)] bg-[var(--bg2)] px-4 py-2 text-sm">
      <Download className="size-4 shrink-0 text-[var(--gold)]" aria-hidden="true" />
      <div className="grow">
        <p className="font-semibold">{ar ? 'تحديث مصحف متاح' : 'Mushaf update available'} <bdi className="font-normal">v{version}</bdi></p>
        <p className="text-xs text-[var(--text2)]">{ar ? 'حمّل الإصدار الجديد للحصول على آخر الإصلاحات والتحسينات.' : 'Download the latest version for fixes and improvements.'}</p>
      </div>
      <div className="flex items-center gap-3">
        <a href={DOWNLOAD_URL} target={desktop ? '_blank' : undefined} rel="noopener noreferrer" className="rounded-md bg-[var(--gold)] px-3 py-1.5 font-bold text-black">
          {ar ? 'تحميل التحديث' : 'Download update'}
        </a>
        <button type="button" className="px-2 py-1.5 underline underline-offset-2" onClick={() => {
          try { localStorage.setItem(DISMISSED_KEY, version); } catch { /* optional */ }
          setVersion(null);
        }}>{ar ? 'لاحقاً' : 'Later'}</button>
      </div>
    </aside>
  );
}
