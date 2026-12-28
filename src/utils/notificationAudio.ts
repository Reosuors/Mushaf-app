import {Capacitor} from '@capacitor/core';
import {LocalNotifications,type LocalNotificationSchema} from '@capacitor/local-notifications';

// Prayer reminders must be audible: a phone that only shows a silent card at prayer time
// is not an adhan. The sound comes from res/raw/takbeer_short.mp3 (bundled at build time);
// the full chosen adhan still plays inside the app when it is open.
//
// Android notification channels are immutable once created, so the audible channel gets a
// new id: everyone upgrading from an earlier install keeps their old silent channel and
// still lands on the new one.
const ADHAN_SOUND_CHANNEL = 'mushaf_prayer_adhan_v2';
const ADHAN_SILENT_CHANNEL = 'mushaf_prayer_visual_v2';
const ADHAN_SOUND_FILE = 'takbeer_short';

const ready: Record<string, Promise<void> | undefined> = {};

async function ensureChannel(id: string, audible: boolean): Promise<void> {
  ready[id] ||= LocalNotifications.createChannel({
    id,
    name: audible ? 'Adhan at prayer time' : 'Prayer time reminders',
    description: audible
      ? 'Plays the takbir sound at prayer time. The full adhan plays inside Mushaf.'
      : 'Silent prayer reminders.',
    importance: audible ? 5 : 2,
    vibration: audible,
    sound: audible ? ADHAN_SOUND_FILE : undefined,
  } as any).catch(() => {
    ready[id] = undefined;
  });
  await ready[id];
}

export async function showPrayerVisual(
  notification: LocalNotificationSchema,
  options?: { audible?: boolean },
) {
  const audible = options?.audible !== false;
  if (Capacitor.getPlatform() === 'android') {
    const channelId = audible ? ADHAN_SOUND_CHANNEL : ADHAN_SILENT_CHANNEL;
    await ensureChannel(channelId, audible);
    return LocalNotifications.schedule({
      notifications: [
        {
          ...notification,
          channelId,
          sound: audible ? ADHAN_SOUND_FILE : '',
        },
      ],
    });
  }
  return LocalNotifications.schedule({notifications: [notification]});
}
