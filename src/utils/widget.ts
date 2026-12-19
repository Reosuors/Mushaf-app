import { registerPlugin } from '@capacitor/core';

export interface WidgetLaunchTarget { surah?: number; ayah?: number; section?: string }

interface WidgetBridgePlugin {
  setWidgetData(options: {
    mode?: 'ayah' | 'prayer';
    ayah?: string;
    surah?: string;
    prayers?: string;
    city?: string;
    country?: string;
    method?: number;
    school?: 0 | 1;
    zone?: string;
    prayerTomorrow?: string;
    tomorrowDate?: string;
    prayerEvents?: string;
    prayerRequest?: string;
    timings?: string; // JSON {Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha} "HH:mm"
    date?: string; // YYYY-MM-DD the timings belong to
    accent?: string; // widget accent colour, e.g. "#D4AF37"
  }): Promise<{ updated: boolean }>;
  getLaunchTarget(): Promise<WidgetLaunchTarget>;
  addListener(event: 'widgetOpen', fn: (t: WidgetLaunchTarget) => void): Promise<{ remove: () => void }>;
}

const WidgetBridge = registerPlugin<WidgetBridgePlugin>('WidgetBridge');
const isNative = () => !!(window as any).Capacitor?.isNativePlatform?.();

export async function syncWidgetData(data: Parameters<WidgetBridgePlugin['setWidgetData']>[0]): Promise<void> {
  if (!isNative()) return; // widgets exist only in the Android app
  try {
    await WidgetBridge.setWidgetData(data);
  } catch (error) {
    console.debug('Widget sync unavailable:', error);
  }
}

/** When the app was opened from a home-screen widget, where should it go? (Android only) */
export async function listenForWidgetLaunch(go: (t: WidgetLaunchTarget) => void): Promise<() => void> {
  if (!isNative()) return () => {};
  try {
    const first = await WidgetBridge.getLaunchTarget();
    if (first && (first.surah || first.section)) go(first);
    const h = await WidgetBridge.addListener('widgetOpen', (t) => go(t));
    return () => h.remove();
  } catch {
    return () => {};
  }
}

/** Home-screen widget accent colours (same family as the app themes). */
export const WIDGET_ACCENTS: { id: string; color: string; nameAr: string }[] = [
  { id: 'gold', color: '#D4AF37', nameAr: 'ذهبي (الأساسي)' },
  { id: 'ocean', color: '#6FC3E8', nameAr: 'سماوي' },
  { id: 'amethyst', color: '#C99BE0', nameAr: 'بنفسجي' },
  { id: 'rose', color: '#C25874', nameAr: 'وردي' },
  { id: 'teal', color: '#14A08F', nameAr: 'زمردي بحري' },
  { id: 'green', color: '#45B878', nameAr: 'أخضر' },
  { id: 'silver', color: '#C9CFD4', nameAr: 'فضي' },
];
const ACCENT_KEY = 'mushaf_widget_accent';
export function loadWidgetAccent(): string {
  try {
    const v = localStorage.getItem(ACCENT_KEY);
    if (v && /^#[0-9A-Fa-f]{6}$/.test(v)) return v;
  } catch {}
  return WIDGET_ACCENTS[0].color;
}
export async function saveWidgetAccent(color: string): Promise<void> {
  try {
    localStorage.setItem(ACCENT_KEY, color);
  } catch {}
  await syncWidgetData({ accent: color });
}
