"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Maximize2, Minimize2, Palette, Tv } from "lucide-react";
import {
  applyAdhanOffset,
  applyHijriAdjust,
  calculateQiblaBearing,
  computeKioskPhase,
  computeLinearMediaShowcase,
  DEFAULT_SHOWCASE_CONFIG,
  formatCompassDirection,
  formatCountdown,
  getNextPrayer,
  rollFajrToTomorrow,
  getZonedWallDate,
  resolveIqamahDetail,
  timeToSeconds,
  type AnnouncementShowcaseConfig,
  type MediaAnnouncementItem,
  type NextPrayer,
  type RawIqamahValue,
} from "@/lib/display-utils";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { getWeatherLottieIcon } from "@/lib/lottie-icons";
import { useKioskHardwareControls } from "@/lib/use-kiosk-hardware";
import { KioskControls, KioskTicker } from "@/components/display/kiosk-chrome";
import { Digits, MihrabArch, TimeText } from "@/components/display/kiosk-primitives";
import { PrayerDarkOverlay, SilenceOverlay } from "@/components/display/kiosk-overlays";
import { fmtTime, PRAYER_CFG, THEME_PALETTES, u, ut } from "@/components/display/kiosk-theme";
import { MediaAnnouncementOverlay } from "@/components/display/media-announcement-overlay";
import {
  KioskShortcutsModal,
  readKioskWidgetCache,
  writeKioskWidgetCache,
} from "@/components/display/kiosk-shortcuts-modal";

