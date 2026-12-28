"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  Calendar,
  CheckCircle2,
  MapPin,
  Maximize2,
  Megaphone,
  Minimize2,
  Moon,
  Palette,
  Sparkles,
  Sun,
  Sunrise,
  Tv,
  Wifi,
  WifiOff,
} from "lucide-react";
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
import { getWeatherLottieIcon } from "@/lib/lottie-3d-data";
import { useKioskHardwareControls } from "@/lib/use-kiosk-hardware";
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
const CLOCK = "var(--font-bebas), 'Bebas Neue', Impact, sans-serif";
const MONO = "var(--font-orbitron), 'Courier New', monospace";

const PRAYER_CFG = [
  { key: "fajr", label: "FAJR", arabic: "الفجر", isDark: true, color: "#818cf8" },
  { key: "dhuhr", label: "DHUHR", arabic: "الظهر", isDark: false, color: "#f59e0b" },
  { key: "asr", label: "ASR", arabic: "العصر", isDark: false, color: "#fb923c" },
  { key: "maghrib", label: "MAGHRIB", arabic: "المغرب", isDark: false, color: "#10b981" },
  { key: "isha", label: "ISHA", arabic: "العشاء", isDark: true, color: "#a78bfa" },
] as const;

const PORTRAIT_THEMES: Record<
  string,
  {
    isLight: boolean;
    bg: string;
    card: string;
    sub: string;
    border: string;
    gold: string;
    green: string;
    text: string;
    muted: string;
  }
> = {
  default: {
    isLight: false,
    bg: "radial-gradient(ellipse at 50% 0%, #0d3627 0%, #05110d 58%, #020605 100%)",
    card: "rgba(7, 23, 17, 0.84)",
    sub: "rgba(255, 255, 255, 0.05)",
    border: "rgba(226, 188, 103, 0.26)",
    gold: "#e6c16a",
    green: "#34d399",
    text: "#f7f3ea",
    muted: "rgba(247, 243, 234, 0.62)",
  },
  green: {
    isLight: false,
    bg: "radial-gradient(ellipse at 50% 0%, #0b4d34 0%, #041e14 60%, #020b07 100%)",
    card: "rgba(6, 28, 20, 0.84)",
    sub: "rgba(255, 255, 255, 0.05)",
    border: "rgba(52, 211, 153, 0.28)",
    gold: "#ebd07e",
    green: "#34d399",
    text: "#f6f3eb",
    muted: "rgba(246, 243, 235, 0.64)",
  },
  blue: {
    isLight: false,
    bg: "radial-gradient(ellipse at 50% 0%, #12376e 0%, #07142b 60%, #030915 100%)",
    card: "rgba(8, 21, 44, 0.85)",
    sub: "rgba(255, 255, 255, 0.05)",
    border: "rgba(96, 165, 250, 0.26)",
    gold: "#eab95e",
    green: "#38bdf8",
    text: "#f4f7fb",
    muted: "rgba(244, 247, 251, 0.62)",
  },
  gold: {
    isLight: false,
    bg: "radial-gradient(ellipse at 50% 0%, #452b09 0%, #170e04 60%, #090602 100%)",
    card: "rgba(24, 16, 7, 0.86)",
    sub: "rgba(255, 235, 190, 0.06)",
    border: "rgba(242, 201, 107, 0.30)",
    gold: "#f2c96b",
    green: "#34d399",
    text: "#fbf6eb",
    muted: "rgba(251, 246, 235, 0.64)",
  },
  light: {
    isLight: true,
    bg: "radial-gradient(ellipse at 50% 0%, #ffffff 0%, #f5efe2 58%, #e6dcc8 100%)",
    card: "rgba(255, 253, 248, 0.90)",
    sub: "rgba(11, 93, 67, 0.06)",
    border: "rgba(168, 121, 32, 0.28)",
    gold: "#a87920",
    green: "#0b6e4f",
    text: "#10211a",
    muted: "#586c63",
  },
};

const THEME_KEYS = ["default", "green", "blue", "gold", "light"] as const;

function subscribeSecond(cb: () => void) {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
}
const getClientSec = () => Math.floor(Date.now() / 1000);
const getServerSec = () => 0;

