import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from 'adhan';
import tzLookup from '@photostructure/tz-lookup';
import type { PrayerApiResponse, PrayerTimings } from '../types';
import { CALC_METHODS, COUNTRY_CITIES, WORLD_COUNTRIES } from '../data/countries';
import { CITY_COORDINATES } from './prayerCalculator';
import { getOfflinePrayer, saveOfflinePrayer } from './offlineStorage';
import { PRAYER_CLOCK_KEYS, addPrayerDays, prayerCivilDay, prayerInstant, prayerZoneOffset, validPrayerZone, type TimedPrayer } from './prayerClock';

export type AsrSchool = 0 | 1;
export type LocationChoice = {city: string; country: string; coords?: {lat: number; lng: number; accuracy?: number}};
export type PrayerPlace = LocationChoice & { coords: {lat: number; lng: number; accuracy?: number}; zone: string; mode: 'coordinates' | 'city' };
export type ScheduledDay = { day: string; zone: string; source: 'online' | 'cached' | 'estimate'; details: PrayerApiResponse; events: TimedPrayer[] };
export type PrayerBundle = { place: PrayerPlace; today: ScheduledDay; yesterday: ScheduledDay | null; tomorrow: ScheduledDay | null };
const LOCATION_KEY = 'mushaf_prayer_location_v3';
const PREF_KEY = 'mushaf_prayer_choices_v3';
const RESOLVED_KEY = 'mushaf_prayer_confirmed_location_v3';
const clean = (s: string) => s.trim().replace(/\s+/g,' ').slice(0,120);
const normalize = (s: string) => clean(s).toLowerCase();
const alphaDate = (day: string) => day.split('-').reverse().join('-');
const coord = (lat: unknown,lng: unknown): {lat:number;lng:number}|null => typeof lat==='number'&&typeof lng==='number'&&Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180 ? {lat,lng}:null;
const countryAliases: Record<string,string> = { uk:'gb', 'great britain':'gb', 'united kingdom':'gb', usa:'us', 'united states of america':'us', 'united arab emirates':'ae', 'المملكة المتحدة':'gb', 'بريطانيا':'gb', 'السعودية':'sa' };
const cityAliases: Record<string,string> = { 'london':'London', 'لندن':'London', 'مانشستر':'Manchester', 'makkah':'Mecca', 'مكة':'Mecca', 'مكة المكرمة':'Mecca', 'المدينة المنورة':'Medina', 'الرياض':'Riyadh' };
function countryCode(country: string) {
  const value=normalize(country);
  return countryAliases[value] || WORLD_COUNTRIES.find(c=>c.code===value||normalize(c.name)===value)?.code || '';
}
function safeRead(key: string) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}
export function loadPrayerPreferences(): {method:number;school:AsrSchool} {
  const v=safeRead(PREF_KEY);
  return { method: CALC_METHODS.some(m=>m.id===v?.method) ? v.method : 4, school: v?.school===1?1:0 };
}
export function savePrayerPreferences(method: number, school: AsrSchool) {
  try { localStorage.setItem(PREF_KEY,JSON.stringify({method,school})); } catch {}
}
export function readPrayerChoice(fallback: LocationChoice): LocationChoice {
  const v=safeRead(LOCATION_KEY);
  if (typeof v?.city!=='string'||typeof v?.country!=='string'||!v.city) return fallback;
  const c=coord(v?.coords?.lat,v?.coords?.lng);
  return {city:clean(v.city),country:clean(v.country),...(c?{coords:{...c,accuracy:typeof v.coords.accuracy==='number'?v.coords.accuracy:undefined}}:{})};
}
export function savePrayerChoice(choice: LocationChoice) {
  try {localStorage.setItem(LOCATION_KEY,JSON.stringify(choice));} catch {}
}

