import type { PrayerTimings } from '../types';

export const PRAYER_CLOCK_KEYS = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;
export type PrayerClockKey = typeof PRAYER_CLOCK_KEYS[number];
const fmt = new Map<string, Intl.DateTimeFormat>();
const DayMs = 86_400_000;

export function validPrayerZone(zone: unknown): zone is string {
  if (typeof zone !== 'string' || !zone) return false;
  try { zoneFormatter(zone); return true; } catch { return false; }
}
function zoneFormatter(zone: string) {
  let result = fmt.get(zone);
  if (!result) {
    result = new Intl.DateTimeFormat('en-GB', {timeZone: zone,calendar:'iso8601',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
    if (fmt.size > 32) fmt.delete(fmt.keys().next().value!);
    fmt.set(zone, result);
  }
  return result;
}
function wallParts(epoch: number, zone: string) {
  const p = Object.fromEntries(zoneFormatter(zone).formatToParts(epoch).filter(x=>x.type!=='literal').map(x=>[x.type, Number(x.value)]));
  return [p.year, p.month, p.day, p.hour, p.minute, p.second] as const;
}
const pad = (n: number) => String(n).padStart(2,'0');
export function prayerCivilDay(epoch: number, zone: string): string {
  const [year,month,day] = wallParts(epoch,zone);
  return `${year}-${pad(month)}-${pad(day)}`;
}
function parseDay(day: string): [number,number,number] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('Invalid prayer date');
  const [y,m,d]=day.split('-').map(Number);
  const t=new Date(Date.UTC(y,m-1,d));
  if (t.getUTCFullYear()!==y || t.getUTCMonth()!==m-1 || t.getUTCDate()!==d) throw new Error('Invalid prayer date');
  return [y,m,d];
}
export function addPrayerDays(day: string, count: number): string {
  const [y,m,d]=parseDay(day);
  return new Date(Date.UTC(y,m-1,d)+count*DayMs).toISOString().slice(0,10);
}
export function prayerZoneOffset(epoch: number, zone: string): number {
  const [y,m,d,h,min,s] = wallParts(epoch,zone);
  return (Date.UTC(y,m-1,d,h,min,s)-Math.floor(epoch/1000)*1000)/60_000;
}

// Preserve an API-supplied ISO offset. Wall times without an offset resolve only
// when they exist; on the repeated hour, use the first occurrence consistently.
export function prayerInstant(day: string, wallTime: string, zone: string): number | null {
  const [y,m,d]=parseDay(day);
  if (!wallTime || typeof wallTime !== 'string') return null;
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/i.test(wallTime) ? Date.parse(wallTime) : NaN;
  if (Number.isFinite(iso)) return iso;
  const match=/^(\d{1,2}):(\d{2})(?:\s*\([^()]*\))?$/.exec(wallTime.trim());
  if(!match || +match[1]>23 || +match[2]>59) return null;
  const h=+match[1],min=+match[2];
  const serial=Date.UTC(y,m-1,d,h,min);
  const offsets=new Set([-2,-1,0,1,2].map(delta=>prayerZoneOffset(serial+delta*DayMs,zone)));
  const candidates=[...offsets].map(offset=>serial-offset*60_000).filter(epoch=>{
    const [zy,zm,zd,zh,zmin]=wallParts(epoch,zone);
    return zy===y && zm===m && zd===d && zh===h && zmin===min;
  }).sort((a,b)=>a-b);
  return candidates[0] ?? null;
}

export interface PrayerDaySchedule { day: string; zone: string; timings: PrayerTimings }
export interface TimedPrayer { key: PrayerClockKey; at: number; time: string; day: string; zone: string }
export function prayerEvents(schedule: PrayerDaySchedule): TimedPrayer[] {
  return PRAYER_CLOCK_KEYS.flatMap(key=>{
    const time=schedule.timings[key];
    const at=prayerInstant(schedule.day,time,schedule.zone);
    return at===null ? [] : [{key, at, time, day:schedule.day, zone:schedule.zone}];
  }).sort((a,b)=>a.at-b.at);
}
export function prayerCountdown(epoch: number, events: readonly TimedPrayer[]) {
  const next=events.find(e=>e.at>epoch);
  if (!next) return null;
  const previous=[...events].reverse().find(e=>e.at<=epoch);
  return { next, minutes:Math.ceil((next.at-epoch)/60_000), progress:previous ? Math.max(0,Math.min(1,(epoch-previous.at)/(next.at-previous.at))) : 0 };
}
