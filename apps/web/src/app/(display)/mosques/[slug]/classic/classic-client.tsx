"use client";

import { useState, useEffect, useCallback, useRef, useSyncExternalStore } from "react";
import { Maximize2, Minimize2, Palette, Tv } from "lucide-react";
import {
  applyAdhanOffset,
  applyHijriAdjust,
  calculateQiblaBearing,
  computeKioskPhase,
  computeLinearMediaShowcase,
  computeSacredTimes,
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
  type RawIqamahValue,
  type NextPrayer,
} from "@/lib/display-utils";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { getWeatherLottieIcon } from "@/lib/lottie-icons";
import { useKioskHardwareControls } from "@/lib/use-kiosk-hardware";
import { KioskControls, KioskFooter } from "@/components/display/kiosk-chrome";
import { Digits, TimeText } from "@/components/display/kiosk-primitives";
import { PrayerDarkOverlay } from "@/components/display/kiosk-overlays";
import {
  fmtTime,
  PRAYER_CFG,
  THEME_CYCLE_ORDER,
  THEME_PALETTES,
  u,
  ut,
  WALLPAPER_BG,
} from "@/components/display/kiosk-theme";
import { MediaAnnouncementOverlay } from "@/components/display/media-announcement-overlay";
import {
  KioskShortcutsModal,
  readKioskWidgetCache,
  writeKioskWidgetCache,
} from "@/components/display/kiosk-shortcuts-modal";

interface PrayerDay {
  year: number;
  month: number;
  day: number;
  fajr: string;
  shuruq: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

interface WidgetData {
  mosque: {
    id: string;
    slug: string;
    name: string;
    city?: string;
    latitude?: number;
    longitude?: number;
    timezone: string;
    logoUrl?: string | null;
    paymentUrl?: string | null;
    associationName?: string | null;
    config?: {
      regional?: { timeFormat?: string; tempUnit?: string; hijriAdjust?: number };
      offsets?: Record<string, number | undefined>;
      athan?: {
        source?: string;
        duration?: number;
        preAdhanMins?: number;
        fajrEnabled?: boolean;
        dhuhrEnabled?: boolean;
        asrEnabled?: boolean;
        maghribEnabled?: boolean;
        ishaEnabled?: boolean;
      };
      iqama?: Record<string, RawIqamahValue | string | number | boolean | undefined> & {
        enabled?: boolean;
        countdown?: boolean;
        displaySecs?: number;
        always24h?: boolean;
      };
      jumua?: { time1?: string; time2?: string; times?: string[]; enabled?: boolean };
      durations?: { fajr?: number; dhuhr?: number; asr?: number; maghrib?: number; isha?: number };
      eid?: { time1?: string; time2?: string; time3?: string; imsak?: number };
      display?: {
        wallpaper?: string;
        bgImageUrl?: string;
        bgColor?: string;
        theme?: string;
        cityName?: boolean;
        logo?: boolean;
        footer?: boolean;
        prayersOnScreen?: boolean;
        blackScreen?: boolean;
        hijriDate?: boolean;
        temperature?: boolean;
      };
      content?: {
        messages?: { content: string }[];
        announcementShowcase?: AnnouncementShowcaseConfig;
      };
    };
  };
  today: PrayerDay | null;
  tomorrow: PrayerDay | null;
  flashMessages?: { content: string }[];
  announcements?: MediaAnnouncementItem[];
}

interface MosqueData {
  id: string;
  slug?: string;
  name: string;
  city?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  status: string;
  logoUrl?: string;
  associationName?: string;
  paymentUrl?: string;
}

interface Props {
  mosque: MosqueData;
  widget: WidgetData | null;
}

const API = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";

const DEFAULT_QUOTE =
  "And establish prayer and give zakah and bow with those who bow. — Surah Al-Baqarah 2:43";

function validJumuaTime(t: string | undefined): string | undefined {
  if (!t?.trim()) return undefined;
  return timeToSeconds(t) > 0 ? t : undefined;
}

function resolveSafeBgUrl(raw?: string): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (/^https?:\/\//.test(trimmed)) return trimmed;
  if (/^\/images\/[a-zA-Z0-9._/-]+$/.test(trimmed)) return trimmed;
  return "";
}

function subscribeSecond(cb: () => void) {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
}
const getClientSec = () => Math.floor(Date.now() / 1000);
const getServerSec = () => 0;

export function ClassicDisplayClient({ mosque, widget: initial }: Props) {
  const [widget, setWidget] = useState<WidgetData | null>(() =>
    readKioskWidgetCache(mosque.id, initial)
  );
  const epochSec = useSyncExternalStore(subscribeSecond, getClientSec, getServerSec);
  const rawNow = epochSec > 0 ? new Date(epochSec * 1000) : null;
  const mosqueTz = widget?.mosque.timezone ?? mosque.timezone;
  const now = rawNow ? getZonedWallDate(rawNow, mosqueTz) : null;
  const displayUrl = epochSec > 0 ? window.location.href : "";

  const [temp, setTemp] = useState<number | null>(null);
  const [wCode, setWCode] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sseLive, setSseLive] = useState(false);
  const [themeOverride, setThemeOverride] = useState<string | null>(null);
  const [liveAlert, setLiveAlert] = useState<string | null>(null);
  const [forcedAnn, setForcedAnn] = useState<{
    announcementId?: string;
    startedAtEpoch: number;
    durationSec: number;
  } | null>(null);
  const [dismissedCycleSlot, setDismissedCycleSlot] = useState<string | null>(null);
  const alertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const tempUnit = widget?.mosque.config?.regional?.tempUnit === "F" ? "F" : "C";
  const lat = widget?.mosque.latitude ?? mosque.latitude;
  const lng = widget?.mosque.longitude ?? mosque.longitude;

