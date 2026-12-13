import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

/**
 * Daily reminders:
 *  - Ayah of the Day, every morning at the chosen time (opens the app at that ayah).
 *  - Reading goal reminder in the evening if today's ward isn't done yet.
 * Native (APK): real scheduled daily notifications. Web/PWA: browsers can't fire scheduled
 * notifications without a push server, so the reminder shows when the app is open past the time.
 */

export interface DailyReminderSettings {
  ayahEnabled: boolean;
  ayahTime: string; // "HH:mm" local
  readingEnabled: boolean;
  readingTime: string; // "HH:mm" local
}

export const DEFAULT_REMINDERS: DailyReminderSettings = {
  ayahEnabled: false,
  ayahTime: '07:00',
  readingEnabled: false,
  readingTime: '21:00',
};

const STORAGE_KEY = 'mushaf_daily_reminders_v1';
const SHOWN_KEY = 'mushaf_reminders_shown_v1';
export const REMINDER_ID_AYAH = 9101;
export const REMINDER_ID_READING = 9102;

export function loadReminderSettings(): DailyReminderSettings {
  try {
    return { ...DEFAULT_REMINDERS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') };
  } catch {
    return DEFAULT_REMINDERS;
  }
}

export function saveReminderSettings(s: DailyReminderSettings): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}

function hm(time: string): { hour: number; minute: number } {
  const [h, m] = time.split(':').map((x) => parseInt(x, 10));
  return { hour: Number.isFinite(h) ? Math.min(23, Math.max(0, h)) : 7, minute: Number.isFinite(m) ? Math.min(59, Math.max(0, m)) : 0 };
}

/** (Re)schedule native daily notifications to match the settings. Call on save and on app start. */
export async function syncReminderNotifications(s: DailyReminderSettings = loadReminderSettings()): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const pending = await LocalNotifications.getPending();
    const drop = pending.notifications
      .map((n) => n.id)
      .filter((id) => id === REMINDER_ID_AYAH || id === REMINDER_ID_READING);
    if (drop.length) await LocalNotifications.cancel({ notifications: drop.map((id) => ({ id })) });

    const toSchedule: any[] = [];
    if (s.ayahEnabled) {
      const { hour, minute } = hm(s.ayahTime);
      toSchedule.push({
        id: REMINDER_ID_AYAH,
        title: '🌅 آية اليوم',
        body: 'آية جديدة من كتاب الله بانتظارك. افتح المصحف وتدبّرها.',
        schedule: { on: { hour, minute }, every: 'day', allowWhileIdle: true },
        extra: { open: 'ayah-of-day' },
      });
    }
    if (s.readingEnabled) {
      const { hour, minute } = hm(s.readingTime);
      toSchedule.push({
        id: REMINDER_ID_READING,
        title: '📖 وردك اليومي',
        body: 'دقائق قصيرة من القراءة بتحافظ على سلسلة التزامك. لا تفوّت ورد اليوم.',
        schedule: { on: { hour, minute }, every: 'day', allowWhileIdle: true },
        extra: { open: 'reading' },
      });
    }
    if (toSchedule.length) await LocalNotifications.schedule({ notifications: toSchedule });
  } catch (e) {
    console.warn('syncReminderNotifications failed:', e);
  }
}

function shownToday(key: string): boolean {
  try {
    const v = JSON.parse(localStorage.getItem(SHOWN_KEY) || '{}');
    return v[key] === new Date().toDateString();
  } catch {
    return false;
  }
}
function markShown(key: string): void {
  try {
    const v = JSON.parse(localStorage.getItem(SHOWN_KEY) || '{}');
    v[key] = new Date().toDateString();
    localStorage.setItem(SHOWN_KEY, JSON.stringify(v));
  } catch {}
}

/** Web/PWA fallback: while the app is open, fire today's reminders whose time has passed (once each). */
export function checkWebReminders(now = new Date(), s: DailyReminderSettings = loadReminderSettings()): void {
  if (Capacitor.isNativePlatform() || !('Notification' in window) || Notification.permission !== 'granted') return;
  const cur = now.getHours() * 60 + now.getMinutes();
  const fire = (key: string, time: string, title: string, body: string, tag: string) => {
    const { hour, minute } = hm(time);
    if (cur >= hour * 60 + minute && !shownToday(key)) {
      markShown(key);
      try {
        new Notification(title, { body, icon: '/icon.png', tag });
      } catch {}
    }
  };
  if (s.ayahEnabled) fire('ayah', s.ayahTime, '🌅 آية اليوم', 'آية جديدة من كتاب الله بانتظارك. افتح المصحف وتدبّرها.', 'mushaf-ayah-day');
  if (s.readingEnabled) fire('reading', s.readingTime, '📖 وردك اليومي', 'دقائق قصيرة من القراءة بتحافظ على سلسلة التزامك.', 'mushaf-reading');
}
