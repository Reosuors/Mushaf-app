import { isFeaturePaused, useFeaturePaused } from '../utils/featureStatus';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { WORLD_COUNTRIES, COUNTRY_CITIES, CALC_METHODS } from '../data/countries';
import { TRANSLATIONS } from '../data/translations';
import { PRAYER_CLOCK_KEYS, prayerCivilDay, prayerCountdown } from '../utils/prayerClock';
import { loadPrayerBundle, loadPrayerPreferences, readPrayerChoice, savePrayerChoice, savePrayerPreferences, type AsrSchool, type LocationChoice, type PrayerBundle } from '../utils/prayerSchedule';
import { QiblaCompass } from './QiblaCompass';
import { AdhanSettingsModal } from './AdhanSettingsModal';
import { checkPrayerTimesForAdhan, loadAdhanSettings, saveAdhanSettings } from '../utils/prayerNotifications';
import { requestLocationPermission } from '../utils/permissions';
import { syncWidgetData } from '../utils/widget';
import { MihrabBackdrop, SectionIcon, GoldDivider } from './IslamicOrnaments';
import {
  Search,
  MapPin,
  Compass,
  ChevronDown,
  Clock,
  Loader2,
  Zap,
  Wifi,
  BellRing,
  Bell,
  Sunrise,
  Sun,
  CloudSun,
  Sunset,
  Moon,
  Sparkles,
  SlidersHorizontal,
} from 'lucide-react';

interface PrayerSectionProps {
  lang: string;
  city: string;
  country: string;
  onUpdateLocation: (city: string, country: string) => void;
}

const PrayerTimeIcon: React.FC<{ prayerKey: string; className?: string }> = ({
  prayerKey,
  className = 'w-4 h-4',
}) => {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.4,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true,
  };
  switch (prayerKey) {
    case 'Fajr':
      return (
        <svg {...common}>
          <path d="M14.6 4.2a7.4 7.4 0 1 0 5.2 9.1 6 6 0 0 1-5.2-9.1z" />
          <path d="M17.8 4.1l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5z" />
        </svg>
      );
    case 'Sunrise':
      return (
        <svg {...common}>
          <path d="M3 17h18" />
          <path d="M6.5 20.5h2M15.5 20.5h2" />
          <path d="M12 13.2a3.6 3.6 0 0 1 3.6 3.6H8.4A3.6 3.6 0 0 1 12 13.2z" />
          <path d="M12 3.2v2M6.2 6.2l1.4 1.4M17.8 6.2l-1.4 1.4M4 11.6h1.8M18.2 11.6H20" />
        </svg>
      );
    case 'Dhuhr':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6" />
        </svg>
      );
    case 'Asr':
      return (
        <svg {...common}>
          <path d="M3 17h18" />
          <circle cx="12" cy="12.4" r="3.4" />
          <path d="M12 5.4v1.8M6.8 7.6l1.3 1.3M17.2 7.6l-1.3 1.3M4.6 12.4h1.6M17.8 12.4h1.6" />
        </svg>
      );
    case 'Maghrib':
      return (
        <svg {...common}>
          <path d="M3 17.4h18" />
          <path d="M6.4 17.4a5.6 5.6 0 0 1 11.2 0" />
          <path d="M12 5.6v2M6.9 8.2l1.4 1.4M17.1 8.2l-1.4 1.4" />
          <path d="M8.6 20.6h6.8" />
        </svg>
      );
    case 'Isha':
    default:
      return (
        <svg {...common}>
          <path d="M13.9 4.6a7.2 7.2 0 1 0 5 8.8 5.8 5.8 0 0 1-5-8.8z" />
          <path d="M17.6 5.2l.4 1.1 1.1.4-1.1.4-.4 1.1-.4-1.1-1.1-.4 1.1-.4z" />
          <path d="M19.6 10.6l.3.8.8.3-.8.3-.3.8-.3-.8-.8-.3.8-.3z" />
        </svg>
      );
  }
};

