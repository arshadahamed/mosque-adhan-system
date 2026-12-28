"use client";

import { useState, useEffect, useCallback, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  CheckCircle2,
  Maximize2,
  Megaphone,
  Minimize2,
  Moon,
  Palette,
  Sparkles,
  Sun,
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
import { getWeatherLottieIcon } from "@/lib/lottie-3d-data";
import { useKioskHardwareControls } from "@/lib/use-kiosk-hardware";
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

const MONO = "var(--font-orbitron), 'Courier New', monospace";
const CLOCK = "var(--font-bebas), 'Bebas Neue', Impact, sans-serif";
const API = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";

const DEFAULT_QUOTE =
  "And establish prayer and give zakah and bow with those who bow. — Surah Al-Baqarah 2:43";

const WALLPAPER_BG: Record<string, string> = {
  void: "radial-gradient(ellipse at 25% 15%, #0c2b20 0%, #050d0a 60%, #020504 100%)",
  "dark-purple": "radial-gradient(ellipse at 25% 15%, #2b0f4d 0%, #100622 60%, #06030d 100%)",
  blue: "radial-gradient(ellipse at 20% 10%, #10325c 0%, #071426 60%, #030912 100%)",
  green: "radial-gradient(ellipse at 20% 15%, #0a422b 0%, #041d13 60%, #020d08 100%)",
  cosmic: "radial-gradient(ellipse at 70% 15%, #22114a 0%, #0a081e 60%, #04040d 100%)",
  teal: "radial-gradient(ellipse at 20% 20%, #08444d 0%, #041e24 60%, #020e12 100%)",
  charcoal: "radial-gradient(ellipse at 30% 20%, #242629 0%, #111316 60%, #08090b 100%)",
  amber: "radial-gradient(ellipse at 25% 15%, #422006 0%, #1c0d03 60%, #0c0601 100%)",
  dawn: "radial-gradient(ellipse at 75% 20%, #3b1c36 0%, #140f24 60%, #080612 100%)",
  "deep-sea": "radial-gradient(ellipse at 20% 15%, #062849 0%, #031124 60%, #010812 100%)",
  mosque: "radial-gradient(ellipse at 25% 15%, #4a2a19 0%, #1e110a 60%, #0d0704 100%)",
  night: "radial-gradient(ellipse at 50% 10%, #121833 0%, #070a17 60%, #03040a 100%)",
};

interface ClassicTheme {
  isLight: boolean;
  bg: string;
  gold: string;
  green: string;
  card: string;
  subCard: string;
  border: string;
  text: string;
  muted: string;
  headerBg: string;
  footerBg: string;
}

const THEME_MAP: Record<string, ClassicTheme> = {
  default: {
    isLight: false,
    bg: "radial-gradient(ellipse at 25% 15%, #0c2f23 0%, #050f0c 60%, #020605 100%)",
    gold: "#e2bc67",
    green: "#22c55e",
    card: "rgba(8, 22, 17, 0.80)",
    subCard: "rgba(255,255,255,0.045)",
    border: "rgba(226, 188, 103, 0.25)",
    text: "#f7f3ea",
    muted: "rgba(247,243,234,0.58)",
    headerBg: "rgba(4, 12, 9, 0.72)",
    footerBg: "rgba(4, 11, 8, 0.90)",
  },
  green: {
    isLight: false,
    bg: "radial-gradient(ellipse at 20% 15%, #0b4a32 0%, #041e14 60%, #020c08 100%)",
    gold: "#e8c46d",
    green: "#34d399",
    card: "rgba(6, 28, 20, 0.80)",
    subCard: "rgba(255,255,255,0.05)",
    border: "rgba(52, 211, 153, 0.26)",
    text: "#f6f3eb",
    muted: "rgba(246,243,235,0.58)",
    headerBg: "rgba(3, 18, 12, 0.74)",
    footerBg: "rgba(3, 16, 11, 0.92)",
  },
  blue: {
    isLight: false,
    bg: "radial-gradient(ellipse at 20% 10%, #103263 0%, #07142b 60%, #030916 100%)",
    gold: "#eab95e",
    green: "#38bdf8",
    card: "rgba(8, 20, 42, 0.82)",
    subCard: "rgba(255,255,255,0.05)",
    border: "rgba(96, 165, 250, 0.25)",
    text: "#f4f7fb",
    muted: "rgba(244,247,251,0.58)",
    headerBg: "rgba(5, 13, 28, 0.76)",
    footerBg: "rgba(4, 10, 22, 0.92)",
  },
  gold: {
    isLight: false,
    bg: "radial-gradient(ellipse at 25% 15%, #3d2608 0%, #170e04 60%, #090602 100%)",
    gold: "#f2c96b",
    green: "#34d399",
    card: "rgba(24, 16, 7, 0.84)",
    subCard: "rgba(255,235,190,0.055)",
    border: "rgba(242, 201, 107, 0.30)",
    text: "#fbf6eb",
    muted: "rgba(251,246,235,0.58)",
    headerBg: "rgba(18, 12, 4, 0.78)",
    footerBg: "rgba(14, 9, 3, 0.92)",
  },
  dark: {
    isLight: false,
    bg: "radial-gradient(ellipse at 25% 15%, #161d1b 0%, #090b0b 60%, #040505 100%)",
    gold: "#dbb35c",
    green: "#10b981",
    card: "rgba(12, 15, 16, 0.86)",
    subCard: "rgba(255,255,255,0.045)",
    border: "rgba(255,255,255,0.14)",
    text: "#f5f5f4",
    muted: "rgba(245,245,244,0.55)",
    headerBg: "rgba(8, 10, 11, 0.80)",
    footerBg: "rgba(7, 9, 10, 0.94)",
  },
  light: {
    isLight: true,
    bg: "radial-gradient(ellipse at 18% 12%, #ffffff 0%, #f5efe2 56%, #e7decb 100%)",
    gold: "#a87920",
    green: "#0b6e4f",
    card: "rgba(255, 253, 248, 0.86)",
    subCard: "rgba(11, 93, 67, 0.055)",
    border: "rgba(168, 121, 32, 0.26)",
    text: "#10211a",
    muted: "#5e7268",
    headerBg: "rgba(255, 252, 245, 0.88)",
    footerBg: "rgba(250, 245, 234, 0.95)",
  },
};

const THEME_CYCLE = ["default", "green", "blue", "gold", "dark", "light"] as const;

const PRAYER_CFG = [
  { key: "fajr", label: "FAJR", arabic: "الفجر", isDark: true, color: "#818cf8", glow: "rgba(129,140,248,0.26)" },
  { key: "dhuhr", label: "DHUHR", arabic: "الظهر", isDark: false, color: "#f59e0b", glow: "rgba(245,158,11,0.26)" },
  { key: "asr", label: "ASR", arabic: "العصر", isDark: false, color: "#fb923c", glow: "rgba(251,146,60,0.26)" },
  { key: "maghrib", label: "MAGHRIB", arabic: "المغرب", isDark: false, color: "#10b981", glow: "rgba(16,185,129,0.26)" },
  { key: "isha", label: "ISHA", arabic: "العشاء", isDark: true, color: "#a78bfa", glow: "rgba(167,139,250,0.26)" },
] as const;

function fmtTime(time: string | undefined, is24h: boolean): { hm: string; ampm: string } {
  if (!time?.includes(":")) return { hm: "--:--", ampm: "" };
  const [h, m] = time.split(":").map(Number);
  if (isNaN(h) || isNaN(m)) return { hm: "--:--", ampm: "" };
  if (is24h) return { hm: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`, ampm: "" };
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return { hm: `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")}`, ampm: h >= 12 ? "PM" : "AM" };
}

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

function getWeather(code: number | null): { label: string; icon: string } {
  if (code === null) return { label: "WEATHER", icon: "✦" };
  if (code === 0) return { label: "CLEAR SKY", icon: "☀️" };
  if (code === 1) return { label: "MAINLY CLEAR", icon: "🌤️" };
  if (code === 2) return { label: "PARTLY CLOUDY", icon: "⛅" };
  if (code === 3) return { label: "OVERCAST", icon: "☁️" };
  if (code <= 48) return { label: "MISTY", icon: "🌫️" };
  if (code <= 55) return { label: "DRIZZLE", icon: "🌦️" };
  if (code <= 65) return { label: "RAIN", icon: "🌧️" };
  if (code <= 75) return { label: "SNOW", icon: "❄️" };
  if (code <= 82) return { label: "SHOWERS", icon: "🌦️" };
  return { label: "STORM", icon: "⛈️" };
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
      const idx = THEME_CYCLE.indexOf(current as (typeof THEME_CYCLE)[number]);
      setThemeOverride(THEME_CYCLE[(idx + 1) % THEME_CYCLE.length]);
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
  const activeTheme = THEME_MAP[activeKey] ?? THEME_MAP.default;
  const safeBgImageUrl = resolveSafeBgUrl(dispCfg?.bgImageUrl);

  const containerBg: React.CSSProperties =
    safeBgImageUrl && !activeTheme.isLight
      ? {
          backgroundImage: `linear-gradient(rgba(4,10,8,0.72), rgba(4,10,8,0.84)), url(${safeBgImageUrl})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          color: activeTheme.text,
        }
      : safeBgImageUrl && activeTheme.isLight
        ? {
            backgroundImage: `linear-gradient(rgba(250,247,240,0.84), rgba(244,238,225,0.90)), url(${safeBgImageUrl})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            color: activeTheme.text,
          }
        : dispCfg?.bgColor && !themeOverride
          ? { background: dispCfg.bgColor, color: activeTheme.text }
          : {
              background:
                themeOverride || activeKey !== "default"
                  ? activeTheme.bg
                  : WALLPAPER_BG[dispCfg?.wallpaper ?? "void"] ?? activeTheme.bg,
              color: activeTheme.text,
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
    dayLabel = "",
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
    dayLabel = now.toLocaleDateString("en-US", { weekday: "long" }).toUpperCase();
    gregDate = now
      .toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
      .toUpperCase();
    const hijriNow = applyHijriAdjust(now, hijriAdjustDays);
    try {
      hijriEn = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
        .format(hijriNow)
        .replace(" AH", "")
        .toUpperCase();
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
  const [cH, cM, cS] = countdown.split(":");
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

  const weather = getWeather(wCode);
  const cityLabel =
    (widget?.mosque.city ?? mosque.city)?.toUpperCase() ??
    mosqueTz?.split("/")[1]?.replace(/_/g, " ").toUpperCase() ??
    "";
  const logoUrl = widget?.mosque.logoUrl ?? mosque.logoUrl;
  const paymentUrl = widget?.mosque.paymentUrl ?? mosque.paymentUrl;
  const tickerText =
    msgs.length > 0 ? msgs.map((m) => m.content).join("   ✦   ") : DEFAULT_QUOTE;
  const slug = mosque.slug ?? widget?.mosque.slug;
  const mobileUrl =
    epochSec > 0 && slug ? `${window.location.origin}/mosques/${slug}/mobile` : displayUrl;
  const qrTargetUrl = paymentUrl?.trim() ? paymentUrl : mobileUrl;
  const panelClass = activeTheme.isLight ? "kiosk-panel-light" : "kiosk-panel";

  if (phaseState.mode === "PRAYER_DARK" && dispCfg?.blackScreen !== false) {
    return (
      <div className="fixed inset-0 z-[200] bg-[#010202] flex flex-col items-center justify-center gap-5 text-center px-8 text-white">
        <div className="opacity-20">
          <Lottie3DIcon name="mosque" size={140} pedestal={false} />
        </div>
        {phaseState.prayer && (
          <div className="text-4xl font-black tracking-[0.22em] text-white/35 uppercase" style={{ fontFamily: MONO }}>
            {phaseState.prayer.label}
          </div>
        )}
        <p className="text-base font-bold tracking-[0.35em] text-amber-400/45 uppercase">
          Congregational Prayer In Progress
        </p>
      </div>
    );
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

  return (
    <div
      style={containerBg}
      className={`relative min-h-screen lg:h-screen w-full flex flex-col overflow-y-auto lg:overflow-hidden select-none ${
        cursorHidden ? "cursor-none" : ""
      }`}
    >
      <div
        className={`absolute inset-0 pointer-events-none ${
          activeTheme.isLight ? "geometric-pattern opacity-40" : "geometric-pattern-dark opacity-45"
        }`}
      />
      <div
        className="kiosk-orb-animate absolute -top-[15vh] left-[12vw] h-[44vh] w-[44vw] rounded-full blur-[110px] pointer-events-none"
        style={{
          background: `radial-gradient(circle, ${nextData?.glow ?? "rgba(16,185,129,0.28)"} 0%, transparent 72%)`,
        }}
      />

      {/* Live Urgent Alert Banner pushed via SSE */}
      {liveAlert && (
        <div className="relative z-30 bg-amber-500 text-[#09120e] px-6 py-2.5 flex items-center justify-center gap-3 text-sm lg:text-lg font-black tracking-wide shadow-xl">
          <Megaphone className="h-5 w-5 shrink-0" />
          <span>{liveAlert}</span>
        </div>
      )}

      {/* ═══ HEADER ══════════════════════════════════════════════════════════ */}
      <header
        className="relative z-20 flex flex-wrap lg:flex-nowrap items-center gap-3 lg:gap-[1.2vw] px-4 lg:px-[1.8vw] py-2.5 lg:py-[1vh] border-b backdrop-blur-xl shrink-0"
        style={{ borderColor: activeTheme.border, background: activeTheme.headerBg }}
      >
        <div
          className="pr-3 lg:pr-[1.1vw] border-r shrink-0 flex items-center justify-center"
          style={{ borderColor: activeTheme.border }}
        >
          {showLogo && logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={mosque.name}
              className="h-11 w-11 lg:h-[5vh] lg:w-[5vh] object-contain rounded-xl bg-white/10 p-1 border border-white/15"
            />
          ) : (
            <Lottie3DIcon name="mosque" size={48} pedestal={false} />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2 lg:gap-[0.8vw] flex-wrap">
            <h1 className="text-xl lg:text-[2.4vw] font-black tracking-[0.04em] leading-none truncate">
              {mosque.name.toUpperCase()}
            </h1>
            {showCityName && cityLabel && (
              <span
                className="text-sm lg:text-[1.3vw] font-bold tracking-[0.12em] shrink-0"
                style={{ color: activeTheme.gold }}
              >
                · {cityLabel}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 mt-1">
            <span
              className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest"
              style={{ color: activeTheme.muted }}
            >
              {sseLive ? (
                <>
                  <Wifi className="h-3 w-3 text-emerald-400" /> Live Sync
                </>
              ) : (
                <>
                  <WifiOff className="h-3 w-3 text-amber-400" /> Auto Poll
                </>
              )}
            </span>
            {mosque.associationName && (
              <span className="hidden sm:inline text-xs truncate" style={{ color: activeTheme.muted }}>
                · {mosque.associationName}
              </span>
            )}
          </div>
        </div>

        {/* Qibla Badge (Animated 3D Astrolabe) */}
        <div
          className="hidden sm:flex shrink-0 items-center gap-2 rounded-2xl border px-3 py-1"
          style={{ borderColor: activeTheme.border, background: activeTheme.subCard }}
        >
          <Lottie3DIcon name="compass" size={38} pedestal={false} />
          <div className="leading-tight">
            <div className="text-[9px] font-black tracking-[0.2em]" style={{ color: activeTheme.gold }}>
              QIBLA
            </div>
            <div className="text-base font-bold leading-none" style={{ fontFamily: CLOCK }}>
              {qiblaDeg}° {qiblaDir}
            </div>
          </div>
        </div>

        {showTemperature && (
          <div
            className="shrink-0 flex items-center gap-2 rounded-2xl border px-3 lg:px-[1.1vw] py-1"
            style={{ borderColor: activeTheme.border, background: activeTheme.subCard }}
          >
            <Lottie3DIcon
              name={getWeatherLottieIcon(wCode, isDaytimeClassic)}
              size={42}
              pedestal={false}
            />
            <div>
              <div
                className="text-2xl lg:text-[2.4vw] leading-none"
                style={{ fontFamily: CLOCK, color: activeTheme.gold }}
              >
                {temp !== null ? `${temp}°${tempUnit}` : "--°"}
              </div>
              <div
                className="text-[9px] lg:text-[0.68vw] font-bold tracking-[0.14em]"
                style={{ color: activeTheme.muted }}
              >
                {weather.label}
              </div>
            </div>
          </div>
        )}

        <div className="shrink-0 flex items-center gap-1 opacity-45 hover:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={() => {
              const idx = THEME_CYCLE.indexOf(activeKey as (typeof THEME_CYCLE)[number]);
              setThemeOverride(THEME_CYCLE[(idx + 1) % THEME_CYCLE.length]);
            }}
            title="Cycle Display Theme"
            className="flex h-8 w-8 items-center justify-center rounded-xl border cursor-pointer"
            style={{ borderColor: activeTheme.border, background: activeTheme.subCard }}
          >
            <Palette className="h-3.5 w-3.5" style={{ color: activeTheme.gold }} />
          </button>
          {slug && (
            <Link
              href={`/mosques/${slug}`}
              title="Open Full Informative Observatory Kiosk"
              className="flex h-8 w-8 items-center justify-center rounded-xl border"
              style={{ borderColor: activeTheme.border, background: activeTheme.subCard }}
            >
              <Tv className="h-3.5 w-3.5" />
            </Link>
          )}
          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
            className="flex h-8 w-8 items-center justify-center rounded-xl border cursor-pointer"
            style={{ borderColor: activeTheme.border, background: activeTheme.subCard }}
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {/* ═══ MAIN CLASSIC LONG-RANGE SPLIT ═══════════════════════════════════ */}
      <main className="relative z-10 flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-[1.1vw] p-3 lg:p-[1vh] lg:px-[1.5vw]">
        {/* Left Next Prayer Hero */}
        <div
          className={`lg:col-span-6 rounded-3xl border flex flex-col overflow-hidden ${panelClass}`}
          style={{ background: activeTheme.card, borderColor: activeTheme.border }}
        >
          <div
            className="h-[4px] w-full shrink-0"
            style={{ background: `linear-gradient(90deg, ${nextData?.color ?? activeTheme.gold}, ${activeTheme.gold}, transparent)` }}
          />
          <div
            className="flex items-center justify-between px-5 lg:px-[1.8vw] py-2.5 lg:py-[1vh] border-b shrink-0"
            style={{
              borderColor: activeTheme.border,
              background: `linear-gradient(125deg, ${nextData?.glow ?? "rgba(16,185,129,0.2)"} 0%, transparent 68%)`,
            }}
          >
            <div>
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-0.5 text-[10px] lg:text-[0.78vw] font-black tracking-[0.22em] text-[#05100c]"
                style={{ background: `linear-gradient(90deg, ${activeTheme.gold}, #f4db97)` }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                NEXT CONGREGATION
              </span>
              <div className="flex items-baseline gap-4 mt-1">
                <div
                  className="font-black leading-none"
                  style={{ fontFamily: MONO, fontSize: "clamp(34px, 4.2vw, 84px)" }}
                >
                  {nextPray ? nextPray.label.toUpperCase() : "——"}
                </div>
                {nextData?.arabic && (
                  <div
                    className="font-arabic leading-none font-bold"
                    style={{ color: nextData.color, fontSize: "clamp(28px, 3.3vw, 68px)" }}
                  >
                    {nextData.arabic}
                  </div>
                )}
              </div>
            </div>
            <div className="hidden sm:block shrink-0">
              <Lottie3DIcon name="clock" size={62} />
            </div>
          </div>

          {(() => {
            const af = fmtTime(nextData?.adhan, is24h);
            const qf = fmtTime(nextData?.iqamaTime, iqama24h);
            return (
              <div
                className="grid grid-cols-2 border-b shrink-0"
                style={{ borderColor: activeTheme.border }}
              >
                <div
                  className="flex flex-col items-center justify-center py-3 lg:py-[1.3vh] border-r"
                  style={{ borderColor: activeTheme.border, background: activeTheme.subCard }}
                >
                  <span
                    className="text-xs lg:text-[0.95vw] font-black tracking-[0.35em]"
                    style={{ color: activeTheme.gold }}
                  >
                    ADHAN TIME
                  </span>
                  <div className="flex items-baseline gap-1.5 mt-1">
                    <span
                      className="leading-[0.88] tabular-nums kiosk-hero-clock-shadow"
                      style={{ fontFamily: CLOCK, color: activeTheme.gold, fontSize: "clamp(54px, 6.8vw, 138px)" }}
                    >
                      {af.hm}
                    </span>
                    {af.ampm && (
                      <span
                        className="font-black"
                        style={{ color: activeTheme.gold, fontSize: "clamp(16px, 1.75vw, 34px)" }}
                      >
                        {af.ampm}
                      </span>
                    )}
                  </div>
                </div>
                {iqamaEnabled && (
                  <div
                    className="flex flex-col items-center justify-center py-3 lg:py-[1.3vh]"
                    style={{ background: `${activeTheme.green}14` }}
                  >
                    <span
                      className="text-xs lg:text-[0.95vw] font-black tracking-[0.35em]"
                      style={{ color: activeTheme.green }}
                    >
                      IQAMAH
                    </span>
                    <div className="flex items-baseline gap-1.5 mt-1">
                      <span
                        className="leading-[0.88] tabular-nums kiosk-hero-clock-shadow"
                        style={{ fontFamily: CLOCK, color: activeTheme.green, fontSize: "clamp(54px, 6.8vw, 138px)" }}
                      >
                        {qf.hm}
                      </span>
                      {qf.ampm && (
                        <span
                          className="font-black"
                          style={{ color: activeTheme.green, fontSize: "clamp(16px, 1.75vw, 34px)" }}
                        >
                          {qf.ampm}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          <div className="flex-1 flex flex-col items-center justify-center gap-2 px-5 py-3">
            <div className="text-xs lg:text-[1vw] font-black tracking-[0.36em] text-rose-500 dark:text-rose-400">
              COUNTDOWN TO ADHAN
            </div>
            <div className="flex items-center justify-center gap-2 lg:gap-[0.6vw]">
              {[
                { v: cH, l: "HOURS" },
                { v: cM, l: "MINUTES" },
                { v: cS, l: "SECONDS" },
              ].map(({ v, l }, i) => (
                <div key={l} className="flex items-center gap-2 lg:gap-[0.6vw]">
                  {i > 0 && (
                    <span
                      className="leading-none pb-4 opacity-35"
                      style={{ fontFamily: CLOCK, fontSize: "clamp(48px, 6.4vw, 128px)" }}
                    >
                      :
                    </span>
                  )}
                  <div
                    className={`text-center min-w-[84px] lg:min-w-[7.8vw] rounded-2xl border px-3 lg:px-[1.1vw] py-2 lg:py-[0.8vh] ${
                      activeTheme.isLight ? "kiosk-counter-tile-light" : "kiosk-counter-tile"
                    }`}
                    style={{ borderColor: activeTheme.border, background: activeTheme.subCard }}
                  >
                    <div
                      className="leading-[0.88] tabular-nums"
                      style={{
                        fontFamily: CLOCK,
                        fontSize: "clamp(58px, 7.8vw, 156px)",
                        color: activeTheme.isLight ? "#dc2626" : "#fb7185",
                        textShadow: activeTheme.isLight ? "none" : "0 0 32px rgba(251,113,133,0.34)",
                      }}
                    >
                      {v}
                    </div>
                    <div
                      className="text-[10px] lg:text-[0.76vw] font-black tracking-[0.24em] mt-1"
                      style={{ color: activeTheme.gold }}
                    >
                      {l}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Colossal Live Sanctuary Clock & Sacred Times */}
        <div
          className={`lg:col-span-6 rounded-3xl border flex flex-col justify-between overflow-hidden px-5 lg:px-[2vw] py-3 lg:py-[1.3vh] ${panelClass}`}
          style={{ background: activeTheme.card, borderColor: activeTheme.border }}
        >
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="text-sm lg:text-[1.3vw] font-black tracking-[0.18em]"
                  style={{ color: activeTheme.gold }}
                >
                  {dayLabel || "CURRENT TIME"}
                </span>
                <span className="text-xs lg:text-[1vw] font-bold" style={{ color: activeTheme.muted }}>
                  · {gregDate}
                </span>
              </div>
              {showHijriDate && (
                <div className="flex items-center gap-2.5 flex-wrap mt-0.5">
                  <span className="text-xs lg:text-[1vw] font-bold" style={{ color: activeTheme.muted }}>
                    {hijriEn}
                  </span>
                  {hijriAr && (
                    <span
                      className="font-arabic text-base lg:text-[1.35vw] font-bold"
                      style={{ color: activeTheme.gold }}
                    >
                      · {hijriAr}
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="hidden sm:block shrink-0">
              <Lottie3DIcon name={isDaytimeClassic ? "sun" : "crescent"} size={56} pedestal={false} />
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center my-1">
            <div className="flex items-end gap-2 lg:gap-[0.7vw]">
              <div
                className="leading-[0.82] tracking-[0.03em] tabular-nums kiosk-hero-clock-shadow"
                style={{ fontFamily: CLOCK, fontSize: "clamp(84px, 13.2vw, 250px)" }}
              >
                {clockHM}
              </div>
              <div className="flex flex-col items-start gap-1.5 pb-2">
                <div
                  className="leading-none tabular-nums"
                  style={{ fontFamily: CLOCK, color: activeTheme.green, fontSize: "clamp(34px, 4.4vw, 84px)" }}
                >
                  :{secs}
                </div>
                {ampm && (
                  <span
                    className="rounded-lg border px-2.5 py-0.5 font-black"
                    style={{
                      fontSize: "clamp(14px, 1.4vw, 28px)",
                      borderColor: activeTheme.border,
                      background: `${activeTheme.green}22`,
                      color: activeTheme.green,
                    }}
                  >
                    {ampm}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Sacred Times / Ramadan Strip */}
          {sacred && today && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t" style={{ borderColor: activeTheme.border }}>
              {(isRamadan
                ? [
                    { label: "IMSAK", val: fmtTime(sacred.imsak, is24h).hm, color: "#38bdf8" },
                    { label: "SUHOOR", val: fmtTime(today.fajr, is24h).hm, color: "#2dd4bf" },
                    { label: "IFTAR", val: fmtTime(today.maghrib, is24h).hm, color: "#fb923c" },
                    { label: "FASTING", val: sacred.fastingDuration, color: activeTheme.gold },
                  ]
                : [
                    { label: "SHURUQ", val: fmtTime(today.shuruq, is24h).hm, color: "#f59e0b" },
                    { label: "DUHA", val: fmtTime(sacred.ishraq, is24h).hm, color: activeTheme.gold },
                    { label: "TAHAJJUD", val: fmtTime(sacred.lastThirdNight, is24h).hm, color: "#a78bfa" },
                    {
                      label: "JUMU'AH",
                      val: fmtTime(
                        jumuaCfg?.times?.[0] ?? validJumuaTime(jumuaCfg?.time1) ?? today.dhuhr,
                        is24h
                      ).hm,
                      color: activeTheme.green,
                    },
                  ]
              ).map((tile) => (
                <div
                  key={tile.label}
                  className="rounded-2xl border px-2 py-2 text-center"
                  style={{ borderColor: activeTheme.border, background: activeTheme.subCard }}
                >
                  <div
                    className="text-[9px] lg:text-[0.68vw] font-black tracking-[0.2em]"
                    style={{ color: tile.color }}
                  >
                    {tile.label}
                  </div>
                  <div className="text-xl lg:text-[2.1vw] leading-none mt-1 tabular-nums" style={{ fontFamily: CLOCK }}>
                    {tile.val}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* ═══ HIGH-VISIBILITY PRAYER BAR ══════════════════════════════════════ */}
      {showPrayerBar && (
        <section
          className="relative z-10 grid grid-cols-2 sm:grid-cols-5 lg:flex gap-2.5 lg:gap-[0.95vw] px-3 lg:px-[1.5vw] shrink-0"
          style={{ paddingBottom: showFooter ? "8.2vh" : "1.2vh" }}
        >
          {shownPrayers.map((p) => {
            const isNext = nextPray?.key === p.key;
            const prayerSec = timeToSeconds(p.adhan);
            const hasPassed = nowSec >= 0 && prayerSec >= 0 && prayerSec < nowSec && !isNext;
            const af = fmtTime(p.adhan, is24h);
            const qf = fmtTime(p.iqamaTime, iqama24h);
            const c = p.color;

            return (
              <div
                key={p.key}
                className={`relative rounded-2xl border flex flex-col justify-between overflow-hidden transition-all duration-500 ${panelClass}`}
                style={{
                  flex: isNext ? 1.44 : 1,
                  padding: isNext ? "0.9vh 1vw" : "0.75vh 0.85vw",
                  opacity: hasPassed ? 0.72 : 1,
                  borderColor: isNext ? `${c}dd` : activeTheme.border,
                  background: isNext
                    ? activeTheme.isLight
                      ? `linear-gradient(160deg, ${p.glow} 0%, rgba(255,253,248,0.96) 68%)`
                      : `linear-gradient(160deg, ${p.glow} 0%, ${activeTheme.card} 62%)`
                    : activeTheme.card,
                  boxShadow: isNext ? `0 0 34px -4px ${p.glow}` : undefined,
                }}
              >
                <div
                  className="absolute top-0 inset-x-0"
                  style={{
                    height: isNext ? "4px" : "2px",
                    background: `linear-gradient(90deg, ${c}, transparent)`,
                  }}
                />
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    {isNext ? (
                      <Lottie3DIcon
                        name={p.isDark ? "crescent" : "sun"}
                        size={30}
                        pedestal={false}
                      />
                    ) : p.isDark ? (
                      <Moon className="h-4 w-4 lg:h-[1.4vw] lg:w-[1.4vw]" style={{ color: c }} />
                    ) : (
                      <Sun className="h-4 w-4 lg:h-[1.4vw] lg:w-[1.4vw]" style={{ color: c }} />
                    )}
                    <span
                      className="font-black tracking-[0.08em]"
                      style={{
                        fontSize: isNext ? "clamp(15px, 1.65vw, 32px)" : "clamp(13px, 1.25vw, 24px)",
                        color: isNext ? c : activeTheme.text,
                      }}
                    >
                      {p.label}
                    </span>
                    {hasPassed && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500/80" />}
                  </div>
                  <span className="font-arabic text-base lg:text-[1.25vw]" style={{ color: `${c}cc` }}>
                    {p.arabic}
                  </span>
                </div>

                <div
                  className="h-[1px] my-1"
                  style={{ background: `linear-gradient(90deg, ${c}44, transparent)` }}
                />

                <div className="flex items-center">
                  <div className="flex-1 text-center border-r" style={{ borderColor: activeTheme.border }}>
                    <div className="text-[10px] lg:text-[0.72vw] font-black tracking-[0.18em]" style={{ color: activeTheme.gold }}>
                      ADHAN
                    </div>
                    <div
                      className="leading-[0.9] mt-0.5 tabular-nums"
                      style={{
                        fontFamily: CLOCK,
                        color: activeTheme.gold,
                        fontSize: isNext ? "clamp(34px, 4.1vw, 82px)" : "clamp(28px, 3.4vw, 68px)",
                      }}
                    >
                      {af.hm}
                    </div>
                    {af.ampm && <div className="text-[10px] lg:text-[0.78vw] font-bold opacity-80">{af.ampm}</div>}
                  </div>
                  {iqamaEnabled && (
                    <div className="flex-1 text-center">
                      <div className="text-[10px] lg:text-[0.72vw] font-black tracking-[0.18em]" style={{ color: activeTheme.green }}>
                        IQAMAH
                      </div>
                      <div
                        className="leading-[0.9] mt-0.5 tabular-nums"
                        style={{
                          fontFamily: CLOCK,
                          color: activeTheme.green,
                          fontSize: isNext ? "clamp(34px, 4.1vw, 82px)" : "clamp(28px, 3.4vw, 68px)",
                        }}
                      >
                        {qf.hm}
                      </div>
                      {qf.ampm && <div className="text-[10px] lg:text-[0.78vw] font-bold opacity-80">{qf.ampm}</div>}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* ═══ SLIM FOOTER ═════════════════════════════════════════════════════ */}
      {showFooter && (
        <footer
          className="fixed bottom-0 inset-x-0 z-20 flex items-stretch h-[7.2vh] min-h-[56px] border-t backdrop-blur-xl overflow-hidden"
          style={{ borderColor: activeTheme.border, background: activeTheme.footerBg }}
        >
          <div
            className="shrink-0 flex items-center gap-2.5 px-3 lg:px-[1.1vw] border-r"
            style={{ borderColor: activeTheme.border }}
          >
            {qrTargetUrl ? (
              <div className="rounded-lg bg-white p-1 border border-black/10">
                <QRCodeSVG value={qrTargetUrl} size={38} bgColor="#ffffff" fgColor="#061611" level="M" />
              </div>
            ) : (
              <div className="h-10 w-10 rounded-lg bg-white/10" />
            )}
            <div className="hidden sm:block leading-tight">
              <div className="text-[10px] font-black tracking-[0.2em]" style={{ color: activeTheme.gold }}>
                {paymentUrl?.trim() ? "SCAN TO DONATE" : "MOBILE VIEW"}
              </div>
              <div className="text-[10px]" style={{ color: activeTheme.muted }}>
                {mosqueTz || "Local"}
              </div>
            </div>
          </div>

          <div className="flex-1 flex items-center overflow-hidden px-4">
            <div className="marquee-track text-sm lg:text-[1.2vw] font-semibold">
              <span className="pr-24">{tickerText}</span>
              <span className="pr-24" aria-hidden="true">
                {tickerText}
              </span>
            </div>
          </div>
        </footer>
      )}

      <KioskShortcutsModal
        open={showShortcutsHelp}
        onClose={() => setShowShortcutsHelp(false)}
        surfaceLabel="16:9 Classic Mosque Display"
      />
    </div>
  );
}