export function placeZone(coords: {lat:number;lng:number}): string | null {
  try {const zone=tzLookup(coords.lat,coords.lng);return validPrayerZone(zone)?zone:null;} catch{return null;}
}
function compatibleZones(first:string,second:string,epoch:number) {
  return first===second||[-180,-90,0,90,180].every(delta=>{
    const instant=epoch+delta*86_400_000;return prayerZoneOffset(instant,first)===prayerZoneOffset(instant,second);
  });
}
export function offlinePrayerPlace(choice: LocationChoice): PrayerPlace | null {
  if (choice.coords) {
    const coordinates=coord(choice.coords.lat,choice.coords.lng);
    const zone=coordinates&&placeZone(coordinates);
    const accuracy=choice.coords.accuracy;
    if (coordinates&&zone&&typeof accuracy==='number'&&Number.isFinite(accuracy)&&accuracy>0) {
      // The boundary data is approximate. If the accuracy circle covers different
      // zones, don't silently pick one; manual city selection remains available.
      const delta=accuracy/111_200, eastWest=delta/Math.max(.05,Math.cos(coordinates.lat*Math.PI/180));
      for(const [lat,lng] of [[coordinates.lat-delta,coordinates.lng],[coordinates.lat+delta,coordinates.lng], [coordinates.lat,coordinates.lng-eastWest],[coordinates.lat,coordinates.lng+eastWest]]) {
        const candidate=placeZone({lat,lng});
        if(!candidate||!compatibleZones(zone,candidate,Date.now()))return null;
      }
    }
    return coordinates&&zone?{...choice,coords:{...coordinates,accuracy:choice.coords.accuracy},zone,mode:'coordinates'}:null;
  }
  const canonical=cityAliases[normalize(choice.city)] || Object.keys(CITY_COORDINATES).find(v=>normalize(v)===normalize(choice.city));
  if (!canonical) return null;
  const knownCountries=Object.entries(COUNTRY_CITIES).filter(([,cities])=>cities.includes(canonical)).map(([code])=>code);
  // These two names occur in more than one country. The bundled coordinates belong specifically to these versions.
  const expected=canonical==='Tripoli'?'ly':canonical==='Hyderabad'?'in':knownCountries.length===1?knownCountries[0]:null;
  if (!expected || (choice.country && countryCode(choice.country)!==expected) || (!choice.country&&knownCountries.length>1)) return null;
  const {lat,lng}=CITY_COORDINATES[canonical];
  const zone=placeZone({lat,lng});
  return zone?{city:canonical,country:WORLD_COUNTRIES.find(c=>c.code===expected)?.name || choice.country,coords:{lat,lng},zone,mode:'coordinates'}:null;
}

interface ProviderDay extends PrayerApiResponse {
  date: PrayerApiResponse['date'] & { gregorian?: {date?: string} };
  meta?: {timezone?:string;latitude?:number;longitude?:number;school?:string;method?:{id?:number}};
}
async function queryProvider(day:string,input:LocationChoice|PrayerPlace,method:number,school:AsrSchool,signal:AbortSignal):Promise<ProviderDay> {
  const search=new URLSearchParams({method:String(method),school:String(school),iso8601:'true'});
  const coordinates='mode' in input&&input.mode==='coordinates';
  if (coordinates && input.coords && 'zone' in input) {
    search.set('latitude',String(input.coords.lat)); search.set('longitude',String(input.coords.lng)); search.set('timezonestring',input.zone);
  } else {
    search.set('city',input.city); search.set('country',input.country);
  }
  if (signal.aborted) throw new Error('Cancelled');
  const controller=new AbortController();
  const abort=()=>controller.abort(); signal.addEventListener('abort',abort,{once:true});
  const timeout=setTimeout(abort,7500);
  try {
    const res=await fetch(`https://api.aladhan.com/v1/${coordinates?'timings':'timingsByCity'}/${alphaDate(day)}?${search}`,{signal:controller.signal});
    if(!res.ok) throw new Error('Prayer lookup unavailable');
    const body=await res.json();
    const v=body?.data as ProviderDay|undefined;
    if(body.code!==200||!v?.timings||v.date?.gregorian?.date!==alphaDate(day)||!validPrayerZone(v.meta?.timezone)||
       (v.meta?.method?.id!=null&&v.meta.method.id!==method)|| (v.meta?.school!=null&&v.meta.school!==(school===1?'HANAFI':'STANDARD'))) throw new Error('Prayer response did not match the requested timetable');
    return v;
  } finally {clearTimeout(timeout);signal.removeEventListener('abort',abort);}
}