  const fetchWeather = useCallback(async () => {
    const unit = tempUnit === "F" ? "fahrenheit" : "celsius";
    try {
      const r = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code&temperature_unit=${unit}`
      );
      const j = await r.json();
      if (j.current?.temperature_2m != null) setTemp(Math.round(j.current.temperature_2m));
      setWCode(j.current?.weather_code ?? null);
    } catch {
      // silent
    }
  }, [lat, lng, tempUnit]);

  useEffect(() => {
    const init = setTimeout(fetchWeather, 0);
    const id = setInterval(fetchWeather, 5 * 60 * 1000);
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

  // Live SSE + 60s poll + offline cache persistence
  useEffect(() => {
    if (initial) writeKioskWidgetCache(mosque.id, initial);
  }, [mosque.id, initial]);

  useEffect(() => {
    const refresh = async () => {
      try {
        const r = await fetch(`${API}/mosques/${mosque.id}/widget`);
        if (r.ok) {
          const next = (await r.json()).data as WidgetData;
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
          alertTimerRef.current = setTimeout(() => setLiveAlert(null), 20_000);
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
    const id = setInterval(refresh, 60 * 1000);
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
      // silent
    }
  };

  const { cursorHidden, showShortcutsHelp, setShowShortcutsHelp } = useKioskHardwareControls({
    onToggleFullscreen: toggleFullscreen,
    onCycleTheme: () => {
      const current = themeOverride ?? widget?.mosque.config?.display?.theme ?? "default";
      const idx = THEME_CYCLE_ORDER.indexOf(current as (typeof THEME_CYCLE_ORDER)[number]);
      setThemeOverride(THEME_CYCLE_ORDER[(idx + 1) % THEME_CYCLE_ORDER.length]);
    },
    onDismissOverlay: () => setForcedAnn(null),
  });

  const cfg = widget?.mosque.config;
  const offsets = cfg?.offsets ?? {};
  const rawToday = widget?.today ?? null;
  const today: PrayerDay | null = rawToday
    ? {
        ...rawToday,
        fajr: applyAdhanOffset(rawToday.fajr, offsets.fajr),
        shuruq: applyAdhanOffset(rawToday.shuruq, offsets.shuruq),
        dhuhr: applyAdhanOffset(rawToday.dhuhr, offsets.dhuhr),
        asr: applyAdhanOffset(rawToday.asr, offsets.asr),
        maghrib: applyAdhanOffset(rawToday.maghrib, offsets.maghrib),
        isha: applyAdhanOffset(rawToday.isha, offsets.isha),
      }
    : null;
  const adjustedTomorrowFajr = widget?.tomorrow?.fajr
    ? applyAdhanOffset(widget.tomorrow.fajr, offsets.fajr)
    : null;

  const iqamaCfg = cfg?.iqama ?? {};
  const iqamaEnabled = iqamaCfg.enabled !== false;
  const jumuaCfg = cfg?.jumua;
  const msgs = widget?.flashMessages ?? cfg?.content?.messages ?? [];

  const is24h = cfg?.regional?.timeFormat === "24";
  const iqama24h = Boolean(iqamaCfg.always24h) || is24h;
  const hijriAdjustDays = cfg?.regional?.hijriAdjust ?? 0;

  const dispCfg = cfg?.display;
  const activeKey = themeOverride ?? dispCfg?.theme ?? "default";
  const activeTheme = THEME_PALETTES[activeKey] ?? THEME_PALETTES.default;
  const safeBgImageUrl = resolveSafeBgUrl(dispCfg?.bgImageUrl);

  const containerBg: React.CSSProperties =
    safeBgImageUrl && !activeTheme.isLight
      ? {
          backgroundImage: `linear-gradient(rgba(4,10,8,0.72), rgba(4,10,8,0.84)), url(${safeBgImageUrl})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          color: activeTheme.textPrimary,
        }
      : safeBgImageUrl && activeTheme.isLight
        ? {
            backgroundImage: `linear-gradient(rgba(250,247,240,0.84), rgba(244,238,225,0.90)), url(${safeBgImageUrl})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            color: activeTheme.textPrimary,
          }
        : dispCfg?.bgColor && !themeOverride
          ? { background: dispCfg.bgColor, color: activeTheme.textPrimary }
          : {
              background:
                themeOverride || activeKey !== "default"
                  ? activeTheme.bg
                  : WALLPAPER_BG[dispCfg?.wallpaper ?? "void"] ?? activeTheme.bg,
              color: activeTheme.textPrimary,
            };

  const showCityName = dispCfg?.cityName !== false;
  const showLogo = dispCfg?.logo !== false;
  const showFooter = dispCfg?.footer !== false;
  const showPrayerBar = dispCfg?.prayersOnScreen !== false;
  const showHijriDate = dispCfg?.hijriDate !== false;
  const showTemperature = dispCfg?.temperature !== false;

  let clockHM = "--:--",
    ampm = "",
    secs = "--",
    hijriEn = "",
    hijriAr = "",
    gregDate = "";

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
    const hijriNow = applyHijriAdjust(now, hijriAdjustDays);
    try {
      hijriEn = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
        .format(hijriNow)
        .replace(" AH", "");
      hijriAr = new Intl.DateTimeFormat("ar-u-ca-islamic-umalqura", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(hijriNow);
    } catch {
      // silent
    }
  }

  const prayers = today
    ? PRAYER_CFG.map((pc) => {
        const adhan = today[pc.key as keyof PrayerDay] as string;
        const { iqamaTime, hasIqamah } = resolveIqamahDetail(
          adhan,
          iqamaEnabled,
          iqamaCfg[pc.key] as RawIqamahValue
        );
        return {
          ...pc,
          adhan,
          iqamaTime,
          hasIqamah,
        };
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
          blackScreenEnabled: dispCfg?.blackScreen !== false,
          prayerDurations: cfg?.durations,
        })
      : { mode: "NORMAL" as const };

  const tomorrowFajr = adjustedTomorrowFajr ? { fajr: adjustedTomorrowFajr } : null;
  const nextPray: NextPrayer | null =
    today && now
      ? getNextPrayer(
          prayers.map((p) => ({ key: p.key, label: p.label, adhan: p.adhan })),
          now,
          tomorrowFajr
        )
      : null;
  const shownPrayers = rollFajrToTomorrow(
    prayers,
    nextPray,
    adjustedTomorrowFajr,
    iqamaEnabled,
    iqamaCfg.fajr as RawIqamahValue
  );
  const nextData = shownPrayers.find((p) => p.key === nextPray?.key);
  const countdown = nextPray ? formatCountdown(nextPray.secondsUntil) : "00:00:00";
  const customImsak = typeof cfg?.eid?.imsak === "number" && cfg.eid.imsak > 0 ? cfg.eid.imsak : 10;
  const sacred = today ? computeSacredTimes(today, adjustedTomorrowFajr, customImsak) : null;
  const qiblaDeg = calculateQiblaBearing(lat, lng);
  const qiblaDir = formatCompassDirection(qiblaDeg);
  const nowSec = now ? now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() : -1;
  const isDaytimeClassic =
    nowSec >= 0 && today?.shuruq && today?.maghrib
      ? nowSec >= timeToSeconds(today.shuruq) && nowSec <= timeToSeconds(today.maghrib)
      : true;

  const isRamadan = (() => {
    if (!now) return false;
    try {
      return (
        parseInt(
          new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { month: "numeric" }).format(now),
          10
        ) === 9
      );
    } catch {
      return false;
    }
  })();

  const cityLabel =
    (widget?.mosque.city ?? mosque.city) ??
    mosqueTz?.split("/")[1]?.replace(/_/g, " ") ??
    "";
  const logoUrl = widget?.mosque.logoUrl ?? mosque.logoUrl;
  const paymentUrl = widget?.mosque.paymentUrl ?? mosque.paymentUrl;
  const tickerText =
    msgs.length > 0 ? msgs.map((m) => m.content).join("   ✦   ") : DEFAULT_QUOTE;
  const slug = mosque.slug ?? widget?.mosque.slug;
  const mobileUrl =
    epochSec > 0 && slug ? `${window.location.origin}/mosques/${slug}/mobile` : displayUrl;
  const qrTargetUrl = paymentUrl?.trim() ? paymentUrl : mobileUrl;

  if (phaseState.mode === "PRAYER_DARK" && dispCfg?.blackScreen !== false) {
    return <PrayerDarkOverlay prayer={phaseState.prayer} />;
  }

  // Linear Photo/Video/Text Announcement Showcase on Classic Board
  const classicAnnouncements = widget?.announcements ?? [];
  const classicShowcaseCfg: Required<AnnouncementShowcaseConfig> = {
    ...DEFAULT_SHOWCASE_CONFIG,
    ...(cfg?.content?.announcementShowcase ?? {}),
  };
  const classicShowcase = computeLinearMediaShowcase(
    classicAnnouncements,
    epochSec,
    classicShowcaseCfg,
    nextPray?.secondsUntil
  );
  const classicNextAdhan = nextData?.adhan
    ? `${fmtTime(nextData.adhan, is24h).hm}${fmtTime(nextData.adhan, is24h).ampm ? ` ${fmtTime(nextData.adhan, is24h).ampm}` : ""}`
    : undefined;

  const forcedClassicItem =
    forcedAnn && classicAnnouncements.length > 0
      ? (forcedAnn.announcementId
          ? classicAnnouncements.find((a) => a.id === forcedAnn.announcementId)
          : classicAnnouncements[0]) ?? null
      : null;
  const forcedClassicDur =
    forcedClassicItem?.durationSec ?? forcedAnn?.durationSec ?? classicShowcaseCfg.defaultDurationSec;
  const forcedClassicRem = forcedAnn ? forcedAnn.startedAtEpoch + forcedClassicDur - epochSec : 0;

  if (forcedClassicItem && forcedClassicRem > 0 && phaseState.mode === "NORMAL") {
    const idx = Math.max(0, classicAnnouncements.findIndex((a) => a.id === forcedClassicItem.id));
    return (
      <MediaAnnouncementOverlay
        item={forcedClassicItem}
        mosqueName={mosque.name}
        logoUrl={logoUrl}
        slideIndex={idx}
        totalSlides={classicAnnouncements.length}
        secondsRemaining={forcedClassicRem}
        durationSec={forcedClassicDur}
        intervalGapSec={classicShowcaseCfg.intervalGapSec}
        showPrayerMiniBar={classicShowcaseCfg.showPrayerMiniBar}
        showProgressBar={classicShowcaseCfg.showProgressBar}
        allowVideoSound={classicShowcaseCfg.allowVideoSound}
        defaultLayout={classicShowcaseCfg.defaultLayout}
        isLight={activeTheme.isLight}
        clockHM={clockHM}
        clockSecs={secs}
        clockAmPm={ampm}
        nextPrayerLabel={nextPray?.label?.toUpperCase()}
        nextPrayerAdhan={classicNextAdhan}
        nextPrayerCountdown={countdown}
        onDismiss={() => setForcedAnn(null)}
      />
    );
  }

  const classicSlotKey =
    classicShowcase.active && classicShowcase.cycleSeconds > 0
      ? `${Math.floor(epochSec / classicShowcase.cycleSeconds)}-${classicShowcase.activeIndex}`
      : null;

  if (
    classicShowcase.active &&
    phaseState.mode === "NORMAL" &&
    classicSlotKey !== dismissedCycleSlot
  ) {
    return (
      <MediaAnnouncementOverlay
        item={classicShowcase.active}
        mosqueName={mosque.name}
        logoUrl={logoUrl}
        slideIndex={classicShowcase.activeIndex}
        totalSlides={classicShowcase.totalItems}
        secondsRemaining={classicShowcase.secondsRemaining}
        durationSec={classicShowcase.durationSec}
        intervalGapSec={classicShowcaseCfg.intervalGapSec}
        showPrayerMiniBar={classicShowcaseCfg.showPrayerMiniBar}
        showProgressBar={classicShowcaseCfg.showProgressBar}
        allowVideoSound={classicShowcaseCfg.allowVideoSound}
        defaultLayout={classicShowcaseCfg.defaultLayout}
        isLight={activeTheme.isLight}
        clockHM={clockHM}
        clockSecs={secs}
        clockAmPm={ampm}
        nextPrayerLabel={nextPray?.label?.toUpperCase()}
        nextPrayerAdhan={classicNextAdhan}
        nextPrayerCountdown={countdown}
        onDismiss={() => setDismissedCycleSlot(classicSlotKey)}
      />
    );
  }

  const palette = activeTheme;
  const hairline = `1px solid ${palette.border}`;
  const fact = { fontSize: ut(1.35), color: palette.textSecondary };
  const jumuaTimes =
    jumuaCfg?.enabled === false
      ? []
      : [...(jumuaCfg?.times ?? []), jumuaCfg?.time1, jumuaCfg?.time2]
          .map(validJumuaTime)
          .filter((t, i, all): t is string => Boolean(t) && all.indexOf(t) === i);
  const extras = today
    ? [
        ...(isRamadan && sacred ? [{ label: "Imsak", times: [sacred.imsak] }] : []),
        { label: "Sunrise", times: [today.shuruq] },
        ...(sacred ? [{ label: "Duha", times: [sacred.ishraq] }, { label: "Last third", times: [sacred.lastThirdNight] }] : []),
        ...(jumuaCfg?.enabled !== false ? [{ label: "Jumu'ah", times: jumuaTimes.length ? jumuaTimes : [today.dhuhr] }] : []),
      ]
    : [];

  return (
    <div
      style={containerBg}
      className={`kiosk-root relative flex min-h-full w-full select-none flex-col overflow-y-auto h-screen lg:overflow-hidden ${
        cursorHidden ? "cursor-none" : ""
      }`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          palette.isLight ? "geometric-pattern opacity-50" : "geometric-pattern-dark opacity-60"
        }`}
      />
      <KioskControls
        hidden={cursorHidden}
        items={[
          {
            label: "Change theme",
            icon: <Palette />,
            onClick: () => {
              const idx = THEME_CYCLE_ORDER.indexOf(activeKey as (typeof THEME_CYCLE_ORDER)[number]);
              setThemeOverride(THEME_CYCLE_ORDER[(idx + 1) % THEME_CYCLE_ORDER.length]);
            },
          },
          ...(slug ? [{ label: "Main display", icon: <Tv />, href: `/mosques/${slug}` }] : []),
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
          style={{ background: "#f6c24b", padding: `${u(1)} ${u(2.4)}`, fontSize: ut(1.8) }}
        >
          {liveAlert}
        </div>
      )}

      <header
        className="relative z-10 flex shrink-0 flex-wrap items-center justify-between"
        style={{ padding: `${u(1.5)} ${u(2.4)} 0`, gap: `${u(1)} ${u(2)}` }}
      >
        <div className="flex min-w-0 items-center" style={{ gap: u(1.1) }}>
          {showLogo &&
            (logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="" className="shrink-0 rounded-xl object-contain" style={{ width: u(4.2), height: u(4.2) }} />
            ) : (
              <Lottie3DIcon name="mosque" play="still" size={u(5)} />
            ))}
          <div className="min-w-0">
            <h1 className="truncate font-semibold leading-tight" style={{ fontSize: ut(2.3) }}>{mosque.name}</h1>
            {showCityName && cityLabel && <p style={fact}>{cityLabel}</p>}
          </div>
        </div>
        <div className="flex items-center" style={{ gap: u(2.4) }}>
          <div className="lg:text-right">
            <p className="font-medium leading-tight" style={{ fontSize: ut(1.6) }}>{gregDate}</p>
            {showHijriDate && hijriEn && (
              <p style={{ ...fact, color: palette.gold }}>
                {hijriEn} <span className="font-arabic">{hijriAr}</span>
              </p>
            )}
          </div>
          {showTemperature && temp !== null && (
            <div className="flex items-center font-semibold" style={{ gap: u(0.6), fontSize: ut(1.9) }}>
              <Lottie3DIcon name={getWeatherLottieIcon(wCode, isDaytimeClassic)} play="still" size={u(4)} />
              {temp}°{tempUnit}
            </div>
          )}
        </div>
      </header>

      <main
        className={`relative z-10 grid min-h-0 flex-1 grid-cols-1 ${showPrayerBar ? "lg:grid-cols-[1.2fr_1fr]" : ""}`}
        style={{ padding: `${u(1.6)} ${u(2.4)}`, gap: u(3) }}
      >
        {showPrayerBar && (
          <section
            aria-label="Today's prayer times"
            className="order-2 min-h-0 overflow-hidden lg:order-1"
            style={{ border: hairline, borderRadius: u(1.4), background: palette.cardBg }}
          >
            <table className="h-full w-full border-collapse">
              <thead>
                <tr style={{ fontSize: ut(1.45) }}>
                  <th scope="col" className="text-left font-medium" style={{ padding: `${u(0.7)} ${u(1.8)}`, color: palette.textSecondary }}>Prayer</th>
                  <th scope="col" className="text-right font-medium" style={{ color: palette.gold }}>Adhan</th>
                  {iqamaEnabled && (
                    <th scope="col" className="text-right font-medium" style={{ padding: `0 ${u(1.8)}`, color: palette.green }}>Iqamah</th>
                  )}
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
                        background: isNext ? palette.gold : undefined,
                        color: isNext ? (palette.isLight ? "#ffffff" : "#17130a") : undefined,
                        opacity: passed ? 0.72 : 1,
                      }}
                    >
                      <th scope="row" className="text-left font-semibold leading-tight" style={{ padding: `${u(0.6)} ${u(1.8)}`, fontSize: ut(2.4) }}>
                        {p.label}
                        <span className="font-arabic block font-bold opacity-80 sm:inline" style={{ marginLeft: u(0.9), fontSize: "0.85em" }}>
                          {p.arabic}
                        </span>
                      </th>
                      <td className="text-right" style={{ fontSize: `max(22px, ${u(3.7)})` }}>
                        <TimeText time={p.adhan} is24h={is24h} />
                      </td>
                      {iqamaEnabled && (
                        <td className="text-right" style={{ padding: `0 ${u(1.8)}`, fontSize: `max(22px, ${u(3.7)})`, color: isNext ? undefined : palette.green }}>
                          {p.hasIqamah ? <TimeText time={p.iqamaTime} is24h={iqama24h} /> : null}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        )}

        <section aria-label="Current time and next prayer" className="order-1 flex min-h-0 min-w-0 flex-col items-center justify-between text-center lg:order-2" style={{ gap: u(1.6) }}>
          <div className="flex flex-1 items-center font-semibold">
            <div className="flex items-end" style={{ gap: u(0.8) }}>
              <div style={{ fontSize: u(12), lineHeight: 0.84 }}>
                <Digits>{clockHM}</Digits>
              </div>
              <div className="flex flex-col text-left font-medium" style={{ gap: u(0.7), color: palette.textSecondary }}>
                {ampm && <span className="leading-none" style={{ fontSize: u(2.1) }}>{ampm}</span>}
                <span style={{ fontSize: u(3.2), lineHeight: 0.84 }}>
                  <Digits>{secs}</Digits>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center" style={{ gap: u(2) }}>
            <Lottie3DIcon name={isDaytimeClassic ? "sun" : "crescent"} size={u(7)} />
            <div className="text-left">
              <p style={{ ...fact, fontSize: ut(1.6) }}>
                {nextPray ? `${nextPray.label} adhan in` : "No timetable for today"}
              </p>
              {nextPray && (
                <p className="font-semibold leading-none" style={{ fontSize: u(6.6), color: palette.gold }}>
                  <Digits>{countdown}</Digits>
                </p>
              )}
            </div>
          </div>

          <dl className="flex w-full flex-wrap justify-between text-left" style={{ borderTop: hairline, paddingTop: u(1.3), gap: u(1.4) }}>
            {extras.map((x) => (
              <div key={x.label}>
                <dt style={fact}>{x.label}</dt>
                <dd className="flex font-semibold" style={{ fontSize: ut(1.9), gap: u(1) }}>
                  {x.times.map((t) => (
                    <TimeText key={t} time={t} is24h={is24h} />
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      {showFooter && (
        <KioskFooter
          palette={palette}
          qrUrl={qrTargetUrl}
          qrLabel={paymentUrl?.trim() ? "Scan to donate" : "Times on your phone"}
          text={tickerText}
          end={sseLive ? `Qibla ${qiblaDeg}° ${qiblaDir}` : "Offline, showing saved times"}
        />
      )}

      <KioskShortcutsModal
        open={showShortcutsHelp}
        onClose={() => setShowShortcutsHelp(false)}
        surfaceLabel="Classic display"
      />
    </div>
  );
}