export const PrayerSection: React.FC<PrayerSectionProps> = ({
  lang,
  city,
  country,
  onUpdateLocation,
}) => {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.ar;
  const onlinePrayerPaused = useFeaturePaused('live_prayer');
  const isRtl = lang === 'ar' || lang === 'ur' || lang === 'fa';

  const [activeTab, setActiveTab] = useState<'timings' | 'qibla'>('timings');
  const [showLocationForm, setShowLocationForm] = useState(false);
  const [choice, setChoice] = useState<LocationChoice>(() => readPrayerChoice({city:city || '',country:country || ''}));
  const [inputCity, setInputCity] = useState(choice.city);
  const [inputCountry, setInputCountry] = useState(choice.country);
  const [selectedCountryCode, setSelectedCountryCode] = useState('');
  const [cityList, setCityList] = useState<string[]>([]);
  const [prefs, setPrefs] = useState(loadPrayerPreferences);
  const {method,school}=prefs;
  const [bundle, setBundle] = useState<PrayerBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [refresh, setRefresh] = useState(0);
  const [now,setNow]=useState(()=>Date.now());
  const [isAdhanModalOpen, setIsAdhanModalOpen] = useState(false);
  const [adhanEnabled,setAdhanEnabled] = useState(() => loadAdhanSettings().enabled);
  const [adhanPrefs,setAdhanPrefs] = useState(() => loadAdhanSettings());
  const selectionVersion=useRef(0);

  const prayerData = bundle?.today.details;
  const prayerKeys = PRAYER_CLOCK_KEYS;
  const prayerNames: Record<string,string> = {Fajr:t.fajr,Sunrise:t.sunrise,Dhuhr:t.dhuhr,Asr:t.asr,Maghrib:t.maghrib,Isha:t.isha};
  const events=useMemo(()=>bundle ? [...(bundle.yesterday?.events || []),...bundle.today.events,...(bundle.tomorrow?.events || [])].sort((a,b)=>a.at-b.at) : [],[bundle]);
  const upcoming=prayerCountdown(now,events);
  const nextPrayerKey=upcoming?.next.key || '';
  const nextPrayerToday=upcoming?.next.day===bundle?.today.day;
  const countdownProgress=upcoming?.progress || 0;
  const hours=Math.floor((upcoming?.minutes ?? 0)/60), minutes=(upcoming?.minutes ?? 0)%60;
  const number=(n:number)=>n.toLocaleString(isRtl?'ar-EG':'en-GB');
  const countdown=upcoming ? (isRtl ? (hours ? `بعد ${number(hours)} س و ${number(minutes)} د` : `بعد ${number(minutes)} دقيقة`) : (hours ? `in ${hours}h ${minutes}m` : `in ${minutes}m`)) : (isRtl?'وقت الصلاة القادمة غير متاح':'Next prayer time unavailable');
  const userCoords=choice.coords || (bundle?.place ? bundle.place.coords : null);
  const nextIsTomorrow=!!upcoming && !!bundle && prayerCivilDay(upcoming.next.at,bundle.place.zone)!==prayerCivilDay(now,bundle.place.zone);
  const nextSource = upcoming?.next.day === bundle?.tomorrow?.day ? bundle?.tomorrow?.source : bundle?.today.source;

  useEffect(()=>{
    const connection=()=>setOnline(navigator.onLine);
    const update=()=>setNow(Date.now());
    const alertPrefs=()=>setAdhanEnabled(loadAdhanSettings().enabled);
    window.addEventListener('online',connection); window.addEventListener('offline',connection);
    window.addEventListener('adhan_settings_updated',alertPrefs); document.addEventListener('visibilitychange',update);
    const timer=window.setInterval(update,12_000);
    return ()=>{window.clearInterval(timer); window.removeEventListener('online',connection);window.removeEventListener('offline',connection);window.removeEventListener('adhan_settings_updated',alertPrefs); document.removeEventListener('visibilitychange',update);};
  },[]);
  useEffect(()=>{
    const ctrl=new AbortController();
    setLoading(true);setErrorMsg(null);setBundle(null);
    loadPrayerBundle(choice,method,school,online&&!onlinePrayerPaused&&!isFeaturePaused('live_prayer'),Date.now(),ctrl.signal).then(value=>{
      if(ctrl.signal.aborted) return;
      setBundle(value);setNow(Date.now());
      savePrayerChoice(choice);
      onUpdateLocation(value.place.city,value.place.country);
    }).catch(()=>{
      if(ctrl.signal.aborted)return;
      setErrorMsg(isRtl?'تعذّر تأكيد مواقيت هذه المدينة ومنطقتها الزمنية. تحقّق من المدينة والدولة، أو جرّب موقعك الحالي.':'Could not verify prayer times and the time zone for this location. Check the city and country or try your current location.');
    }).finally(()=>{if(!ctrl.signal.aborted)setLoading(false);});
    return ()=>ctrl.abort();
  },[choice,method,school,online,onlinePrayerPaused,refresh,isRtl]);
  useEffect(()=>{
    if(bundle&&!loading&&prayerCivilDay(now,bundle.place.zone)!==bundle.today.day){setBundle(null);setRefresh(v=>v+1);}
  },[bundle,now,loading]);
  useEffect(()=>{if(bundle) checkPrayerTimesForAdhan(events,bundle.place.city,lang,now);},[bundle,events,lang,now]);

  const fetchPrayerTimes=(cityName:string,countryName:string)=>{
    if(!cityName.trim())return;
    selectionVersion.current++;
    setGpsLoading(false);
    setChoice({city:cityName.trim(),country:countryName.trim()});
  };
  const changePreferences=(newMethod:number,newSchool:AsrSchool)=>{
    savePrayerPreferences(newMethod,newSchool);setPrefs({method:newMethod,school:newSchool});
  };

  // Never assume a city: with nothing saved, ask the device where it is.
  const autoLocated = useRef(false);
  useEffect(() => {
    if (autoLocated.current) return;
    autoLocated.current = true;
    if (!choice.city) void handleGpsSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const togglePrayerBell = (key: string) => {
    const current = loadAdhanSettings();
    const next = {
      ...current,
      enabled: true,
      prayers: { ...current.prayers, [key]: !(current.prayers as any)[key] },
    };
    saveAdhanSettings(next);
    setAdhanPrefs(next);
    setAdhanEnabled(next.enabled);
  };

  const handleGpsSearch = async () => {
    const request=++selectionVersion.current;
    setGpsLoading(true);setErrorMsg(null);
    try {
      const allowed=await requestLocationPermission();
      if(request!==selectionVersion.current)return;
      if(!allowed) {setErrorMsg(isRtl?'فعّل إذن الموقع لتحديد مدينتك تلقائياً.':'Enable location permission to use your current location.');return;}
      const pos: GeolocationPosition=await new Promise((res,rej)=>navigator.geolocation.getCurrentPosition(res,rej,{timeout:10000,maximumAge:0}));
      const {latitude:lat,longitude:lng,accuracy}=pos.coords;
      let cityName=isRtl?'الموقع الحالي':'Current location',countryName='';
      if(navigator.onLine&&!onlinePrayerPaused&&!isFeaturePaused('live_prayer')) try {
        const reverse=new AbortController(),timer=setTimeout(()=>reverse.abort(),2500);
        try {
          const response=await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&zoom=10`,{signal:reverse.signal});
          if(response.ok){const data=await response.json(); const address=data?.address;
            const raw=[address?.town,address?.village,address?.city,address?.city_district,address?.county].find(v=>typeof v==='string'&&v.trim().length>0);
            const localName=typeof raw==='string'?raw.replace(/^City of\s+/i,'').trim():undefined;
            if(localName)cityName=localName; if(typeof address?.country==='string')countryName=address.country;
          }
        } finally {clearTimeout(timer);}
      } catch {}
      if(request!==selectionVersion.current)return;
      setInputCity(cityName);setInputCountry(countryName);setShowLocationForm(false);
      setChoice({city:cityName,country:countryName,coords:{lat,lng,accuracy}});
    } catch {if(request===selectionVersion.current)setErrorMsg(t.gpsError);}
    finally {if(request===selectionVersion.current)setGpsLoading(false);}
  };

  const handleCountrySelect=(code:string)=>{
    setSelectedCountryCode(code);
    const c=WORLD_COUNTRIES.find(v=>v.code===code);
    setCityList(COUNTRY_CITIES[code]||[]);
    if(c){setInputCountry(c.name);const city=(COUNTRY_CITIES[code]||[])[0];setInputCity(city||'');if(city)fetchPrayerTimes(city,c.name);}
  };

  // Widget uses the same explicit dates and absolute instants as the in-app countdown.
  useEffect(()=>{
    if(!bundle)return;
    const {place,today,tomorrow}=bundle;
    void syncWidgetData({
      city:place.city,country:place.country,method,school,zone:place.zone,
      timings:JSON.stringify(today.details.timings),date:today.day,
      prayerTomorrow:JSON.stringify(tomorrow?.details.timings || {}),tomorrowDate:tomorrow?.day || '',
      prayerEvents:JSON.stringify(events),
      prayerRequest:JSON.stringify({mode:place.mode,lat:place.coords.lat,lng:place.coords.lng,allowOnline:!onlinePrayerPaused}),
      prayers:[`الفجر ${today.details.timings.Fajr}`,`الظهر ${today.details.timings.Dhuhr}`,`العصر ${today.details.timings.Asr}`,`المغرب ${today.details.timings.Maghrib}`,`العشاء ${today.details.timings.Isha}`].join('  •  '),
    });
  },[bundle,events,method,school,onlinePrayerPaused]);

  const ringRadius = 56;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - Math.max(0.06, Math.min(0.98, countdownProgress)));

  return (
    <div className="p-3.5 sm:p-6 max-w-2xl mx-auto pb-36 space-y-4 animate-fade-in">
      {onlinePrayerPaused && <p className="text-xs text-[var(--text2)]">{isRtl ? 'البحث عبر الإنترنت متوقف مؤقتاً. نعرض الحساب المحلي للمواقيت.' : 'Online lookup is paused. Local prayer times are still available.'}</p>}
      {/* Mode Switcher: Prayer Times vs Qibla Compass */}
      <div className="flex items-center bg-[var(--bg2)] p-1 rounded-2xl border border-[var(--border2)] shadow-sm">
        <button
          onClick={() => setActiveTab('timings')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === 'timings'
              ? 'bg-gradient-to-r from-[var(--gold)] to-[var(--gold2)] text-black shadow-md'
              : 'text-[var(--text2)] hover:text-[var(--gold2)]'
          }`}
        >
          <SectionIcon id="prayer" active={activeTab === 'timings'} className="w-4 h-4" />
          <span>{t.prayerTimes || (isRtl ? 'مواقيت الصلاة' : 'Prayer Times')}</span>
        </button>

        <button
          onClick={() => setActiveTab('qibla')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === 'qibla'
              ? 'bg-gradient-to-r from-[var(--gold)] to-[var(--gold2)] text-black shadow-md'
              : 'text-[var(--text2)] hover:text-[var(--gold2)]'
          }`}
        >
          <Compass className="w-4 h-4" />
          <span>{t.qiblaCompass || (isRtl ? 'بوصلة القبلة' : 'Qibla Compass')}</span>
        </button>
      </div>

      {/* Qibla Compass View */}
      {activeTab === 'qibla' && (
        <QiblaCompass
          lang={lang}
          city={bundle?.place.city || choice.city}
          country={bundle?.place.country || choice.country}
          userCoordinates={userCoords}
          onRefreshGps={handleGpsSearch}
        />
      )}

      {/* Prayer Timings View */}
      {activeTab === 'timings' && (
        <>
          {/* Mihrab Architectural Live Countdown Ring Hero */}
          {prayerData && !loading && (
            <section className="pr-hero relative rounded-[26px] overflow-hidden border border-[var(--gold)]/35 bg-gradient-to-b from-[var(--bg3)]/95 via-[var(--bg2)] to-[var(--bg2)] p-4 sm:p-6 shadow-[0_18px_46px_-22px_rgba(0,0,0,0.85)]">
              <div
                className="pointer-events-none absolute inset-[7px] rounded-[20px] border border-[var(--gold)]/16"
                aria-hidden="true"
              />
              <MihrabBackdrop className="opacity-85" />

              <div className="relative z-10 space-y-2.5">
                {/* Top City & Quick Action Controls */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-[var(--gold)] shrink-0" />
                      <h2 className="font-amiri text-lg sm:text-xl font-bold text-[var(--gold2)] leading-none truncate max-w-[9.5rem]">
                        {bundle?.place.city}
                      </h2>
                      {bundle?.place.country && (
                        <span className="text-[0.7rem] text-[var(--text3)]">· {bundle.place.country}</span>
                      )}
                    </div>
                    <p className="text-[0.7rem] text-[var(--text2)] mt-1">
                      {prayerData.date?.hijri?.day} {prayerData.date?.hijri?.month?.ar}{' '}
                      {prayerData.date?.hijri?.year} · {prayerData.date?.readable}
                    </p>
                    <p className="mt-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--gold)]/30 bg-[var(--bg)]/60 text-[0.62rem] text-[var(--gold2)]">
                        <Clock className="w-3 h-3" />
                        <bdi data-testid="prayer-zone">{bundle?.place.zone}</bdi>
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => setIsAdhanModalOpen(true)}
                      className={`pr-bell h-9 px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
                        adhanEnabled
                          ? 'bg-[var(--gold)]/15 border-[var(--gold)]/50 text-[var(--gold2)]'
                          : 'bg-[var(--bg)]/70 border-[var(--border2)] text-[var(--text2)] hover:border-[var(--gold)]/50 hover:text-[var(--gold2)]'
                      }`}
                      title={isRtl ? 'إعدادات الأذان والتنبيهات' : 'Adhan Settings'}
                    >
                      <BellRing className="w-3.5 h-3.5 text-[var(--gold)]" />
                      <span className="hidden xs:inline">{isRtl ? 'الأذان' : 'Adhan'}</span>
                    </button>

                    <button
                      onClick={handleGpsSearch}
                      disabled={gpsLoading}
                      className="w-9 h-9 rounded-xl bg-[var(--bg)]/70 border border-[var(--border2)] text-[var(--gold)] hover:border-[var(--gold)]/60 flex items-center justify-center transition-all cursor-pointer active:scale-95"
                      title={t.useGps}
                    >
                      {gpsLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <MapPin className="w-4 h-4" />
                      )}
                    </button>

                    <button
                      onClick={() => setShowLocationForm((s) => !s)}
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
                        showLocationForm
                          ? 'bg-[var(--gold)] text-black border-[var(--gold)]'
                          : 'bg-[var(--bg)]/70 border-[var(--border2)] text-[var(--text2)] hover:border-[var(--gold)]/60 hover:text-[var(--gold2)]'
                      }`}
                      title={isRtl ? 'تغيير المدينة' : 'Change City'}
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Live Circular Countdown Ring + Next Prayer Display */}
                <div className="flex flex-col sm:flex-row items-center justify-center gap-4 py-0">
                  <div className="relative w-32 h-32 flex items-center justify-center shrink-0">
                    <span className="pr-ring-diamond pr-ring-diamond-t" aria-hidden="true" />
                    <span className="pr-ring-diamond pr-ring-diamond-b" aria-hidden="true" />
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 132 132">
                      <circle
                        cx="66"
                        cy="66"
                        r={ringRadius}
                        fill="color-mix(in srgb, var(--bg) 65%, transparent)"
                        stroke="color-mix(in srgb, var(--gold) 18%, var(--border2))"
                        strokeWidth="9"
                      />
                      <circle
                        cx="66"
                        cy="66"
                        r={ringRadius}
                        fill="none"
                        stroke="var(--gold)"
                        strokeWidth="9"
                        strokeLinecap="round"
                        strokeDasharray={ringCirc}
                        strokeDashoffset={ringOffset}
                        className="transition-all duration-700"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                      <span className="text-[0.62rem] font-bold text-[var(--text3)] uppercase tracking-wider">
                        {t.nextPrayer || 'الصلاة القادمة'}
                      </span>
                      <span className="font-amiri text-xl font-bold text-[var(--gold2)] leading-tight mt-0.5">
                        {prayerNames[nextPrayerKey] || '--'}
                        {nextIsTomorrow && <small className="block text-[.62rem] text-[var(--text2)]">{isRtl?'غداً':'Tomorrow'}</small>}
                      </span>
                      <span data-testid="next-prayer-time" className="text-lg font-extrabold text-[var(--text)] tabular-nums leading-tight mt-0.5" dir="ltr">
                        {upcoming?.next.time || '--:--'}
                      </span>
                    </div>
                  </div>

                  <div className="text-center sm:text-start space-y-2">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--green)]/15 border border-[var(--green2)]/35 text-[var(--green2)] text-xs font-bold">
                      <Clock className="w-3.5 h-3.5" />
                      <span data-testid="prayer-countdown">{countdown}</span>
                    </div>
                    <div className="flex items-center justify-center sm:justify-start gap-2 text-[0.68rem] text-[var(--text3)]">
                      {nextSource !== 'online' ? (
                        <span className="inline-flex items-center gap-1 text-amber-400">
                          <Zap className="w-3 h-3" />
                          {nextSource==='cached' ? (isRtl?'مواقيت محفوظة لهذا اليوم':'Saved timetable for this day') : (isRtl?'تقدير فلكي محلي':'Local astronomical estimate')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[var(--green2)]">
                          <Wifi className="w-3 h-3" />
                          {isRtl ? 'مواقيت مباشرة' : 'Live Synced'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative z-10 pt-1">
                <div className="flex items-center justify-center gap-2">
                  <span className="text-[0.6rem] text-[var(--text3)]">{isRtl ? 'المغرب' : 'Maghrib'}</span>
                  <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-[var(--gold)]/45 to-transparent" />
                  <span className="text-[var(--gold)] text-[0.6rem]">◆</span>
                  <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-[var(--gold)]/45 to-transparent" />
                  <span className="text-[0.6rem] text-[var(--text3)]">{isRtl ? 'الفجر' : 'Fajr'}</span>
                </div>
              </div>
            </section>
          )}

          {/* Collapsible Location & City Picker Card */}
          {(showLocationForm || !prayerData) && (
            <div className="bg-[var(--bg2)] border border-[var(--gold)]/28 rounded-[22px] p-4 sm:p-5 shadow-lg space-y-3 animate-fade-in">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[0.65rem] font-bold text-[var(--text2)] mb-1">
                    {t.cityPlaceholder.replace('...', '')}
                  </label>
                  <input
                    type="text"
                    value={inputCity}
                    onChange={(e) => setInputCity(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && fetchPrayerTimes(inputCity, inputCountry)}
                    placeholder={t.cityPlaceholder}
                    className="w-full bg-[var(--bg3)] border border-[var(--border2)] text-[var(--text)] px-3 py-2 rounded-xl text-xs sm:text-sm outline-none focus:border-[var(--gold)] min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-[0.65rem] font-bold text-[var(--text2)] mb-1">
                    {t.countryLabel.replace(' (اختياري)', '').replace(' (optional)', '')}
                  </label>
                  <input
                    type="text"
                    value={inputCountry}
                    onChange={(e) => setInputCountry(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && fetchPrayerTimes(inputCity, inputCountry)}
                    placeholder={t.countryLabel}
                    className="w-full bg-[var(--bg3)] border border-[var(--border2)] text-[var(--text)] px-3 py-2 rounded-xl text-xs sm:text-sm outline-none focus:border-[var(--gold)] min-h-[42px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="relative">
                  <select
                    value={selectedCountryCode}
                    onChange={(e) => handleCountrySelect(e.target.value)}
                    className="w-full appearance-none bg-[var(--bg3)] border border-[var(--border2)] text-[var(--text)] px-3 py-2 rounded-xl text-xs outline-none focus:border-[var(--gold)] cursor-pointer pe-7"
                  >
                    <option value="">{isRtl ? 'اختر الدولة' : 'Select Country'}</option>
                    {WORLD_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--text3)] absolute end-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                <div className="relative">
                  <select
                    value={inputCity}
                    disabled={cityList.length === 0}
                    onChange={(e) => {
                      setInputCity(e.target.value);
                      fetchPrayerTimes(e.target.value, inputCountry);
                    }}
                    className="w-full appearance-none bg-[var(--bg3)] border border-[var(--border2)] text-[var(--text)] px-3 py-2 rounded-xl text-xs outline-none focus:border-[var(--gold)] cursor-pointer pe-7 disabled:opacity-45"
                  >
                    <option value="">{isRtl ? 'اختر المدينة' : 'Select City'}</option>
                    {cityList.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--text3)] absolute end-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <button
                onClick={() => {
                  fetchPrayerTimes(inputCity, inputCountry);
                  setShowLocationForm(false);
                }}
                className="w-full bg-gradient-to-r from-[var(--gold)] to-[var(--gold2)] text-black font-extrabold px-4 py-2.5 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md hover:brightness-110 active:scale-95 transition-all cursor-pointer"
              >
                <Search className="w-4 h-4 stroke-[2.5]" />
                <span>{t.searchBtn}</span>
              </button>
              {!prayerData && <button type="button" disabled={gpsLoading} onClick={handleGpsSearch} className="w-full bg-[var(--bg3)] rounded-xl border border-[var(--border2)] px-4 py-2 text-xs text-[var(--gold2)]">{t.useGps}</button>}
            </div>
          )}

          {loading && (
            <div className="flex flex-col items-center justify-center py-14 gap-3 text-[var(--text2)]">
              <Loader2 className="w-8 h-8 animate-spin text-[var(--gold)]" />
              <p className="text-xs">{t.loadingSurah || 'جاري التحميل...'}</p>
            </div>
          )}

          {errorMsg && !loading && (
            <div role="alert" className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-center text-xs">
              {errorMsg}
            </div>
          )}

          {/* Six Prayer Schedule Cards */}
          {prayerData && !loading && (
            <div className="space-y-3">
              <div className="pr-list grid gap-1.5">
                {prayerKeys.map((k) => {
                  const isCurrent = nextPrayerToday && k === nextPrayerKey;
                  const timeVal = prayerData.timings[k];
                  const bellOn = Boolean((adhanPrefs.prayers as any)[k]);
                  return (
                    <div
                      key={k} data-prayer={k}
                      style={isCurrent ? { background: 'linear-gradient(270deg, #F2DC9A 0%, #E3C167 45%, #C79A2E 100%)' } : undefined}
                      className={`pr-row ${isCurrent ? 'pr-row-next' : ''} flex items-center gap-3 px-3 py-1.5 rounded-[18px] border transition-all ${
                        isCurrent
                          ? 'bg-gradient-to-l from-[var(--gold)]/22 to-[var(--gold)]/8 border-[var(--gold)]/70 shadow-[0_10px_26px_-14px_rgba(212,175,55,0.65)]'
                          : 'bg-[var(--bg2)] border-[var(--border2)] hover:border-[var(--gold)]/30'
                      }`}
                    >
                      <span
                        className={`pr-tile w-9 h-9 rounded-full flex items-center justify-center border shrink-0 ${
                          isCurrent
                            ? 'bg-gradient-to-br from-[var(--gold)] to-[var(--gold2)] text-black border-[var(--gold)]'
                            : 'bg-[var(--bg3)] border-[var(--border2)] text-[var(--gold)]'
                        }`}
                      >
                        <PrayerTimeIcon prayerKey={k} className="w-4 h-4" />
                      </span>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`font-amiri text-base font-bold ${isCurrent ? 'text-[var(--gold2)]' : 'text-[var(--text)]'}`}>
                            {prayerNames[k] || k}
                          </span>
                          {isCurrent && (
                            <span className="text-[0.6rem] bg-[var(--gold)] text-black font-extrabold px-2 py-0.5 rounded-full">
                              {t.nextPrayer || 'القادمة'}
                            </span>
                          )}
                        </div>
                      </div>

                      <span
                        className={`text-base sm:text-lg font-extrabold tabular-nums shrink-0 ${
                          isCurrent ? 'text-[var(--gold2)]' : 'text-[var(--text2)]'
                        }`}
                        dir="ltr"
                      >
                        {timeVal}
                      </span>

                      <button
                        type="button"
                        onClick={() => togglePrayerBell(k)}
                        aria-label={(isRtl ? 'تنبيه ' : 'Notification for ') + (prayerNames[k] || k)}
                        aria-pressed={bellOn}
                        className={`h-7 px-2 rounded-full grid place-items-center border transition-all cursor-pointer shrink-0 active:scale-95 ${
                          bellOn
                            ? 'bg-[var(--gold)]/16 border-[var(--gold)]/55 text-[var(--gold2)]'
                            : 'bg-[var(--bg3)]/70 border-[var(--border2)] text-[var(--text3)]'
                        }`}
                      >
                        {bellOn ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  );
                })}
              </div>

              <GoldDivider className="opacity-50" />

              {/* Calculation Method */}
              <div className="bg-[var(--bg2)] border border-[var(--border2)] rounded-2xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                <span className="text-[var(--text2)] font-semibold flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-[var(--gold)]" />
                  <span>{t.method}:</span>
                </span>
                <select
                  value={method}
                  aria-label={isRtl?'طريقة الحساب':'Calculation method'}
                  onChange={e=>changePreferences(Number(e.target.value),school)}
                  className="w-full sm:w-auto bg-[var(--bg3)] border border-[var(--border2)] text-[var(--text)] px-3 py-1.5 rounded-xl outline-none focus:border-[var(--gold)] cursor-pointer text-xs"
                >
                  {CALC_METHODS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <label className="bg-[var(--bg2)] border border-[var(--border2)] rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                <span>{isRtl?'المذهب لحساب العصر':'Asr calculation school'}</span>
                <select value={school} onChange={e=>changePreferences(method, e.target.value==='1'?1:0)} className="bg-[var(--bg3)] border border-[var(--border2)] rounded-xl px-3 py-2">
                  <option value={0}>{isRtl?'القياسي (الشافعي والمالكي والحنبلي)':'Standard (Shafi, Maliki, Hanbali)'}</option>
                  <option value={1}>{isRtl?'الحنفي':'Hanafi'}</option>
                </select>
              </label>
            </div>
          )}
        </>
      )}

      <AdhanSettingsModal
        isOpen={isAdhanModalOpen}
        onClose={() => setIsAdhanModalOpen(false)}
        lang={lang}
      />
    </div>
  );
};