function providerLocation(choice:LocationChoice,data:ProviderDay,now:number):PrayerPlace {
  const zone=data.meta?.timezone;
  const coordinates=coord(data.meta?.latitude,data.meta?.longitude);
  if (!zone||!coordinates) throw new Error('Location did not include verified time-zone data');
  const mapped=placeZone(coordinates);
  if (!mapped||!compatibleZones(zone,mapped,now)) throw new Error('Provider location and timezone disagree');
  return {...choice,coords:coordinates,zone,mode:'city'};
}

const clocks=new Map<string,Intl.DateTimeFormat>();
export function clockLabel(at:number,zone:string):string {
  let format=clocks.get(zone);
  if(!format){format=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23',numberingSystem:'latn'});if(clocks.size>32)clocks.delete(clocks.keys().next().value!);clocks.set(zone,format);}
  return format.format(at);
}
function fromProvider(data:ProviderDay,place:PrayerPlace,day:string,now:number):ScheduledDay {
  const providedZone=data.meta?.timezone;
  if (!providedZone||!compatibleZones(providedZone,place.zone,now)) throw new Error('Provider returned another timezone');
  const known=coord(data.meta?.latitude,data.meta?.longitude);
  if (!known||Math.abs(known.lat-place.coords.lat)>.45||Math.abs(known.lng-place.coords.lng)>.45) throw new Error('Provider returned another location');
  const zone=place.zone;
  const events:TimedPrayer[]=[];
  for(const key of PRAYER_CLOCK_KEYS) {
    const time=data.timings[key];
    let at=prayerInstant(day,time,zone);
    if(at===null) throw new Error('Invalid prayer time');
    const local=clockLabel(at,zone);
    const formattedTime=/T(\d\d:\d\d)/.exec(time)?.[1];
    if(formattedTime&&formattedTime!==local) throw new Error('Provider offset conflicts with the requested time zone');
    if(key==='Isha'&&events.length&&at<=events[events.length-1].at&&/^\d{1,2}:\d\d/.test(time)) at=prayerInstant(addPrayerDays(day,1),time,zone) ?? NaN;
    const date=prayerCivilDay(at,zone);
    if(!Number.isFinite(at)||(date!==day&&!(key==='Isha'&&date===addPrayerDays(day,1)))||(events.length&&at<=events[events.length-1].at)) throw new Error('Prayer sequence did not match the requested date');
    events.push({key,at,time:clockLabel(at,zone),day,zone});
  }
  return {day,zone,source:'online',details:{...data,timings:Object.fromEntries(events.map(e=>[e.key,e.time])) as PrayerTimings},events};
}

function localDateDetails(day:string):PrayerApiResponse['date'] {
  const instant=Date.parse(`${day}T12:00:00Z`);
  const parts=(lang:string)=>Object.fromEntries(new Intl.DateTimeFormat(lang,{calendar:'islamic-umalqura',numberingSystem:'latn',timeZone:'UTC',year:'numeric',month:'long',day:'numeric',weekday:'long'}).formatToParts(instant).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
  const ar=parts('ar'),en=parts('en');
  return {readable:day,hijri:{date:`${en.day} ${en.month} ${en.year}`,day:en.day,weekday:{ar:ar.weekday,en:en.weekday},month:{ar:ar.month,en:en.month,number:0},year:en.year}};
}
export function localPrayerSchedule(place:PrayerPlace,day:string,method:number,school:AsrSchool):ScheduledDay {
  const [y,m,d]=day.split('-').map(Number);
  const library:Record<number,()=>ReturnType<typeof CalculationMethod.Other>>={1:CalculationMethod.Karachi,2:CalculationMethod.NorthAmerica,3:CalculationMethod.MuslimWorldLeague,4:CalculationMethod.UmmAlQura,5:CalculationMethod.Egyptian,7:CalculationMethod.Tehran,11:CalculationMethod.Singapore,13:CalculationMethod.Turkey};
  const p=(library[method]||CalculationMethod.Other)();
  if(method===12){p.fajrAngle=12;p.ishaAngle=12;}
  else if(method===14){p.fajrAngle=16;p.ishaAngle=15;}
  else if(!library[method]) throw new Error('Local calculation method is unavailable');
  if (method===4) {
    // Umm Al-Qura uses 120 minutes after Maghrib in Ramadan.
    const lunarMonth = new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',calendar:'islamic-umalqura',month:'numeric'}).formatToParts(Date.parse(`${day}T12:00:00Z`)).find(part=>part.type==='month');
    if (Number(lunarMonth?.value)===9) p.ishaInterval=120;
  }
  p.madhab=school===1?Madhab.Hanafi:Madhab.Shafi;
  const paramsDate=new Date(y,m-1,d,12,0,0);
  const times=new PrayerTimes(new Coordinates(place.coords.lat,place.coords.lng),paramsDate,p);
  const events=PRAYER_CLOCK_KEYS.map(key=>{
    const field=key.toLowerCase() as 'fajr'|'sunrise'|'dhuhr'|'asr'|'maghrib'|'isha';
    const at=times[field].getTime();
    if(!Number.isFinite(at)) throw new Error('No reliable local calculation for this date and location');
    const ad=prayerCivilDay(at,place.zone);
    if(ad!==day && !(key==='Isha'&&ad===addPrayerDays(day,1))) throw new Error('Local date did not match time zone');
    return {key,at,time:clockLabel(at,place.zone),day,zone:place.zone};
  });
  if(events.some((e,i)=>i>0&&events[i-1].at>=e.at)) throw new Error('Prayer sequence is not reliable for this location');
  return {day,zone:place.zone,source:'estimate',details:{isOfflineCalculated:true,date:localDateDetails(day),timings:Object.fromEntries(events.map(e=>[e.key,e.time])) as PrayerTimings},events};
}

async function loadOneDay(place:PrayerPlace,day:string,method:number,school:AsrSchool,online:boolean,now:number,signal:AbortSignal,boot?:ProviderDay):Promise<ScheduledDay|null> {
  const key=JSON.stringify(['clock-v3',place.mode,normalize(place.city),normalize(place.country),place.coords.lat,place.coords.lng,place.zone,method,school,day]);
  if(online) try {
    const response=boot?.date.gregorian?.date===alphaDate(day)?boot:await queryProvider(day,place,method,school,signal);
    const schedule=fromProvider(response,place,day,now);
    if(!signal.aborted) void saveOfflinePrayer(key,schedule);
    return schedule;
  } catch {}
  if(signal.aborted) throw new Error('Cancelled');
  const cached=await getOfflinePrayer(key) as ScheduledDay|null;
  if(cached?.source==='online'&&cached.day===day&&cached.zone===place.zone&&cached.events.length===6&&cached.events.every(e=>e.day===day&&e.zone===place.zone&&Number.isFinite(e.at))) return {...cached,source:'cached'};
  try{return localPrayerSchedule(place,day,method,school);}catch{return null;}
}

export async function loadPrayerBundle(input:LocationChoice,method:number,school:AsrSchool,online:boolean,now:number,signal:AbortSignal):Promise<PrayerBundle> {
  const choice={...input,city:clean(input.city),country:clean(input.country)};
  if(!choice.city) throw new Error('City is missing');
  let place=offlinePrayerPlace(choice);
  let boot:ProviderDay|undefined;
  if(!place&&!choice.coords&&choice.country){
    const saved=safeRead(RESOLVED_KEY);
    if(saved && saved.mode==='city' && typeof saved.city==='string' && typeof saved.country==='string' &&
      normalize(saved.city)===normalize(choice.city) && normalize(saved.country)===normalize(choice.country) &&
      validPrayerZone(saved.zone) && coord(saved.coords?.lat,saved.coords?.lng)) place=saved;
    if(!place&&online) {
      boot=await queryProvider(new Date(now).toISOString().slice(0,10),choice,method,school,signal);
      place=providerLocation(choice,boot,now);
      try {localStorage.setItem(RESOLVED_KEY,JSON.stringify(place));} catch {}
    }
  }
  if(!place) throw new Error('Location and time zone could not be confirmed');
  const day=prayerCivilDay(now,place.zone);
  const [today,tomorrow,yesterday]=await Promise.all([day,addPrayerDays(day,1),addPrayerDays(day,-1)].map(d=>loadOneDay(place!,d,method,school,online,now,signal,boot)));
  if(!today) throw new Error('Confirmed prayer times for this date are unavailable');
  if(signal.aborted) throw new Error('Cancelled');
  return {place,today,yesterday,tomorrow};
}