interface PrayerDay {
  fajr: string;
  shuruq: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

interface WidgetEvent {
  id: string;
  title: string;
  category?: string | null;
  startsAt: string;
  location?: string | null;
}

interface PortraitMosque {
  id: string;
  slug?: string;
  name: string;
  city?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  logoUrl?: string | null;
  paymentUrl?: string | null;
  associationName?: string | null;
}

interface PortraitWidget {
  mosque: PortraitMosque & {
    slug: string;
    timezone: string;
    config?: {
      regional?: { timeFormat?: string; tempUnit?: string; hijriAdjust?: number };
      offsets?: Record<string, number | undefined>;
      athan?: { duration?: number; preAdhanMins?: number };
      iqama?: Record<string, RawIqamahValue | string | number | boolean | undefined> & {
        enabled?: boolean;
        displaySecs?: number;
        always24h?: boolean;
      };
      jumua?: { time1?: string; time2?: string; times?: string[]; enabled?: boolean };
      durations?: Record<string, number>;
      eid?: { time1?: string; time2?: string; time3?: string };
      display?: {
        theme?: string;
        cityName?: boolean;
        logo?: boolean;
        footer?: boolean;
        blackScreen?: boolean;
        hijriDate?: boolean;
        temperature?: boolean;
      };
      content?: {
        announcementShowcase?: AnnouncementShowcaseConfig;
      };
    };
  };
  today: PrayerDay | null;
  tomorrow: PrayerDay | null;
  flashMessages?: { content: string }[];
  announcements?: MediaAnnouncementItem[];
  upcomingEvents?: WidgetEvent[];
}

interface Props {
  mosque: PortraitMosque;
  widget: PortraitWidget | null;
}

const API = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";
const THEME_KEYS = ["default", "green", "blue", "gold", "light"] as const;

function subscribeSecond(cb: () => void) {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
}
const getClientSec = () => Math.floor(Date.now() / 1000);
const getServerSec = () => 0;

export function PortraitDisplayClient({ mosque, widget: initial }: Props) {
  const [widget, setWidget] = useState<PortraitWidget | null>(() =>
    readKioskWidgetCache(mosque.id, initial)
  );
  const [sseLive, setSseLive] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [themeOverride, setThemeOverride] = useState<string | null>(null);
  const [liveAlert, setLiveAlert] = useState<string | null>(null);
  const [forcedAnn, setForcedAnn] = useState<{
    announcementId?: string;
    startedAtEpoch: number;
    durationSec: number;
  } | null>(null);
  const [dismissedSlot, setDismissedSlot] = useState<string | null>(null);
  const [weather, setWeather] = useState<{ temp: number | null; code: number | null; isDay: boolean }>({
    temp: null,
    code: null,
    isDay: true,
  });

  const alertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const epochSec = useSyncExternalStore(subscribeSecond, getClientSec, getServerSec);
  const rawNow = epochSec > 0 ? new Date(epochSec * 1000) : null;
  const tz = widget?.mosque.timezone ?? mosque.timezone;
  const now = rawNow ? getZonedWallDate(rawNow, tz) : null;

  const cfg = widget?.mosque.config;
  const tempUnit = cfg?.regional?.tempUnit === "F" ? "F" : "C";
  const is24h = cfg?.regional?.timeFormat === "24";
  const iqama24h = Boolean(cfg?.iqama?.always24h) || is24h;
  const hijriAdjust = cfg?.regional?.hijriAdjust ?? 0;
  const lat = widget?.mosque.latitude ?? mosque.latitude;
  const lng = widget?.mosque.longitude ?? mosque.longitude;

  const fetchWeather = useCallback(async () => {
    const unit = tempUnit === "F" ? "fahrenheit" : "celsius";
    try {
      const r = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code,is_day&temperature_unit=${unit}`
      );
      const j = await r.json();
      if (j.current) {
        setWeather({
          temp: j.current.temperature_2m != null ? Math.round(j.current.temperature_2m) : null,
          code: j.current.weather_code ?? null,
          isDay: j.current.is_day === 1,
        });
      }
    } catch {
      // silent
    }
  }, [lat, lng, tempUnit]);

  useEffect(() => {
    const init = setTimeout(fetchWeather, 0);
    const id = setInterval(fetchWeather, 5 * 60_000);
    return () => {
      clearTimeout(init);
      clearInterval(id);
    };
  }, [fetchWeather]);

  useEffect(() => {
    return () => {
      if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (initial) writeKioskWidgetCache(mosque.id, initial);
  }, [mosque.id, initial]);

  useEffect(() => {
    const refresh = async () => {
      try {
        const r = await fetch(`${API}/mosques/${mosque.id}/widget`);
        if (r.ok) {
          const next = (await r.json()).data as PortraitWidget;
          setWidget(next);
          writeKioskWidgetCache(mosque.id, next);
        }
      } catch {
        // silent offline retention
      }
    };
    const source = new EventSource(`${API}/mosques/${mosque.id}/stream`);
    source.onopen = () => setSseLive(true);
    source.onerror = () => setSseLive(false);
    source.onmessage = (e) => {
      try {
        const payload = JSON.parse(e.data) as {
          type?: string;
          message?: string;
          announcementId?: string;
        };
        if (payload.type === "connected") setSseLive(true);
        else if (payload.type === "flash-now" && payload.message) {
          setLiveAlert(payload.message);
          if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
          alertTimerRef.current = setTimeout(() => setLiveAlert(null), 22_000);
        } else if (payload.type === "play-announcement") {
          setForcedAnn({
            announcementId: payload.announcementId,
            startedAtEpoch: Math.floor(Date.now() / 1000),
            durationSec: 25,
          });
          refresh();
        } else if (payload.type === "refresh") {
          window.location.reload();
        } else if (payload.type === "config-updated") {
          refresh();
        }
      } catch {
        // ignore
      }
    };
    const id = setInterval(refresh, 45_000);
    return () => {
      source.close();
      setSseLive(false);
      clearInterval(id);
    };
  }, [mosque.id]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      // ignore
    }
  };

  const { cursorHidden, showShortcutsHelp, setShowShortcutsHelp } = useKioskHardwareControls({
    onToggleFullscreen: toggleFullscreen,
    onCycleTheme: () => {
      const current = themeOverride ?? widget?.mosque.config?.display?.theme ?? "default";
      const idx = THEME_KEYS.indexOf(current as (typeof THEME_KEYS)[number]);
      setThemeOverride(THEME_KEYS[(idx + 1) % THEME_KEYS.length]);
    },
    onDismissOverlay: () => setForcedAnn(null),
  });

  const offsets = cfg?.offsets ?? {};
  const rawToday = widget?.today;
  const today: PrayerDay | null = rawToday
    ? {
        fajr: applyAdhanOffset(rawToday.fajr, offsets.fajr),
        shuruq: applyAdhanOffset(rawToday.shuruq, offsets.shuruq),
        dhuhr: applyAdhanOffset(rawToday.dhuhr, offsets.dhuhr),
        asr: applyAdhanOffset(rawToday.asr, offsets.asr),
        maghrib: applyAdhanOffset(rawToday.maghrib, offsets.maghrib),
        isha: applyAdhanOffset(rawToday.isha, offsets.isha),
      }
    : null;
  const tomorrowFajr = widget?.tomorrow?.fajr
    ? applyAdhanOffset(widget.tomorrow.fajr, offsets.fajr)
    : null;

  const iqamaCfg = cfg?.iqama ?? {};
  const iqamaEnabled = iqamaCfg.enabled !== false;

  const prayers = today
    ? PRAYER_CFG.map((pc) => {
        const adhan = today[pc.key];
        const iq = resolveIqamahDetail(adhan, iqamaEnabled, iqamaCfg[pc.key] as RawIqamahValue);
        return { ...pc, adhan, ...iq };
      })
    : [];

  const phaseState =
    now && prayers.length
      ? computeKioskPhase(now, prayers, {
          preAdhanMins: cfg?.athan?.preAdhanMins ?? 10,
          athanDurationMins: cfg?.athan?.duration ?? 3,
          iqamaCountdownEnabled: false,
          silenceDisplaySecs:
            typeof iqamaCfg.displaySecs === "number" ? iqamaCfg.displaySecs : 15,
          blackScreenEnabled: cfg?.display?.blackScreen !== false,
          prayerDurations: cfg?.durations,
        })
      : { mode: "NORMAL" as const };

  const nextPray: NextPrayer | null =
    today && now
      ? getNextPrayer(
          prayers.map((p) => ({ key: p.key, label: p.label, adhan: p.adhan })),
          now,
          tomorrowFajr ? { fajr: tomorrowFajr } : null
        )
      : null;
  const shownPrayers = rollFajrToTomorrow(
    prayers,
    nextPray,
    tomorrowFajr,
    iqamaEnabled,
    iqamaCfg.fajr as RawIqamahValue
  );
  const nextData = shownPrayers.find((p) => p.key === nextPray?.key);
  const countdown = nextPray ? formatCountdown(nextPray.secondsUntil) : "00:00:00";

  let clockHM = "--:--",
    ampm = "",
    secs = "--",
    gregDate = "",
    hijriEn = "",
    hijriAr = "";

  if (now) {
    const h = now.getHours();
    const m = now.getMinutes();
    secs = String(now.getSeconds()).padStart(2, "0");
    if (is24h) {
      clockHM = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      ampm = "";
    } else {
      const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
      clockHM = `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      ampm = h >= 12 ? "PM" : "AM";
    }
    gregDate = now.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
    const hDate = applyHijriAdjust(now, hijriAdjust);
    try {
      hijriEn = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
        .format(hDate)
        .replace(" AH", "");
      hijriAr = new Intl.DateTimeFormat("ar-u-ca-islamic-umalqura", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(hDate);
    } catch {
      // fallback
    }
  }

  const themeKey = themeOverride ?? cfg?.display?.theme ?? "default";
  const theme = THEME_PALETTES[themeKey] ?? THEME_PALETTES.default;
  const qiblaDeg = calculateQiblaBearing(lat, lng);
  const qiblaDir = formatCompassDirection(qiblaDeg);
  const nowSec = now ? now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() : -1;
  const isDaytime =
    nowSec >= 0 && today?.shuruq && today?.maghrib
      ? nowSec >= timeToSeconds(today.shuruq) && nowSec <= timeToSeconds(today.maghrib)
      : true;

  const slug = mosque.slug ?? widget?.mosque.slug;
  const logoUrl = widget?.mosque.logoUrl ?? mosque.logoUrl;
  const paymentUrl = widget?.mosque.paymentUrl ?? mosque.paymentUrl;
  const mobileUrl =
    epochSec > 0 && slug ? `${window.location.origin}/mosques/${slug}/mobile` : "";
  const qrUrl = paymentUrl?.trim() ? paymentUrl : mobileUrl;
  const qrLabel = paymentUrl?.trim() ? "Scan to donate" : "Times on your phone";

  if (phaseState.mode === "PRAYER_DARK" && cfg?.display?.blackScreen !== false) {
    return <PrayerDarkOverlay prayer={phaseState.prayer} />;
  }
  if (phaseState.mode === "SILENCE") {
    return <SilenceOverlay prayer={phaseState.prayer} />;
  }

  // Linear Photo/Video Announcement Showcase
  const announcements = widget?.announcements ?? [];
  const showcaseCfg: Required<AnnouncementShowcaseConfig> = {
    ...DEFAULT_SHOWCASE_CONFIG,
    ...(cfg?.content?.announcementShowcase ?? {}),
  };
  const showcase = computeLinearMediaShowcase(
    announcements,
    epochSec,
    showcaseCfg,
    nextPray?.secondsUntil
  );
  const nextAdhanFormatted = nextData?.adhan
    ? `${fmtTime(nextData.adhan, is24h).hm}${fmtTime(nextData.adhan, is24h).ampm ? ` ${fmtTime(nextData.adhan, is24h).ampm}` : ""}`
    : undefined;

  const forcedItem =
    forcedAnn && announcements.length > 0
      ? (forcedAnn.announcementId
          ? announcements.find((a) => a.id === forcedAnn.announcementId)
          : announcements[0]) ?? null
      : null;
  const forcedDur = forcedItem?.durationSec ?? forcedAnn?.durationSec ?? showcaseCfg.defaultDurationSec;
  const forcedRem = forcedAnn ? forcedAnn.startedAtEpoch + forcedDur - epochSec : 0;

  if (forcedItem && forcedRem > 0 && phaseState.mode === "NORMAL") {
    const idx = Math.max(0, announcements.findIndex((a) => a.id === forcedItem.id));
    return (
      <MediaAnnouncementOverlay
        item={forcedItem}
        mosqueName={mosque.name}
        logoUrl={logoUrl}
        slideIndex={idx}
        totalSlides={announcements.length}
        secondsRemaining={forcedRem}
        durationSec={forcedDur}
        intervalGapSec={showcaseCfg.intervalGapSec}
        showPrayerMiniBar={showcaseCfg.showPrayerMiniBar}
        showProgressBar={showcaseCfg.showProgressBar}
        allowVideoSound={showcaseCfg.allowVideoSound}
        defaultLayout="card"
        isLight={theme.isLight}
        clockHM={clockHM}
        clockSecs={secs}
        clockAmPm={ampm}
        nextPrayerLabel={nextPray?.label?.toUpperCase()}
        nextPrayerAdhan={nextAdhanFormatted}
        nextPrayerCountdown={countdown}
        onDismiss={() => setForcedAnn(null)}
      />
    );
  }

  const slotKey =
    showcase.active && showcase.cycleSeconds > 0
      ? `${Math.floor(epochSec / showcase.cycleSeconds)}-${showcase.activeIndex}`
      : null;

  if (showcase.active && phaseState.mode === "NORMAL" && slotKey !== dismissedSlot) {
    return (
      <MediaAnnouncementOverlay
        item={showcase.active}
        mosqueName={mosque.name}
        logoUrl={logoUrl}
        slideIndex={showcase.activeIndex}
        totalSlides={showcase.totalItems}
        secondsRemaining={showcase.secondsRemaining}
        durationSec={showcase.durationSec}
        intervalGapSec={showcaseCfg.intervalGapSec}
        showPrayerMiniBar={showcaseCfg.showPrayerMiniBar}
        showProgressBar={showcaseCfg.showProgressBar}
        allowVideoSound={showcaseCfg.allowVideoSound}
        defaultLayout="card"
        isLight={theme.isLight}
        clockHM={clockHM}
        clockSecs={secs}
        clockAmPm={ampm}
        nextPrayerLabel={nextPray?.label?.toUpperCase()}
        nextPrayerAdhan={nextAdhanFormatted}
        nextPrayerCountdown={countdown}
        onDismiss={() => setDismissedSlot(slotKey)}
      />
    );
  }

  const jumuaTime =
    cfg?.jumua?.times?.[0] || cfg?.jumua?.time1 || today?.dhuhr || "";
  const msgs = widget?.flashMessages ?? [];
  const tickerText =
    msgs.length > 0
      ? msgs.map((m) => m.content).join("   ✦   ")
      : "Please silence mobile phones inside the prayer hall   ✦   Straighten rows and close gaps.";
  const firstEvent = widget?.upcomingEvents?.[0] ?? null;

  const hairline = `1px solid ${theme.border}`;
  const fact = { fontSize: ut(1.5), color: theme.textSecondary };

  return (
    <div
      style={{ background: theme.bg, color: theme.textPrimary, gap: u(1.3) }}
      className={`kiosk-root kiosk-portrait relative flex min-h-screen w-full select-none flex-col ${
        cursorHidden ? "cursor-none" : ""
      }`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          theme.isLight ? "geometric-pattern opacity-50" : "geometric-pattern-dark opacity-60"
        }`}
      />

      <KioskControls
        hidden={cursorHidden}
        items={[
          {
            label: "Change theme",
            icon: <Palette />,
            onClick: () => {
              const idx = THEME_KEYS.indexOf(themeKey as (typeof THEME_KEYS)[number]);
              setThemeOverride(THEME_KEYS[(idx + 1) % THEME_KEYS.length]);
            },
          },
          ...(slug ? [{ label: "Landscape display", icon: <Tv />, href: `/mosques/${slug}` }] : []),
          {
            label: isFullscreen ? "Exit full screen" : "Full screen",
            icon: isFullscreen ? <Minimize2 /> : <Maximize2 />,
            onClick: toggleFullscreen,
          },
        ]}
      />

      {liveAlert && (
        <div
          role="alert"
          className="relative z-30 text-center font-semibold text-[#17130a]"
          style={{ background: "#f6c24b", padding: `${u(1.2)} ${u(2.4)}`, fontSize: ut(2) }}
        >
          {liveAlert}
        </div>
      )}

      <header className="relative z-10 flex items-center justify-between" style={{ padding: `${u(2)} ${u(3)} 0`, gap: u(2) }}>
        <div className="flex min-w-0 items-center" style={{ gap: u(1.2) }}>
          {cfg?.display?.logo !== false &&
            (logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="" className="shrink-0 rounded-xl object-contain" style={{ width: u(5), height: u(5) }} />
            ) : (
              <Lottie3DIcon name="mosque" play="still" size={u(5.6)} />
            ))}
          <div className="min-w-0">
            <h1 className="font-semibold leading-tight" style={{ fontSize: ut(2.5) }}>{mosque.name}</h1>
            {cfg?.display?.cityName !== false && mosque.city && <p style={fact}>{mosque.city}</p>}
          </div>
        </div>
        {cfg?.display?.temperature !== false && weather.temp !== null && (
          <div className="flex shrink-0 items-center font-semibold" style={{ gap: u(0.6), fontSize: ut(2.4) }}>
            <Lottie3DIcon name={getWeatherLottieIcon(weather.code, weather.isDay)} play="still" size={u(4.6)} />
            {weather.temp}°
          </div>
        )}
      </header>

      <section aria-label="Current time" className="relative z-10 text-center" style={{ padding: `0 ${u(3)}` }}>
        <div className="flex items-end justify-center font-semibold" style={{ gap: u(1) }}>
          <div style={{ fontSize: u(14), lineHeight: 0.9 }}>
            <Digits>{clockHM}</Digits>
          </div>
          <div className="flex flex-col text-left font-medium" style={{ gap: u(0.8), color: theme.textSecondary }}>
            {ampm && <span className="leading-none" style={{ fontSize: u(2.6) }}>{ampm}</span>}
            <span style={{ fontSize: u(4), lineHeight: 0.9 }}>
              <Digits>{secs}</Digits>
            </span>
          </div>
        </div>
        <p className="font-medium" style={{ fontSize: ut(1.9), marginTop: u(1) }}>{gregDate}</p>
        {cfg?.display?.hijriDate !== false && hijriEn && (
          <p style={{ fontSize: ut(1.7), color: theme.gold }}>
            {hijriEn} <span className="font-arabic">{hijriAr}</span>
          </p>
        )}
      </section>

      <MihrabArch
        palette={theme}
        className="z-10 mx-auto flex-1"
        style={{ width: `min(calc(100% - ${u(6)}), ${u(46)})`, minHeight: u(26), maxHeight: u(36) }}
      >
        <section
          aria-label="Next prayer"
          className="flex h-full flex-col items-center justify-center text-center"
          style={{ padding: `${u(3.4)} ${u(2.4)} ${u(0.8)}` }}
        >
          <Lottie3DIcon name={isDaytime ? "sun" : "crescent"} size={u(4.4)} />
          <p style={fact}>{nextPray?.isTomorrow ? "Next prayer, tomorrow" : "Next prayer"}</p>
          <p className="flex items-center font-semibold" style={{ fontSize: u(4.4), lineHeight: 1.3, gap: u(1.2) }}>
            <span>{nextPray?.label ?? "No timetable"}</span>
            <span className="font-arabic font-bold" style={{ color: theme.gold }}>{nextData?.arabic}</span>
          </p>
          <div className="flex items-start justify-center" style={{ gap: u(3.4), marginTop: u(0.8) }}>
            <div>
              <p className="font-medium" style={{ fontSize: ut(1.5), color: theme.gold }}>Adhan</p>
              <TimeText time={nextData?.adhan} is24h={is24h} className="font-semibold" style={{ fontSize: u(5) }} />
            </div>
            {iqamaEnabled && nextData?.hasIqamah && (
              <div>
                <p className="font-medium" style={{ fontSize: ut(1.5), color: theme.green }}>Iqamah</p>
                <TimeText time={nextData.iqamaTime} is24h={iqama24h} className="font-semibold" style={{ fontSize: u(5) }} />
              </div>
            )}
          </div>
          {nextPray && (
            <p className="flex items-baseline justify-center" style={{ gap: u(1), marginTop: u(1.1) }}>
              <span style={fact}>Adhan in</span>
              <span className="font-semibold leading-none" style={{ fontSize: u(4.6), color: theme.gold }}>
                <Digits>{countdown}</Digits>
              </span>
            </p>
          )}
        </section>
      </MihrabArch>

      <section
        aria-label="Today's prayer times"
        className="relative z-10 overflow-hidden"
        style={{ margin: `0 ${u(3)}`, border: hairline, borderRadius: u(1.6), background: theme.cardBg }}
      >
        <table className="w-full border-collapse">
          <thead>
            <tr style={{ fontSize: ut(1.4) }}>
              <th scope="col" className="text-left font-medium" style={{ padding: `${u(0.9)} ${u(1.8)}`, color: theme.textSecondary }}>Prayer</th>
              <th scope="col" className="text-right font-medium" style={{ color: theme.gold }}>Adhan</th>
              <th scope="col" className="text-right font-medium" style={{ padding: `0 ${u(1.8)}`, color: theme.green }}>Iqamah</th>
            </tr>
          </thead>
          <tbody>
            {shownPrayers.map((p) => {
              const isNext = nextPray?.key === p.key;
              const pSec = timeToSeconds(p.adhan);
              const passed = nowSec >= 0 && pSec >= 0 && pSec < nowSec && !isNext;
              return (
                <tr
                  key={p.key}
                  aria-current={isNext ? "true" : undefined}
                  className="font-semibold"
                  style={{
                    borderTop: hairline,
                    background: isNext ? theme.gold : undefined,
                    color: isNext ? (theme.isLight ? "#ffffff" : "#17130a") : undefined,
                    opacity: passed ? 0.72 : 1,
                  }}
                >
                  <th scope="row" className="text-left font-semibold" style={{ padding: `${u(0.6)} ${u(1.8)}`, fontSize: ut(2.1), lineHeight: 1.35 }}>
                    {p.label} <span className="font-arabic font-bold opacity-80" style={{ marginLeft: u(0.6) }}>{p.arabic}</span>
                  </th>
                  <td className="text-right" style={{ fontSize: `max(20px, ${u(2.9)})`, lineHeight: 1.2 }}>
                    <TimeText time={p.adhan} is24h={is24h} />
                  </td>
                  <td className="text-right" style={{ padding: `0 ${u(1.8)}`, fontSize: `max(20px, ${u(2.9)})`, lineHeight: 1.2, color: isNext ? undefined : theme.green }}>
                    {iqamaEnabled && p.hasIqamah ? <TimeText time={p.iqamaTime} is24h={iqama24h} /> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {today && (
        <dl className="relative z-10 flex justify-between" style={{ padding: `0 ${u(4.8)}`, gap: u(2) }}>
          {[
            { label: "Sunrise", time: today.shuruq },
            ...(cfg?.jumua?.enabled !== false ? [{ label: "Jumu'ah", time: jumuaTime }] : []),
          ].map((x) => (
            <div key={x.label} className="flex items-baseline" style={{ gap: u(1) }}>
              <dt style={fact}>{x.label}</dt>
              <dd className="font-semibold" style={{ fontSize: ut(2) }}>
                <TimeText time={x.time} is24h={is24h} />
              </dd>
            </div>
          ))}
          <div className="flex items-baseline" style={{ gap: u(1) }}>
            <dt style={fact}>Qibla</dt>
            <dd className="font-semibold" style={{ fontSize: ut(2) }}>{qiblaDeg}° {qiblaDir}</dd>
          </div>
        </dl>
      )}

      {cfg?.display?.footer !== false && (
        <footer
          className="relative z-10 mt-auto flex items-center"
          style={{ borderTop: hairline, background: theme.footerBg, gap: u(1.8), padding: `${u(0.9)} ${u(3)}` }}
        >
          {qrUrl && (
            <div className="shrink-0 rounded-lg bg-white" style={{ padding: u(0.4), width: `max(52px, ${u(5)})` }}>
              <QRCodeSVG value={qrUrl} bgColor="#ffffff" fgColor="#061611" level="M" className="h-auto w-full" />
            </div>
          )}
          <div className="min-w-0 flex-1 overflow-hidden">
            <p className="truncate" style={{ ...fact, color: theme.gold }}>
              {!sseLive ? "Offline, showing saved times" : firstEvent ? firstEvent.title : qrLabel}
              {sseLive && firstEvent?.location ? `, ${firstEvent.location}` : ""}
            </p>
            <div className="overflow-hidden font-medium" style={{ fontSize: ut(1.9) }}>
              <KioskTicker text={tickerText} limit={60} />
            </div>
          </div>
        </footer>
      )}

      <KioskShortcutsModal
        open={showShortcutsHelp}
        onClose={() => setShowShortcutsHelp(false)}
        surfaceLabel="Portrait display"
      />
    </div>
  );
}
