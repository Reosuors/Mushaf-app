import React, { useState, useEffect, useRef } from 'react';
import { calculateQiblaDirection, calculateDistanceToKaaba, getCompassHeadingLabel, KAABA_COORDINATES } from '../utils/qibla';
import { CITY_COORDINATES } from '../utils/prayerCalculator';
import { TRANSLATIONS } from '../data/translations';
import { getUIStrings } from '../utils/uiTranslations';
import {
  Compass,
  MapPin,
  Sliders,
  CheckCircle2,
  Maximize2,
  Minimize2,
  LocateFixed,
  ShieldCheck,
  RotateCw,
} from 'lucide-react';

interface QiblaCompassProps {
  lang: string;
  city: string;
  country?: string;
  userCoordinates?: { lat: number; lng: number } | null;
  onRefreshGps?: () => void;
}

export const QiblaCompass: React.FC<QiblaCompassProps> = ({
  lang,
  city,
  country,
  userCoordinates,
  onRefreshGps,
}) => {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.ar;
  const isRtl = lang === 'ar' || lang === 'ur' || lang === 'fa';
  const ui = getUIStrings(lang);

  // Coordinates come from the device or the city the user chose. Without
  // either there is nothing honest to show: no Mecca stand-in, no 0 km.
  const effectiveCoords = userCoordinates || CITY_COORDINATES[city] || null;
  const hasCoords = Boolean(effectiveCoords);

  const qiblaAngle = effectiveCoords
    ? calculateQiblaDirection(effectiveCoords.lat, effectiveCoords.lng)
    : null;
  const distanceKm = effectiveCoords
    ? calculateDistanceToKaaba(effectiveCoords.lat, effectiveCoords.lng)
    : null;

  // Device orientation state
  const [deviceHeading, setDeviceHeading] = useState<number>(0);
  const [isSensorSupported, setIsSensorSupported] = useState<boolean | null>(null);
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
  const [manualHeading, setManualHeading] = useState<number | null>(null);
  const [isManualMode, setIsManualMode] = useState<boolean>(false);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  const lastVibrateTime = useRef<number>(0);

  // Current active heading (sensor or manual slider)
  const currentHeading = manualHeading !== null && isManualMode ? manualHeading : deviceHeading;

  // Relative offset: (qiblaAngle - currentHeading + 360) % 360
  const relativeQiblaAngle = qiblaAngle !== null ? (qiblaAngle - currentHeading + 360) % 360 : 0;
  
  // Check if phone is aligned with Qibla (within ±3.5 degrees)
  const diffFromQibla = Math.min(
    Math.abs(relativeQiblaAngle),
    Math.abs(360 - relativeQiblaAngle)
  );
  const isAligned = diffFromQibla <= 3.5;

  // Trigger tactile vibration on alignment
  useEffect(() => {
    if (isAligned) {
      const now = Date.now();
      if (now - lastVibrateTime.current > 1500) {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          try {
            navigator.vibrate([40, 60, 40]);
          } catch {}
        }
        lastVibrateTime.current = now;
      }
    }
  }, [isAligned]);

  // Request iOS Sensor Permissions
  const requestOrientationPermission = async () => {
    if (
      typeof window !== 'undefined' &&
      typeof (DeviceOrientationEvent as any)?.requestPermission === 'function'
    ) {
      try {
        const response = await (DeviceOrientationEvent as any).requestPermission();
        if (response === 'granted') {
          setPermissionGranted(true);
          initOrientationListener();
        } else {
          setPermissionGranted(false);
        }
      } catch (err) {
        console.warn('Sensor permission error:', err);
        setPermissionGranted(false);
      }
    } else {
      initOrientationListener();
    }
  };

  // Orientation listener
  const initOrientationListener = () => {
    let sensorFired = false;

    const handleOrientation = (e: DeviceOrientationEvent) => {
      sensorFired = true;
      setIsSensorSupported(true);

      let heading: number | null = null;

      // iOS WebKit heading (True North 0-360)
      if ('webkitCompassHeading' in e && typeof (e as any).webkitCompassHeading === 'number') {
        heading = (e as any).webkitCompassHeading;
      } else if (e.alpha !== null && typeof e.alpha === 'number') {
        heading = (360 - e.alpha) % 360;
      }

      if (heading !== null && !isNaN(heading)) {
        setDeviceHeading(Math.round(heading));
      }
    };

    if ('ondeviceorientationabsolute' in window) {
      (window as any).addEventListener('deviceorientationabsolute', handleOrientation);
    } else if ('ondeviceorientation' in window) {
      (window as any).addEventListener('deviceorientation', handleOrientation);
    }

    setTimeout(() => {
      if (!sensorFired) {
        setIsSensorSupported(false);
      }
    }, 1500);

    return () => {
      (window as any).removeEventListener('deviceorientationabsolute', handleOrientation);
      (window as any).removeEventListener('deviceorientation', handleOrientation);
    };
  };

  useEffect(() => {
    document.body.classList.add('qc-open');
    return () => { document.body.classList.remove('qc-open'); };
  }, []);

  useEffect(() => {
    const cleanup = initOrientationListener();
    return () => cleanup && cleanup();
  }, []);

  return (
    <div
      className={`bg-gradient-to-br from-[var(--bg2)] via-[var(--bg3)] to-[var(--bg2)] border transition-all duration-300 rounded-3xl p-3.5 sm:p-6 shadow-xl relative overflow-hidden ${
        isAligned
          ? 'border-emerald-500/80 ring-2 ring-emerald-500/40 shadow-emerald-500/20'
          : 'border-[var(--border2)]'
      }`}
    >
      {/* Top row: the two clean blocks he drew, with the buttons outside them */}
      <div className="qc-head">
        <div className="qc-id">
          <span className="qc-kaaba" aria-hidden="true">🕋</span>
          <div className="qc-id-text">
            <h3 className="qc-id-title">
              <span>{ui.qiblaTitle}</span>
              {isAligned && (
                <span className="qc-aligned">
                  <CheckCircle2 className="w-3 h-3" />
                  {ui.qiblaFacingKaaba}
                </span>
              )}
            </h3>
            <p className="qc-id-sub">
              <MapPin className="w-3 h-3 shrink-0" />
              <span className="qc-city">
                {city}
                {country ? ` · ${country}` : ''}
              </span>
            </p>
          </div>
          <span className="qc-id-div" aria-hidden="true" />
          <div className="qc-id-dist">
            {distanceKm !== null ? (
              <>
                <span className="qc-dist-n" dir="ltr">{Math.round(distanceKm).toLocaleString()}</span>
                <span className="qc-dist-l">{ui.qiblaKmToMecca}</span>
              </>
            ) : (
              <span className="qc-dist-l">{isRtl ? 'المسافة بعد تحديد موقعك' : 'distance once your location is known'}</span>
            )}
          </div>
        </div>

        <div className="qc-ctrls">
          <button
            onClick={() => setIsManualMode(!isManualMode)}
            className={`qc-btn ${isManualMode ? 'qc-btn-on' : ''}`}
            title={ui.qiblaManualSim}
          >
            <Sliders className="w-3.5 h-3.5" />
          </button>
          {onRefreshGps && (
            <button onClick={onRefreshGps} className="qc-btn" title={isRtl ? 'تحديث الموقع' : 'refresh location'}>
              <LocateFixed className="w-3.5 h-3.5" />
            </button>
          )}
          <button onClick={() => setIsExpanded(!isExpanded)} className="qc-btn">
            {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Main Visual Animated Compass Stage */}
      <div className="flex flex-col items-center justify-center my-2 select-none relative">
        {/* Glow halo when aligned */}
        <div
          className={`absolute w-64 h-64 sm:w-80 sm:h-80 rounded-full transition-all duration-500 pointer-events-none ${
            isAligned
              ? 'bg-emerald-500/20 blur-2xl scale-105'
              : 'bg-[var(--gold)]/5 blur-xl'
          }`}
        />

        {/* Outer Bezel & Degree Ring */}
        <div
          className={`relative w-[246px] h-[246px] sm:w-[266px] sm:h-[266px] rounded-full border-2 transition-all duration-300 flex items-center justify-center ${
            isAligned
              ? 'border-emerald-500 bg-emerald-950/20 shadow-[0_0_40px_rgba(52,211,153,0.35)]'
              : 'border-[var(--gold)]/55 bg-[var(--bg)]/85 shadow-[0_0_38px_rgba(212,175,55,0.22),inset_0_0_30px_rgba(212,175,55,0.10)]'
          }`}
        >
          {/* Top Pointer Triangle (Device Heading) */}
          <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center">
            <div
              className={`w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-t-[12px] ${
                isAligned ? 'border-t-emerald-400' : 'border-t-[var(--gold)]'
              }`}
            />
          </div>

          {/* Rotating Compass Dial */}
          <div
            className="w-full h-full rounded-full relative flex items-center justify-center transition-transform duration-150 ease-out"
            style={{
              transform: `rotate(${-currentHeading}deg)`,
            }}
          >
            {/* Degree Ticks */}
            {Array.from({ length: 72 }).map((_, i) => {
              const deg = i * 5;
              const isMajor = deg % 90 === 0;
              const isSemiMajor = deg % 30 === 0;
              return (
                <div
                  key={deg}
                  className="absolute w-full h-full top-0 left-0 flex justify-center"
                  style={{ transform: `rotate(${deg}deg)` }}
                >
                  <div
                    className={`transition-colors ${
                      isMajor
                        ? 'w-1 h-3.5 bg-[var(--gold)] mt-1.5'
                        : isSemiMajor
                        ? 'w-0.5 h-2.5 bg-[var(--gold)]/50 mt-1.5'
                        : 'w-0.5 h-1.5 bg-[var(--text3)]/40 mt-2'
                    }`}
                  />
                </div>
              );
            })}

            {/* Cardinal Letters (N, E, S, W) */}
            <div className="absolute top-6 font-bold text-xs sm:text-sm text-red-400 font-sans">
              N
            </div>
            <div className="absolute bottom-6 font-bold text-xs sm:text-sm text-[var(--text2)] font-sans">
              S
            </div>
            <div className="absolute right-6 font-bold text-xs sm:text-sm text-[var(--text2)] font-sans">
              E
            </div>
            <div className="absolute left-6 font-bold text-xs sm:text-sm text-[var(--text2)] font-sans">
              W
            </div>

            {/* Kaaba Direction Marker on the dial: needle from the hub to a rim badge */}
            <div
              className="absolute w-full h-full top-0 left-0 pointer-events-none"
              style={{ transform: `rotate(${qiblaAngle ?? 0}deg)` }}
            >
              <div
                className="absolute left-1/2 -translate-x-1/2 bottom-1/2 origin-bottom"
                style={{
                  height: '44%',
                  width: 3,
                  background: isAligned
                    ? 'linear-gradient(180deg, #34d399, rgba(52,211,153,.25))'
                    : 'linear-gradient(180deg, #F0D486, rgba(212,175,55,.2))',
                  boxShadow: '0 0 16px rgba(240,212,134,.75)',
                }}
              />
              <div
                className={`absolute left-1/2 -translate-x-1/2 -top-4 w-10 h-10 rounded-full grid place-items-center text-base border shadow-[0_0_18px_rgba(212,175,55,.45)] ${
                  isAligned ? 'bg-emerald-500 border-emerald-300' : 'bg-[var(--bg)] border-[var(--gold)]'
                }`}
              >
                <span aria-hidden="true">🕋</span>
              </div>
              <div
                className="absolute left-1/2 -top-12 whitespace-nowrap px-2 py-0.5 rounded-full bg-[var(--gold)] text-black text-[0.6rem] font-extrabold shadow-md"
                style={{ transform: `translateX(-50%) rotate(${-(qiblaAngle ?? 0)}deg)` }}
              >
                {ui.qiblaTitle}
              </div>
            </div>

            {/* Inner Decorative Islamic Dial */}
            <div className="w-[124px] h-[124px] sm:w-[136px] sm:h-[136px] rounded-full border border-[var(--gold)]/20 bg-[var(--bg2)]/60 flex items-center justify-center relative">
              <div className="absolute inset-2 border border-[var(--gold)]/15 rotate-45 pointer-events-none" />
              <div className="absolute inset-2 border border-[var(--gold)]/15 pointer-events-none" />

              {/* Center Hub: the Kaaba itself, as drawn */}
              <div className="text-center z-10 flex flex-col items-center gap-1">
                <span className="text-2xl leading-none" aria-hidden="true">🕋</span>
                <span className="text-[0.55rem] font-bold text-[var(--text3)]">{isRtl ? 'مكة' : 'Mecca'}</span>
                <span className="text-[0.6rem] font-bold text-[var(--gold2)] tabular-nums font-sans" dir="ltr">
                  {Math.round(currentHeading)}°
                </span>
              </div>
            </div>
          </div>

          {/* Central Target Reticle Indicator */}
          <div
            className={`absolute w-12 h-12 rounded-full border-2 border-dashed pointer-events-none transition-all duration-300 flex items-center justify-center ${
              isAligned
                ? 'border-emerald-400 scale-110 bg-emerald-500/10'
                : 'border-[var(--gold)]/30'
            }`}
          >
            <div
              className={`w-3 h-3 rounded-full transition-colors ${
                isAligned ? 'bg-emerald-400 animate-ping' : 'bg-[var(--gold)]'
              }`}
            />
          </div>
        </div>

        {/* Bearing readout, as drawn */}
        <div className="mt-2 w-full max-w-sm text-center space-y-1.5">
          <div className="flex items-baseline justify-center gap-2">
            <span className="text-sm text-[var(--text2)]">{ui.qiblaBearing}</span>
            <span className="text-3xl font-extrabold text-[var(--gold2)] font-sans tabular-nums">
              {qiblaAngle !== null ? `${Math.round(qiblaAngle)}°` : '—'}
            </span>
          </div>
          {qiblaAngle !== null && (
            <div className="text-sm text-[var(--text2)]">
              ({getCompassHeadingLabel(qiblaAngle, lang)})
            </div>
          )}

          <div className="flex items-center justify-center">
            <span className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-sm font-bold ${
              isAligned ? 'border-emerald-400/60 text-emerald-300 bg-emerald-500/10' : 'border-[var(--gold)]/45 text-[var(--gold2)] bg-[var(--bg)]/60'
            }`}>
              <RotateCw className="w-4 h-4" />
              <span>
                {ui.qiblaDeviation} <span dir="ltr" className="tabular-nums">{Math.round(diffFromQibla)}°</span>
              </span>
            </span>
          </div>

          <p className="text-sm text-[var(--text2)]">
            {isAligned ? (
              <span className="text-emerald-400 font-bold">✓ {ui.qiblaCorrectDirection}</span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <span className="text-[var(--gold)]">→</span>
                {isRtl ? (
                  relativeQiblaAngle > 180 ? (
                    <>استدر لليسار بمقدار <span dir="ltr" className="tabular-nums">{Math.round(360 - relativeQiblaAngle)}°</span></>
                  ) : (
                    <>استدر لليمين بمقدار <span dir="ltr" className="tabular-nums">{Math.round(relativeQiblaAngle)}°</span></>
                  )
                ) : relativeQiblaAngle > 180 ? (
                  <>Turn left by <span dir="ltr" className="tabular-nums">{Math.round(360 - relativeQiblaAngle)}°</span></>
                ) : (
                  <>Turn right by <span dir="ltr" className="tabular-nums">{Math.round(relativeQiblaAngle)}°</span></>
                )}
              </span>
            )}
          </p>

          <button
            type="button"
            onClick={() => { void requestOrientationPermission(); }}
            className="w-full max-w-xs mx-auto flex items-center justify-center gap-2 py-2.5 rounded-full bg-gradient-to-r from-[var(--gold)] to-[var(--gold2)] text-black text-sm font-extrabold shadow-[0_10px_26px_rgba(212,175,55,0.35)] active:scale-95 transition-all cursor-pointer"
          >
            <Compass className="w-[18px] h-[18px]" />
            <span>{ui.qiblaEnableSensor}</span>
          </button>

          <div className="flex items-center gap-2 p-2.5 rounded-2xl border border-[var(--border2)] bg-[var(--bg2)]/70 text-start">
            <span className="w-9 h-9 shrink-0 rounded-full grid place-items-center border border-[var(--gold)]/40 text-[var(--gold2)] font-extrabold">8</span>
            <span className="text-[0.7rem] text-[var(--text2)] leading-snug">
              {isRtl ? 'للحصول على دقة أفضل حرّك جهازك على شكل 8 للمعايرة' : 'For better accuracy, move your phone in a figure 8 to calibrate'}
            </span>
          </div>
        </div>
      </div>

      {/* Manual Heading Slider */}
      {isManualMode && (
        <div className="mt-4 p-3.5 rounded-2xl bg-[var(--bg3)] border border-[var(--border2)] space-y-2 animate-fade-in text-xs">
          <div className="flex items-center justify-between text-[var(--text2)]">
            <span className="font-semibold flex items-center gap-1">
              <Sliders className="w-3.5 h-3.5 text-[var(--gold)]" />
              <span>{ui.qiblaManualSlider}</span>
            </span>
            <span className="font-bold font-mono text-[var(--gold)]">
              {manualHeading !== null ? manualHeading : deviceHeading}°
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="359"
            value={manualHeading !== null ? manualHeading : deviceHeading}
            onChange={(e) => setManualHeading(parseInt(e.target.value, 10))}
            className="w-full accent-[var(--gold)] cursor-pointer"
          />
        </div>
      )}

      {/* Expanded Educational / Technical Information */}
      {isExpanded && (
        <div className="mt-4 pt-3 border-t border-[var(--border2)] grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs animate-fade-in">
          <div className="p-2.5 rounded-xl bg-[var(--bg3)] border border-[var(--border2)]">
            <div className="text-[0.65rem] text-[var(--text3)]">{ui.qiblaCoordinates}</div>
            <div className="font-mono font-bold text-[var(--text)] text-[0.72rem] mt-0.5">
              {effectiveCoords.lat.toFixed(4)}°, {effectiveCoords.lng.toFixed(4)}°
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-[var(--bg3)] border border-[var(--border2)]">
            <div className="text-[0.65rem] text-[var(--text3)]">{ui.qiblaKaabaCoords}</div>
            <div className="font-mono font-bold text-[var(--text)] text-[0.72rem] mt-0.5">
              {KAABA_COORDINATES.lat.toFixed(4)}°, {KAABA_COORDINATES.lng.toFixed(4)}°
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-[var(--bg3)] border border-[var(--border2)] col-span-2 sm:col-span-1">
            <div className="text-[0.65rem] text-[var(--text3)]">{ui.qiblaSensorStatus}</div>
            <div className="font-bold text-[var(--gold)] text-[0.72rem] mt-0.5 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {isManualMode
                  ? ui.qiblaManualSim
                  : isSensorSupported
                  ? ui.qiblaSensorActive
                  : ui.qiblaSimulated}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