function fmtTime(time: string | undefined, is24h: boolean): { hm: string; ampm: string } {
  if (!time?.includes(":")) return { hm: "--:--", ampm: "" };
  const [h, m] = time.split(":").map(Number);
  if (isNaN(h) || isNaN(m)) return { hm: "--:--", ampm: "" };
  if (is24h) return { hm: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`, ampm: "" };
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return { hm: `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")}`, ampm: h >= 12 ? "PM" : "AM" };
}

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
  const [cH, cM, cS] = countdown.split(":");

  let clockHM = "--:--",
    ampm = "",
    secs = "--",
    dayLabel = "",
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
    dayLabel = now.toLocaleDateString("en-US", { weekday: "long" }).toUpperCase();
    gregDate = now
      .toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
      .toUpperCase();
    const hDate = applyHijriAdjust(now, hijriAdjust);
    try {
      hijriEn = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
        .format(hDate)
        .replace(" AH", "")
        .toUpperCase();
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
  const theme = PORTRAIT_THEMES[themeKey] ?? PORTRAIT_THEMES.default;
  const panelClass = theme.isLight ? "kiosk-panel-light" : "kiosk-panel";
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
  const qrLabel = paymentUrl?.trim() ? "SCAN TO DONATE" : "MOBILE GUIDE";

  // Black Screen During Prayer
  if (phaseState.mode === "PRAYER_DARK" && cfg?.display?.blackScreen !== false) {
    return (
      <div className="fixed inset-0 z-[200] bg-[#010202] flex flex-col items-center justify-center gap-5 text-center px-8 text-white">
        <div className="opacity-20">
          <Lottie3DIcon name="mosque" size={130} pedestal={false} />
        </div>
        {phaseState.prayer && (
          <div className="text-4xl font-black tracking-[0.22em] text-white/35 uppercase" style={{ fontFamily: MONO }}>
            {phaseState.prayer.label}
          </div>
        )}
        <p className="text-sm font-bold tracking-[0.35em] text-amber-400/45 uppercase">
          Congregational Prayer In Progress
        </p>
      </div>
    );
  }

  // Silence Phone Overlay at Iqamah
  if (phaseState.mode === "SILENCE") {
    return (
      <div className="fixed inset-0 z-[200] bg-[#020403] flex flex-col items-center justify-center gap-6 text-center px-6 text-white">
        <Lottie3DIcon name="silence-phone" size={132} pedestal={false} />
        <h1 className="text-3xl sm:text-4xl font-black tracking-wider uppercase">
          Please Silence Your Phone
        </h1>
        {phaseState.prayer && (
          <p className="text-base font-bold tracking-[0.24em] text-amber-300 uppercase">
            {phaseState.prayer.label} Congregation Beginning
          </p>
        )}
      </div>
    );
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

  return (
    <div
      style={{ background: theme.bg, color: theme.text }}
      className={`relative h-screen w-full flex flex-col justify-between overflow-hidden select-none p-3 sm:p-4 gap-2.5 ${
        cursorHidden ? "cursor-none" : ""
      }`}
    >
      <div
        className={`absolute inset-0 pointer-events-none ${
          theme.isLight ? "geometric-pattern opacity-40" : "geometric-pattern-dark opacity-50"
        }`}
      />

      {liveAlert && (
        <div className="relative z-30 rounded-2xl bg-amber-400 text-[#07130e] px-4 py-2.5 flex items-center justify-center gap-2 text-xs sm:text-sm font-black shadow-xl shrink-0">
          <Megaphone className="h-4 w-4 shrink-0" />
          <span className="truncate">{liveAlert}</span>
        </div>
      )}

      {/* 1. TOP SANCTUARY TELEMETRY HEADER */}
      <header
        className={`relative z-10 rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0 ${panelClass}`}
        style={{ background: theme.card, borderColor: theme.border }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={mosque.name}
              className="h-10 w-10 rounded-xl object-contain bg-white/10 p-1 border border-white/15 shrink-0"
            />
          ) : (
            <Lottie3DIcon name="mosque" size={40} pedestal={false} />
          )}
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-black tracking-wide truncate">
              {mosque.name.toUpperCase()}
            </h1>
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider" style={{ color: theme.muted }}>
              {sseLive ? (
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <Wifi className="h-2.5 w-2.5" /> Live
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-400">
                  <WifiOff className="h-2.5 w-2.5" /> Sync
                </span>
              )}
              <span>· Qibla {qiblaDeg}° {qiblaDir}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {cfg?.display?.temperature !== false && (
            <div
              className="flex items-center gap-1 rounded-xl border px-2 py-1"
              style={{ borderColor: theme.border, background: theme.sub }}
            >
              <Lottie3DIcon
                name={getWeatherLottieIcon(weather.code, weather.isDay)}
                size={28}
                pedestal={false}
              />
              <span className="text-base leading-none font-bold" style={{ fontFamily: CLOCK, color: theme.gold }}>
                {weather.temp !== null ? `${weather.temp}°` : "--°"}
              </span>
            </div>
          )}

          <div className="flex items-center gap-1 opacity-50 hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={() => {
                const idx = THEME_KEYS.indexOf(themeKey as (typeof THEME_KEYS)[number]);
                setThemeOverride(THEME_KEYS[(idx + 1) % THEME_KEYS.length]);
              }}
              title="Cycle Theme"
              className="flex h-7 w-7 items-center justify-center rounded-lg border cursor-pointer"
              style={{ borderColor: theme.border, background: theme.sub }}
            >
              <Palette className="h-3.5 w-3.5" style={{ color: theme.gold }} />
            </button>
            {slug && (
              <Link
                href={`/mosques/${slug}`}
                title="Switch to 16:9 Landscape Kiosk"
                className="flex h-7 w-7 items-center justify-center rounded-lg border"
                style={{ borderColor: theme.border, background: theme.sub }}
              >
                <Tv className="h-3.5 w-3.5" />
              </Link>
            )}
            <button
              type="button"
              onClick={toggleFullscreen}
              title="Toggle Fullscreen"
              className="flex h-7 w-7 items-center justify-center rounded-lg border cursor-pointer"
              style={{ borderColor: theme.border, background: theme.sub }}
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </header>

      {/* 2. COLOSSAL VERTICAL LIVE CLOCK & HIJRI CALENDAR */}
      <section
        className={`relative z-10 rounded-3xl border px-4 py-3 text-center shrink-0 ${panelClass}`}
        style={{ background: theme.card, borderColor: theme.border }}
      >
        <div className="flex items-center justify-between text-[11px] font-bold px-1">
          <span style={{ color: theme.gold }}>
            {dayLabel} · <span style={{ color: theme.muted }}>{gregDate}</span>
          </span>
          <Lottie3DIcon name={isDaytime ? "sun" : "crescent"} size={32} pedestal={false} />
        </div>

        <div className="flex items-end justify-center gap-1.5 my-0.5">
          <span
            className="leading-[0.84] tabular-nums kiosk-hero-clock-shadow"
            style={{ fontFamily: CLOCK, fontSize: "clamp(64px, 13vh, 136px)" }}
          >
            {clockHM}
          </span>
          <div className="flex flex-col items-start pb-1.5 gap-0.5">
            <span
              className="leading-none tabular-nums"
              style={{ fontFamily: CLOCK, color: theme.green, fontSize: "clamp(24px, 4.2vh, 44px)" }}
            >
              :{secs}
            </span>
            {ampm && (
              <span
                className="rounded px-1.5 py-0.5 text-[10px] font-black"
                style={{ background: `${theme.green}22`, color: theme.green }}
              >
                {ampm}
              </span>
            )}
          </div>
        </div>

        {cfg?.display?.hijriDate !== false && (
          <div className="text-xs font-bold truncate" style={{ color: theme.muted }}>
            {hijriEn}
            {hijriAr && (
              <span className="font-arabic text-sm font-bold ml-2" style={{ color: theme.gold }}>
                · {hijriAr}
              </span>
            )}
          </div>
        )}
      </section>

      {/* 3. NEXT CONGREGATION VAULT & GIANT COUNTDOWN */}
      <section
        className={`relative z-10 rounded-3xl border px-4 py-3 space-y-2 shrink-0 ${panelClass}`}
        style={{
          background: theme.card,
          borderColor: `${nextData?.color ?? theme.gold}88`,
        }}
      >
        <div className="flex items-center justify-between">
          <div>
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[9px] font-black tracking-[0.2em] uppercase text-[#05120d]"
              style={{ background: `linear-gradient(90deg, ${theme.gold}, #f7e4ab)` }}
            >
              <Sparkles className="h-3 w-3" /> NEXT CONGREGATION
            </span>
            <div className="flex items-baseline gap-2.5 mt-1">
              <span
                className="font-black leading-none"
                style={{ fontFamily: MONO, fontSize: "clamp(24px, 3.8vh, 42px)" }}
              >
                {nextPray ? nextPray.label.toUpperCase() : "——"}
              </span>
              {nextData?.arabic && (
                <span
                  className="font-arabic font-bold leading-none"
                  style={{ color: nextData.color, fontSize: "clamp(20px, 3.2vh, 36px)" }}
                >
                  {nextData.arabic}
                </span>
              )}
            </div>
          </div>
          <Lottie3DIcon name="clock" size={46} />
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl border py-1.5 px-2" style={{ borderColor: theme.border, background: theme.sub }}>
            <div className="text-[9px] font-black tracking-[0.2em]" style={{ color: theme.gold }}>
              ADHAN
            </div>
            <div
              className="leading-none tabular-nums mt-0.5"
              style={{ fontFamily: CLOCK, color: theme.gold, fontSize: "clamp(28px, 4.4vh, 48px)" }}
            >
              {fmtTime(nextData?.adhan, is24h).hm}
            </div>
          </div>

          <div className="rounded-2xl border py-1.5 px-2" style={{ borderColor: theme.border, background: theme.sub }}>
            <div className="text-[9px] font-black tracking-[0.2em]" style={{ color: theme.green }}>
              IQAMAH
            </div>
            <div
              className="leading-none tabular-nums mt-0.5"
              style={{ fontFamily: CLOCK, color: theme.green, fontSize: "clamp(28px, 4.4vh, 48px)" }}
            >
              {iqamaEnabled && nextData?.hasIqamah ? fmtTime(nextData.iqamaTime, iqama24h).hm : "——"}
            </div>
          </div>

          <div className="rounded-2xl border py-1.5 px-2" style={{ borderColor: theme.border, background: theme.sub }}>
            <div className="text-[9px] font-black tracking-[0.2em] text-rose-400">
              IN
            </div>
            <div
              className="leading-none tabular-nums mt-0.5 text-rose-400"
              style={{ fontFamily: CLOCK, fontSize: "clamp(24px, 3.8vh, 42px)" }}
            >
              {cH}:{cM}:{cS}
            </div>
          </div>
        </div>
      </section>

      {/* 4. FULL 5-PRAYER VERTICAL HOROLOGY STACK + SHURUQ & JUMU'AH */}
      <section
        className={`relative z-10 flex-1 min-h-0 rounded-3xl border px-3.5 py-2.5 flex flex-col justify-between overflow-hidden ${panelClass}`}
        style={{ background: theme.card, borderColor: theme.border }}
      >
        <div className="grid grid-cols-12 px-2 pb-1 text-[10px] font-black tracking-[0.22em] uppercase border-b" style={{ borderColor: theme.border, color: theme.muted }}>
          <span className="col-span-5">PRAYER</span>
          <span className="col-span-4 text-right" style={{ color: theme.gold }}>ADHAN</span>
          <span className="col-span-3 text-right" style={{ color: theme.green }}>IQAMAH</span>
        </div>

        <div className="flex-1 flex flex-col justify-evenly divide-y" style={{ borderColor: theme.border }}>
          {shownPrayers.map((p) => {
            const isNext = nextPray?.key === p.key;
            const pSec = timeToSeconds(p.adhan);
            const passed = nowSec >= 0 && pSec >= 0 && pSec < nowSec && !isNext;
            const af = fmtTime(p.adhan, is24h);
            const qf = fmtTime(p.iqamaTime, iqama24h);
            return (
              <div
                key={p.key}
                className="grid grid-cols-12 items-center px-2.5 py-1 rounded-xl transition-all"
                style={{
                  opacity: passed ? 0.65 : 1,
                  background: isNext ? `${p.color}22` : "transparent",
                }}
              >
                <div className="col-span-5 flex items-center gap-1.5 min-w-0">
                  {isNext ? (
                    <Lottie3DIcon name={p.isDark ? "crescent" : "sun"} size={24} pedestal={false} />
                  ) : p.isDark ? (
                    <Moon className="h-3.5 w-3.5 shrink-0" style={{ color: p.color }} />
                  ) : (
                    <Sun className="h-3.5 w-3.5 shrink-0" style={{ color: p.color }} />
                  )}
                  <span className="font-black text-xs sm:text-sm tracking-wider truncate">
                    {p.label}
                  </span>
                  <span className="font-arabic text-xs opacity-75 hidden sm:inline">{p.arabic}</span>
                  {passed && <CheckCircle2 className="h-3 w-3 text-emerald-400 shrink-0" />}
                </div>
                <div
                  className="col-span-4 text-right leading-none tabular-nums"
                  style={{ fontFamily: CLOCK, color: theme.gold, fontSize: "clamp(22px, 3.6vh, 38px)" }}
                >
                  {af.hm}
                  {af.ampm && <span className="text-[9px] font-sans ml-0.5 opacity-75">{af.ampm}</span>}
                </div>
                <div
                  className="col-span-3 text-right leading-none tabular-nums"
                  style={{ fontFamily: CLOCK, color: theme.green, fontSize: "clamp(22px, 3.6vh, 38px)" }}
                >
                  {iqamaEnabled && p.hasIqamah ? qf.hm : "——"}
                </div>
              </div>
            );
          })}
        </div>

        {/* Shuruq & Jumu'ah Strip */}
        {today && (
          <div className="grid grid-cols-2 gap-2 pt-1.5 border-t" style={{ borderColor: theme.border }}>
            <div className="rounded-xl border px-2.5 py-1 flex items-center justify-between" style={{ borderColor: theme.border, background: theme.sub }}>
              <span className="inline-flex items-center gap-1 text-[10px] font-black tracking-wider text-amber-400">
                <Sunrise className="h-3 w-3" /> SHURUQ
              </span>
              <span className="text-lg leading-none tabular-nums" style={{ fontFamily: CLOCK }}>
                {fmtTime(today.shuruq, is24h).hm}
              </span>
            </div>
            <div className="rounded-xl border px-2.5 py-1 flex items-center justify-between" style={{ borderColor: theme.border, background: theme.sub }}>
              <span className="text-[10px] font-black tracking-wider" style={{ color: theme.green }}>
                JUMU&apos;AH
              </span>
              <span className="text-lg leading-none tabular-nums" style={{ fontFamily: CLOCK }}>
                {fmtTime(jumuaTime, is24h).hm}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* 5. COMPACT EVENT / TICKER & QR FOOTER */}
      <footer
        className={`relative z-10 rounded-2xl border px-3 py-2 flex items-center gap-3 shrink-0 overflow-hidden ${panelClass}`}
        style={{ background: theme.card, borderColor: theme.border }}
      >
        {qrUrl && (
          <div className="rounded-lg bg-white p-1 shrink-0 shadow-xs">
            <QRCodeSVG value={qrUrl} size={42} bgColor="#ffffff" fgColor="#061611" level="M" />
          </div>
        )}
        <div className="flex-1 min-w-0 space-y-0.5 overflow-hidden">
          {firstEvent ? (
            <div className="flex items-center gap-1.5 text-[11px] font-bold truncate" style={{ color: theme.gold }}>
              <Calendar className="h-3 w-3 shrink-0" />
              <span className="truncate">{firstEvent.title}</span>
              {firstEvent.location && (
                <span className="inline-flex items-center gap-0.5 opacity-75 shrink-0">
                  · <MapPin className="h-2.5 w-2.5" /> {firstEvent.location}
                </span>
              )}
            </div>
          ) : (
            <div className="text-[10px] font-black tracking-[0.2em]" style={{ color: theme.gold }}>
              {qrLabel}
            </div>
          )}
          <div className="overflow-hidden">
            <div className="marquee-track text-xs font-semibold">
              <span className="pr-16">{tickerText}</span>
              <span className="pr-16" aria-hidden="true">
                {tickerText}
              </span>
            </div>
          </div>
        </div>
      </footer>

      <KioskShortcutsModal
        open={showShortcutsHelp}
        onClose={() => setShowShortcutsHelp(false)}
        surfaceLabel="9:16 Portrait Lobby Totem"
      />
    </div>
  );
}
