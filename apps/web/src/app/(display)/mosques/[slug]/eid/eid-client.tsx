"use client";

import { useState, useEffect, useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  CheckCircle2,
  HeartHandshake,
  MapPin,
  Maximize2,
  Minimize2,
  Moon,
  Palette,
  Radio,
  Sparkles,
  Sun,
  Tv,
  User,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  applyAdhanOffset,
  applyHijriAdjust,
  detectEidDay,
  formatCountdown,
  getNextEidSession,
  getZonedWallDate,
  resolveIqamahDetail,
  timeToSeconds,
  type EidSession,
  type EidType,
  type RawIqamahValue,
} from "@/lib/display-utils";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { getWeatherLottieIcon } from "@/lib/lottie-3d-data";
import { useKioskHardwareControls } from "@/lib/use-kiosk-hardware";
import {
  KioskShortcutsModal,
  readKioskWidgetCache,
  writeKioskWidgetCache,
} from "@/components/display/kiosk-shortcuts-modal";

export interface EidConfigShape {
  screenMode?: "auto" | "force_fitr" | "force_adha" | "off";
  eidType?: EidType;
  time1?: string;
  time2?: string;
  time3?: string;
  imam1?: string;
  imam2?: string;
  imam3?: string;
  location1?: string;
  location2?: string;
  location3?: string;
  fitranaAmount?: string;
  qurbaniNote?: string;
  venueNote?: string;
  imsak?: number;
  taraweehTime?: string;
}

export interface EidDisplayMosque {
  id: string;
  slug?: string;
  name: string;
  city?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  logoUrl?: string | null;
  associationName?: string | null;
  paymentUrl?: string | null;
}

export interface EidDisplayWidget {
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
      iqama?: Record<string, RawIqamahValue | string | number | boolean | undefined> & {
        enabled?: boolean;
        always24h?: boolean;
      };
      display?: {
        cityName?: boolean;
        logo?: boolean;
        footer?: boolean;
        hijriDate?: boolean;
        temperature?: boolean;
        theme?: string;
      };
      eid?: EidConfigShape;
    };
  };
  today: {
    fajr: string;
    shuruq: string;
    dhuhr: string;
    asr: string;
    maghrib: string;
    isha: string;
  } | null;
  flashMessages?: { content: string }[];
}

interface Props {
  mosque: EidDisplayMosque;
  widget: EidDisplayWidget | null;
  initialEidType?: EidType;
  simulated?: boolean;
}

const MONO = "var(--font-orbitron), 'Courier New', monospace";
const CLOCK = "var(--font-bebas), 'Bebas Neue', Impact, sans-serif";
const API = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";

const TAKBIRAT_AR =
  "اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، لَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، وَلِلَّهِ الْحَمْدُ";
const TAKBIRAT_TR =
  "Allahu Akbar, Allahu Akbar, Allahu Akbar, La ilaha illallah, Wallahu Akbar, Allahu Akbar, wa lillahil hamd";

const FITR_SUNNAHS = [
  "Perform Ghusl & wear your finest clean attire",
  "Eat an odd number of dates before heading to Eid prayer",
  "Ensure Zakat al-Fitr (Fitrana) is fulfilled before Eid Salah",
  "Recite Takbirat aloud & take a different path returning home",
];

const ADHA_SUNNAHS = [
  "Perform Ghusl & wear your finest clean attire",
  "Refrain from eating until after the Eid prayer",
  "Recite Takbir al-Tashriq after every Fard prayer through 13th Dhul Hijjah",
  "Share Qurbani / Udhiyah meat generously with family & those in need",
];

function fmtTime(time: string | undefined, is24h: boolean): { hm: string; ampm: string } {
  if (!time?.includes(":")) return { hm: "--:--", ampm: "" };
  const [h, m] = time.split(":").map(Number);
  if (isNaN(h) || isNaN(m)) return { hm: "--:--", ampm: "" };
  if (is24h) return { hm: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`, ampm: "" };
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return { hm: `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")}`, ampm: h >= 12 ? "PM" : "AM" };
}

function getWeatherIcon(code: number | null): { icon: string; label: string } {
  if (code === null) return { icon: "✨", label: "EID MORNING" };
  if (code === 0) return { icon: "☀️", label: "CLEAR SKY" };
  if (code <= 2) return { icon: "🌤️", label: "FAIR" };
  if (code === 3) return { icon: "☁️", label: "CLOUDY" };
  if (code <= 65) return { icon: "🌦️", label: "SHOWERS" };
  return { icon: "🌤️", label: "LOCAL" };
}

function subscribeSecond(cb: () => void) {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
}
const getClientSec = () => Math.floor(Date.now() / 1000);
const getServerSec = () => 0;

function HangingLanternSvg({
  className,
  color,
  delay = "0s",
}: {
  className?: string;
  color: string;
  delay?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 150"
      className={`eid-lantern-sway pointer-events-none select-none ${className ?? ""}`}
      style={{ animationDelay: delay }}
      aria-hidden="true"
    >
      <line x1="32" y1="0" x2="32" y2="44" stroke={color} strokeWidth="2" strokeOpacity="0.65" />
      <circle cx="32" cy="48" r="5" fill="none" stroke={color} strokeWidth="2" />
      <path d="M18 62 Q32 48 46 62 Z" fill={color} fillOpacity="0.85" />
      <rect
        x="16"
        y="62"
        width="32"
        height="48"
        rx="10"
        fill={color}
        fillOpacity="0.18"
        stroke={color}
        strokeWidth="2.2"
      />
      <ellipse cx="32" cy="86" rx="8" ry="14" fill="#fde68a" fillOpacity="0.55" />
      <path d="M18 110 L32 126 L46 110 Z" fill={color} fillOpacity="0.8" />
      <line x1="32" y1="126" x2="32" y2="142" stroke={color} strokeWidth="1.8" strokeOpacity="0.7" />
      <circle cx="32" cy="144" r="3" fill={color} />
    </svg>
  );
}

export function EidDisplayClient({ mosque, widget: initial, initialEidType, simulated }: Props) {
  const [widget, setWidget] = useState<EidDisplayWidget | null>(() =>
    readKioskWidgetCache(mosque.id, initial)
  );
  const epochSec = useSyncExternalStore(subscribeSecond, getClientSec, getServerSec);
  const rawNow = epochSec > 0 ? new Date(epochSec * 1000) : null;
  const mosqueTz = widget?.mosque.timezone ?? mosque.timezone;
  const now = rawNow ? getZonedWallDate(rawNow, mosqueTz) : null;
  const displayUrl = epochSec > 0 ? window.location.href : "";

  const eidCfg = widget?.mosque.config?.eid ?? {};
  const hijriAdjustDays = widget?.mosque.config?.regional?.hijriAdjust ?? 0;
  const autoDetectedEid = now ? detectEidDay(now, hijriAdjustDays) : null;

  const configuredType: EidType =
    initialEidType ??
    (eidCfg.screenMode === "force_adha"
      ? "adha"
      : eidCfg.screenMode === "force_fitr"
        ? "fitr"
        : autoDetectedEid ?? eidCfg.eidType ?? "fitr");

  const [eidOverride, setEidOverride] = useState<EidType | null>(null);
  const [lightOverride, setLightOverride] = useState<boolean | null>(null);
  const [sseLive, setSseLive] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [temp, setTemp] = useState<number | null>(null);
  const [wCode, setWCode] = useState<number | null>(null);

  const activeEid: EidType = eidOverride ?? configuredType;
  const isLight = lightOverride ?? widget?.mosque.config?.display?.theme === "light";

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
    const id = setInterval(fetchWeather, 5 * 60_000);
    return () => {
      clearTimeout(init);
      clearInterval(id);
    };
  }, [fetchWeather]);

  // Live SSE refresh + offline cache persistence so admin Eid changes survive power cycles
  useEffect(() => {
    if (initial) writeKioskWidgetCache(mosque.id, initial);
  }, [mosque.id, initial]);

  useEffect(() => {
    const refresh = async () => {
      try {
        const r = await fetch(`${API}/mosques/${mosque.id}/widget`);
        if (r.ok) {
          const next = (await r.json()).data as EidDisplayWidget;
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
        const payload = JSON.parse(e.data) as { type?: string };
        if (payload.type === "connected") setSseLive(true);
        else if (payload.type === "refresh") window.location.reload();
        else if (payload.type === "config-updated") refresh();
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
    onCycleTheme: () => setLightOverride((prev) => !(prev ?? isLight)),
  });

  // Build Eid Sessions (fallback gracefully to 07:30 & 09:00 sample when unconfigured so the display is always usable!)
  const configuredSessions: EidSession[] = [
    {
      index: 1,
      label: "1st Jama'ah",
      time: eidCfg.time1?.trim() ?? "",
      imam: eidCfg.imam1?.trim() || undefined,
      location: eidCfg.location1?.trim() || undefined,
    },
    {
      index: 2,
      label: "2nd Jama'ah",
      time: eidCfg.time2?.trim() ?? "",
      imam: eidCfg.imam2?.trim() || undefined,
      location: eidCfg.location2?.trim() || undefined,
    },
    {
      index: 3,
      label: "3rd Jama'ah",
      time: eidCfg.time3?.trim() ?? "",
      imam: eidCfg.imam3?.trim() || undefined,
      location: eidCfg.location3?.trim() || undefined,
    },
  ].filter((s) => timeToSeconds(s.time) > 0);

  const isSampleSchedule = configuredSessions.length === 0;
  const sessions: EidSession[] = isSampleSchedule
    ? [
        { index: 1, label: "1st Jama'ah", time: "07:30", location: "Main Prayer Hall" },
        { index: 2, label: "2nd Jama'ah", time: "09:00", location: "Main Hall & Courtyard" },
      ]
    : configuredSessions;

  const sessionState = now
    ? getNextEidSession(sessions, now)
    : { next: sessions[0] ? { ...sessions[0], secondsUntil: 0 } : null, completedIndexes: [], allCompleted: false };

  const countdown = sessionState.next ? formatCountdown(sessionState.next.secondsUntil) : "00:00:00";
  const [cH, cM, cS] = countdown.split(":");

  const is24h = widget?.mosque.config?.regional?.timeFormat === "24";
  const iqama24h = Boolean(widget?.mosque.config?.iqama?.always24h) || is24h;
  const offsets = widget?.mosque.config?.offsets ?? {};
  const iqamaCfg = widget?.mosque.config?.iqama ?? {};
  const iqamaEnabled = iqamaCfg.enabled !== false;

  const rawToday = widget?.today;
  const dailySlots = rawToday
    ? ([
        { key: "fajr", label: "FAJR", adhan: applyAdhanOffset(rawToday.fajr, offsets.fajr) },
        { key: "shuruq", label: "SHURUQ", adhan: applyAdhanOffset(rawToday.shuruq, offsets.shuruq) },
        { key: "dhuhr", label: "DHUHR", adhan: applyAdhanOffset(rawToday.dhuhr, offsets.dhuhr) },
        { key: "asr", label: "ASR", adhan: applyAdhanOffset(rawToday.asr, offsets.asr) },
        { key: "maghrib", label: "MAGHRIB", adhan: applyAdhanOffset(rawToday.maghrib, offsets.maghrib) },
        { key: "isha", label: "ISHA", adhan: applyAdhanOffset(rawToday.isha, offsets.isha) },
      ] as const)
    : [];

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
      .toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
      .toUpperCase();
    const hDate = applyHijriAdjust(now, hijriAdjustDays);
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
      // silent
    }
  }

  // Celebratory Adaptive Palette (Eid al-Fitr Royal Emerald | Eid al-Adha Imperial Burgundy | Daylight Ivory)
  const theme = isLight
    ? {
        bg: "radial-gradient(ellipse at 50% 0%, #fffdf7 0%, #f7f0e0 55%, #e8dcc2 100%)",
        cardBg: "rgba(255, 253, 248, 0.88)",
        subBg: "rgba(180, 128, 30, 0.08)",
        border: "rgba(180, 128, 30, 0.30)",
        gold: "#a87414",
        accent: activeEid === "fitr" ? "#0b6e4f" : "#991b1b",
        glow: activeEid === "fitr" ? "rgba(11, 110, 79, 0.18)" : "rgba(180, 83, 9, 0.18)",
        text: "#15211b",
        muted: "#57655e",
        headerBg: "rgba(255, 252, 245, 0.90)",
        footerBg: "rgba(250, 244, 231, 0.96)",
      }
    : activeEid === "adha"
      ? {
          bg: "radial-gradient(ellipse at 50% 8%, #471923 0%, #1d090f 56%, #0a0406 100%)",
          cardBg: "rgba(32, 11, 17, 0.80)",
          subBg: "rgba(244, 206, 114, 0.065)",
          border: "rgba(244, 206, 114, 0.30)",
          gold: "#f4ce72",
          accent: "#34d399",
          glow: "rgba(244, 206, 114, 0.28)",
          text: "#fdf8ee",
          muted: "rgba(253, 248, 238, 0.64)",
          headerBg: "rgba(24, 8, 12, 0.78)",
          footerBg: "rgba(18, 6, 9, 0.94)",
        }
      : {
          bg: "radial-gradient(ellipse at 50% 8%, #0d4b35 0%, #051f16 56%, #020c08 100%)",
          cardBg: "rgba(6, 28, 20, 0.80)",
          subBg: "rgba(242, 204, 108, 0.065)",
          border: "rgba(242, 204, 108, 0.30)",
          gold: "#f2cc6c",
          accent: "#34d399",
          glow: "rgba(242, 204, 108, 0.28)",
          text: "#fdf9f0",
          muted: "rgba(253, 249, 240, 0.64)",
          headerBg: "rgba(4, 20, 14, 0.78)",
          footerBg: "rgba(3, 15, 10, 0.94)",
        };

  const panelClass = isLight ? "kiosk-panel-light" : "kiosk-panel";
  const weather = getWeatherIcon(wCode);
  const logoUrl = widget?.mosque.logoUrl ?? mosque.logoUrl;
  const paymentUrl = widget?.mosque.paymentUrl ?? mosque.paymentUrl;
  const cityLabel = (widget?.mosque.city ?? mosque.city)?.toUpperCase() ?? "";
  const slug = mosque.slug ?? widget?.mosque.slug;
  const mobileUrl =
    epochSec > 0 && slug ? `${window.location.origin}/mosques/${slug}/mobile` : displayUrl;
  const qrTargetUrl = paymentUrl?.trim() ? paymentUrl : mobileUrl;
  const qrHeading =
    activeEid === "fitr"
      ? paymentUrl?.trim()
        ? "SCAN FOR FITRANA"
        : "EID MOBILE GUIDE"
      : paymentUrl?.trim()
        ? "SCAN FOR SADAQAH"
        : "EID MOBILE GUIDE";

  const eidTitleEn = activeEid === "adha" ? "EID AL-ADHA MUBARAK" : "EID AL-FITR MUBARAK";
  const eidTitleAr = activeEid === "adha" ? "عيد الأضحى المبارك" : "عيد الفطر المبارك";
  const sunnahList = activeEid === "adha" ? ADHA_SUNNAHS : FITR_SUNNAHS;
  const msgs = widget?.flashMessages ?? [];
  const marqueeText =
    msgs.length > 0
      ? `${eidTitleEn} · TAQABBALALLAHU MINNA WA MINKUM   ✦   ${msgs.map((m) => m.content).join("   ✦   ")}`
      : `${eidTitleEn} · TAQABBALALLAHU MINNA WA MINKUM   ✦   ${TAKBIRAT_TR}`;

  return (
    <div
      style={{ background: theme.bg, color: theme.text }}
      className={`relative min-h-screen lg:h-screen w-full flex flex-col overflow-y-auto lg:overflow-hidden select-none ${
        cursorHidden ? "cursor-none" : ""
      }`}
    >
      {simulated && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[260] inline-flex items-center gap-2 rounded-full border border-amber-400/60 bg-black/80 px-4 py-1 text-[11px] font-black tracking-[0.2em] uppercase text-amber-300 backdrop-blur-md shadow-xl">
          <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-400" />
          EID SCREEN PREVIEW · {activeEid === "adha" ? "EID AL-ADHA" : "EID AL-FITR"}
        </div>
      )}

      {/* Ambient Mashrabiya Lattice + Breathing Gold Glow + Hanging Festive Lanterns */}
      <div
        className={`absolute inset-0 pointer-events-none ${
          isLight ? "geometric-pattern opacity-45" : "geometric-pattern-dark opacity-55"
        }`}
      />
      <div
        className="kiosk-orb-animate absolute -top-[18vh] left-1/2 -translate-x-1/2 h-[48vh] w-[62vw] rounded-full blur-[120px] pointer-events-none"
        style={{ background: `radial-gradient(circle, ${theme.glow} 0%, transparent 72%)` }}
      />

      {/* Subtle Hanging Andalusian Gold Lanterns */}
      <HangingLanternSvg
        className="hidden lg:block fixed top-[6.5vh] left-[2.2vw] w-[3.4vw] opacity-70 z-10"
        color={theme.gold}
        delay="0s"
      />
      <HangingLanternSvg
        className="hidden lg:block fixed top-[6.5vh] right-[2.2vw] w-[3.4vw] opacity-70 z-10"
        color={theme.gold}
        delay="2.2s"
      />

      {/* ═══ ROW 1: ROYAL CELEBRATION HEADER ═══════════════════════════════════ */}
      <header
        className="relative z-20 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3 px-4 lg:px-[1.6vw] py-2 lg:py-[0.75vh] border-b backdrop-blur-xl shrink-0"
        style={{ borderColor: theme.border, background: theme.headerBg }}
      >
        {/* Left Mosque Identity */}
        <div className="flex items-center gap-3 min-w-0">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={mosque.name}
              className="h-10 w-10 lg:h-[4.6vh] lg:w-[4.6vh] object-contain rounded-xl bg-white/10 p-1 border border-white/15 shrink-0"
            />
          ) : (
            <Lottie3DIcon name="mosque" size={44} pedestal={false} />
          )}
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <h1 className="text-base lg:text-[1.6vw] font-black tracking-[0.03em] leading-none truncate">
                {mosque.name.toUpperCase()}
              </h1>
              {cityLabel && (
                <span className="hidden sm:inline text-xs lg:text-[0.95vw] font-bold" style={{ color: theme.gold }}>
                  · {cityLabel}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 mt-0.5 text-[10px] font-bold uppercase tracking-widest" style={{ color: theme.muted }}>
              {sseLive ? (
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <Wifi className="h-3 w-3" /> Live Sync
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-400">
                  <WifiOff className="h-3 w-3" /> Auto Sync
                </span>
              )}
              <span>· {activeEid === "adha" ? "10 Dhul Hijjah" : "1 Shawwal"} Special Board</span>
            </div>
          </div>
        </div>

        {/* Center Calligraphy Celebration Title */}
        <div className="flex items-center gap-3 mx-auto">
          <Sparkles className="h-4 w-4 lg:h-5 lg:w-5 eid-star-twinkle shrink-0" style={{ color: theme.gold }} />
          <div className="text-center leading-tight">
            <div
              className="font-arabic text-2xl lg:text-[2.1vw] font-bold leading-none"
              style={{ color: theme.gold }}
            >
              {eidTitleAr}
            </div>
            <div
              className="text-[11px] lg:text-[0.88vw] font-black tracking-[0.34em] uppercase mt-0.5"
              style={{ fontFamily: MONO, color: theme.accent }}
            >
              {eidTitleEn}
            </div>
          </div>
          <Sparkles
            className="h-4 w-4 lg:h-5 lg:w-5 eid-star-twinkle shrink-0"
            style={{ color: theme.gold, animationDelay: "1.4s" }}
          />
        </div>

        {/* Right Weather + Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            className="hidden md:flex items-center gap-2 rounded-2xl border px-3 py-1"
            style={{ borderColor: theme.border, background: theme.subBg }}
          >
            <Lottie3DIcon
              name={getWeatherLottieIcon(wCode, true)}
              size={38}
              pedestal={false}
            />
            <div className="leading-tight">
              <div className="text-xl lg:text-[1.6vw] leading-none" style={{ fontFamily: CLOCK, color: theme.gold }}>
                {temp !== null ? `${temp}°${tempUnit}` : "--°"}
              </div>
              <div className="text-[8px] font-bold tracking-[0.16em]" style={{ color: theme.muted }}>
                {weather.label}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 opacity-55 hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={() => setEidOverride(activeEid === "fitr" ? "adha" : "fitr")}
              title={`Switch to ${activeEid === "fitr" ? "Eid al-Adha" : "Eid al-Fitr"} View`}
              className="px-2.5 h-8 rounded-xl border text-[10px] font-black uppercase tracking-wider cursor-pointer"
              style={{ borderColor: theme.border, background: theme.subBg, color: theme.gold }}
            >
              {activeEid === "fitr" ? "Adha" : "Fitr"}
            </button>
            <button
              type="button"
              onClick={() => setLightOverride((prev) => !(prev ?? isLight))}
              title="Toggle Dark / Ivory Celebration Theme"
              className="flex h-8 w-8 items-center justify-center rounded-xl border cursor-pointer"
              style={{ borderColor: theme.border, background: theme.subBg }}
            >
              <Palette className="h-3.5 w-3.5" style={{ color: theme.gold }} />
            </button>
            {slug && (
              <Link
                href={`/mosques/${slug}`}
                title="Return to Regular Prayer Kiosk"
                className="flex h-8 w-8 items-center justify-center rounded-xl border"
                style={{ borderColor: theme.border, background: theme.subBg }}
              >
                <Tv className="h-3.5 w-3.5" />
              </Link>
            )}
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
              className="flex h-8 w-8 items-center justify-center rounded-xl border cursor-pointer"
              style={{ borderColor: theme.border, background: theme.subBg }}
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </header>

      {/* ═══ ROW 2: 2-ZONE CELEBRATORY EID HOROLOGY STAGE ══════════════════════ */}
      <main className="relative z-10 flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-[1.1vw] p-3 lg:p-[1.1vh] lg:px-[1.6vw]">
        {/* LEFT HERO (7 cols): MULTI-SESSION EID JAMA'AH BOARD + GIANT COUNTDOWN */}
        <section
          className={`lg:col-span-7 rounded-3xl border flex flex-col overflow-hidden ${panelClass}`}
          style={{
            background: theme.cardBg,
            borderColor: `${theme.gold}66`,
            boxShadow: `0 24px 64px -20px rgba(0,0,0,0.68), 0 0 42px -14px ${theme.glow}`,
          }}
        >
          <div
            className="h-[4px] w-full shrink-0"
            style={{ background: `linear-gradient(90deg, ${theme.gold}, ${theme.accent}, ${theme.gold})` }}
          />

          {/* Top Hero Title Strip */}
          <div
            className="flex items-center justify-between px-5 lg:px-[1.8vw] py-2.5 lg:py-[1vh] border-b shrink-0"
            style={{
              borderColor: theme.border,
              background: `linear-gradient(125deg, ${theme.glow} 0%, transparent 72%)`,
            }}
          >
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-0.5 text-[10px] lg:text-[0.75vw] font-black tracking-[0.22em] uppercase text-[#07110d]"
                  style={{ background: `linear-gradient(90deg, ${theme.gold}, #fae7ae)` }}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  EID PRAYER CONGREGATIONS
                </span>
                {isSampleSchedule && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border border-amber-400/40 text-amber-300">
                    Sample Times · Set in Admin Config
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-3 mt-1">
                <h2
                  className="font-black leading-none tracking-[0.04em]"
                  style={{ fontFamily: MONO, fontSize: "clamp(26px, 3vw, 60px)" }}
                >
                  SALAT AL-EID
                </h2>
                <span
                  className="font-arabic font-bold leading-none"
                  style={{ color: theme.gold, fontSize: "clamp(24px, 2.6vw, 54px)" }}
                >
                  صَلَاةُ الْعِيد
                </span>
              </div>
            </div>
            <div className="hidden sm:block shrink-0">
              <Lottie3DIcon name="lantern" size={62} />
            </div>
          </div>

          {/* Multi-Session Eid Jama'ah Cards */}
          <div
            className={`grid gap-3 px-5 lg:px-[1.8vw] py-3 lg:py-[1.3vh] border-b shrink-0 ${
              sessions.length === 1
                ? "grid-cols-1"
                : sessions.length === 2
                  ? "grid-cols-1 sm:grid-cols-2"
                  : "grid-cols-1 sm:grid-cols-3"
            }`}
            style={{ borderColor: theme.border }}
          >
            {sessions.map((s) => {
              const isNext = sessionState.next?.index === s.index;
              const isDone = sessionState.completedIndexes.includes(s.index);
              const tf = fmtTime(s.time, is24h);
              return (
                <div
                  key={s.index}
                  className="relative rounded-2xl border p-3.5 lg:p-[1.1vw] flex flex-col items-center justify-center text-center transition-all"
                  style={{
                    opacity: isDone ? 0.62 : 1,
                    borderColor: isNext ? theme.gold : theme.border,
                    background: isNext
                      ? isLight
                        ? "linear-gradient(155deg, rgba(242,204,108,0.28) 0%, rgba(255,253,248,0.95) 75%)"
                        : `linear-gradient(155deg, ${theme.glow} 0%, rgba(0,0,0,0.28) 80%)`
                      : theme.subBg,
                    boxShadow: isNext ? `0 0 34px -8px ${theme.glow}` : undefined,
                  }}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="text-xs lg:text-[0.88vw] font-black tracking-[0.22em] uppercase"
                      style={{ color: isNext ? theme.gold : theme.muted }}
                    >
                      {s.label}
                    </span>
                    {isNext && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[9px] lg:text-[0.62vw] font-black uppercase text-[#07110d]"
                        style={{ background: theme.gold }}
                      >
                        NEXT
                      </span>
                    )}
                    {isDone && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                  </div>

                  <div className="flex items-baseline justify-center gap-1.5 mt-1">
                    <span
                      className="leading-[0.88] tabular-nums kiosk-hero-clock-shadow"
                      style={{
                        fontFamily: CLOCK,
                        color: isNext ? theme.gold : theme.text,
                        fontSize:
                          sessions.length === 1
                            ? "clamp(64px, 8vw, 158px)"
                            : sessions.length === 2
                              ? "clamp(54px, 6.4vw, 128px)"
                              : "clamp(46px, 5.2vw, 104px)",
                      }}
                    >
                      {tf.hm}
                    </span>
                    {tf.ampm && (
                      <span
                        className="font-black"
                        style={{
                          color: isNext ? theme.gold : theme.muted,
                          fontSize: "clamp(14px, 1.5vw, 30px)",
                        }}
                      >
                        {tf.ampm}
                      </span>
                    )}
                  </div>

                  {(s.imam || s.location) && (
                    <div
                      className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] lg:text-[0.8vw] font-semibold"
                      style={{ color: theme.muted }}
                    >
                      {s.imam && (
                        <span className="inline-flex items-center gap-1">
                          <User className="h-3 w-3" style={{ color: theme.accent }} />
                          {s.imam}
                        </span>
                      )}
                      {s.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" style={{ color: theme.gold }} />
                          {s.location}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* GIANT COUNTDOWN TO NEXT EID JAMA'AH (or Celebratory Blessing After All Sessions) */}
          <div className="flex-1 flex flex-col items-center justify-center px-5 lg:px-[1.8vw] py-3 lg:py-[1.1vh] gap-2">
            {sessionState.next ? (
              <>
                <div
                  className="text-xs lg:text-[0.98vw] font-black tracking-[0.34em] uppercase"
                  style={{ color: theme.accent }}
                >
                  COUNTDOWN TO {sessionState.next.label.toUpperCase()} · TAKBIRAT IN PROGRESS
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
                          className="leading-none pb-4 opacity-40"
                          style={{ fontFamily: CLOCK, fontSize: "clamp(46px, 5.8vw, 118px)" }}
                        >
                          :
                        </span>
                      )}
                      <div
                        className={`text-center min-w-[82px] lg:min-w-[7.5vw] rounded-2xl border px-3 lg:px-[1vw] py-1.5 lg:py-[0.7vh] ${
                          isLight ? "kiosk-counter-tile-light" : "kiosk-counter-tile"
                        }`}
                        style={{ borderColor: theme.border, background: theme.subBg }}
                      >
                        <div
                          className="leading-[0.88] tabular-nums"
                          style={{
                            fontFamily: CLOCK,
                            color: theme.gold,
                            fontSize: "clamp(54px, 7.2vw, 146px)",
                          }}
                        >
                          {v}
                        </div>
                        <div
                          className="text-[10px] lg:text-[0.72vw] font-black tracking-[0.22em] mt-1"
                          style={{ color: theme.accent }}
                        >
                          {l}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="text-center space-y-2 py-2">
                <div className="flex items-center justify-center gap-4">
                  <Lottie3DIcon name="lantern" size={62} pedestal={false} />
                  <Lottie3DIcon name="crescent" size={68} pedestal={false} />
                  <Lottie3DIcon name="lantern" size={62} pedestal={false} />
                </div>
                <p
                  className="font-arabic text-4xl lg:text-[3.6vw] font-bold leading-relaxed"
                  style={{ color: theme.gold }}
                >
                  تَقَبَّلَ اللَّهُ مِنَّا وَمِنْكُمْ
                </p>
                <p
                  className="text-base lg:text-[1.45vw] font-black tracking-[0.22em] uppercase"
                  style={{ fontFamily: MONO, color: theme.accent }}
                >
                  TAQABBALALLAHU MINNA WA MINKUM
                </p>
                <p className="text-xs lg:text-[0.95vw]" style={{ color: theme.muted }}>
                  May Allah accept our fasting, prayers, and righteous deeds. Wishing you and your
                  family a blessed and joyful Eid!
                </p>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT HERO (5 cols): GIANT LIVE CLOCK + TAKBIRAT + EID ESSENTIAL GUIDE */}
        <section className="lg:col-span-5 flex flex-col gap-3 lg:gap-[0.95vh] min-h-0">
          {/* 1. Giant Live Sanctuary Clock + Hijri Date */}
          <div
            className={`rounded-3xl border px-5 lg:px-[1.5vw] py-3 lg:py-[1vh] flex flex-col justify-between shrink-0 ${panelClass}`}
            style={{ background: theme.cardBg, borderColor: theme.border }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs lg:text-[0.95vw] font-black tracking-[0.16em]" style={{ color: theme.gold }}>
                  {dayLabel || "EID DAY"} · <span style={{ color: theme.text }}>{gregDate}</span>
                </div>
                <div className="flex items-center gap-2 flex-wrap mt-0.5">
                  <span className="text-xs lg:text-[0.86vw] font-bold" style={{ color: theme.muted }}>
                    {hijriEn}
                  </span>
                  {hijriAr && (
                    <span className="font-arabic text-sm lg:text-[1.15vw] font-bold" style={{ color: theme.gold }}>
                      · {hijriAr}
                    </span>
                  )}
                </div>
              </div>
              <Lottie3DIcon
                name={activeEid === "adha" ? "mosque" : "crescent"}
                size={52}
                pedestal={false}
              />
            </div>

            <div className="flex items-end justify-center gap-2 pt-1.5">
              <div
                className="leading-[0.82] tracking-[0.03em] tabular-nums kiosk-hero-clock-shadow"
                style={{ fontFamily: CLOCK, fontSize: "clamp(68px, 9.6vw, 185px)" }}
              >
                {clockHM}
              </div>
              <div className="flex flex-col items-start gap-1 pb-1">
                <div
                  className="leading-none tabular-nums"
                  style={{ fontFamily: CLOCK, color: theme.accent, fontSize: "clamp(28px, 3.2vw, 64px)" }}
                >
                  :{secs}
                </div>
                {ampm && (
                  <span
                    className="rounded-lg border px-2 py-0.5 text-xs lg:text-[1vw] font-black"
                    style={{
                      borderColor: theme.border,
                      background: `${theme.accent}22`,
                      color: theme.accent,
                    }}
                  >
                    {ampm}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 2. Illuminated Takbirat al-Eid Card */}
          <div
            className={`rounded-3xl border px-4 lg:px-[1.4vw] py-3 lg:py-[1vh] text-center space-y-1.5 shrink-0 ${panelClass}`}
            style={{ background: theme.cardBg, borderColor: `${theme.gold}55` }}
          >
            <span
              className="inline-block text-[10px] lg:text-[0.68vw] font-black tracking-[0.28em] uppercase"
              style={{ color: theme.accent }}
            >
              ✦ TAKBIRAT AL-EID · RECITE TOGETHER ✦
            </span>
            <p
              className="font-arabic text-xl lg:text-[1.65vw] font-bold leading-relaxed"
              style={{ color: theme.gold }}
            >
              {TAKBIRAT_AR}
            </p>
            <p className="text-[11px] lg:text-[0.8vw] italic font-medium leading-snug" style={{ color: theme.muted }}>
              {TAKBIRAT_TR}
            </p>
          </div>

          {/* 3. Fitrana / Qurbani + Sunnahs & Venue Logistics Card */}
          <div
            className={`flex-1 min-h-0 rounded-3xl border px-4 lg:px-[1.4vw] py-3 lg:py-[1vh] flex flex-col justify-between gap-2 overflow-hidden ${panelClass}`}
            style={{ background: theme.cardBg, borderColor: theme.border }}
          >
            {/* Primary Fitrana (Fitr) or Qurbani (Adha) Callout */}
            <div
              className="rounded-2xl border px-3.5 py-2 flex items-center justify-between gap-3"
              style={{ borderColor: `${theme.gold}66`, background: `${theme.gold}18` }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <HeartHandshake className="h-5 w-5 shrink-0" style={{ color: theme.gold }} />
                <div className="min-w-0">
                  <div
                    className="text-[10px] lg:text-[0.68vw] font-black tracking-[0.2em] uppercase"
                    style={{ color: theme.gold }}
                  >
                    {activeEid === "fitr" ? "ZAKAT AL-FITR (FITRANA)" : "QURBANI / UDHIYAH REMINDER"}
                  </div>
                  <p className="text-xs lg:text-[0.86vw] font-bold truncate">
                    {activeEid === "fitr"
                      ? eidCfg.fitranaAmount?.trim()
                        ? `${eidCfg.fitranaAmount} · Must be paid before Eid Salah`
                        : "Fulfill Zakat al-Fitr for every household member before Eid Salah"
                      : eidCfg.qurbaniNote?.trim()
                        ? eidCfg.qurbaniNote
                        : "Begins after Eid Salah through sunset of 13th Dhul Hijjah"}
                  </p>
                </div>
              </div>
            </div>

            {/* Sunnahs of Eid Checklist */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {sunnahList.map((item) => (
                <div
                  key={item}
                  className="flex items-start gap-1.5 text-[11px] lg:text-[0.76vw] leading-snug"
                  style={{ color: theme.text }}
                >
                  <Sparkles className="h-3 w-3 shrink-0 mt-0.5" style={{ color: theme.accent }} />
                  <span>{item}</span>
                </div>
              ))}
            </div>

            {/* Venue / Parking / Entry Note */}
            {eidCfg.venueNote?.trim() && (
              <div
                className="rounded-xl border px-3 py-1.5 flex items-center gap-2 text-[11px] lg:text-[0.78vw] font-semibold"
                style={{ borderColor: theme.border, background: theme.subBg, color: theme.gold }}
              >
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{eidCfg.venueNote}</span>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* ═══ ROW 3: TODAY'S 5 DAILY PRAYERS & SHURUQ RIBBON ═══════════════════ */}
      {dailySlots.length > 0 && (
        <section
          className="relative z-10 grid grid-cols-3 sm:grid-cols-6 gap-2 lg:gap-[0.7vw] px-3 lg:px-[1.6vw] shrink-0"
          style={{ paddingBottom: "8vh" }}
        >
          {dailySlots.map((slot) => {
            const af = fmtTime(slot.adhan, is24h);
            const iqDetail =
              slot.key !== "shuruq"
                ? resolveIqamahDetail(slot.adhan, iqamaEnabled, iqamaCfg[slot.key] as RawIqamahValue)
                : null;
            const qf = iqDetail?.hasIqamah ? fmtTime(iqDetail.iqamaTime, iqama24h) : null;
            const isNight = slot.key === "fajr" || slot.key === "isha";
            return (
              <div
                key={slot.key}
                className={`rounded-2xl border px-2.5 py-1.5 flex items-center justify-between gap-2 ${panelClass}`}
                style={{ background: theme.cardBg, borderColor: theme.border }}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  {isNight ? (
                    <Moon className="h-3.5 w-3.5 shrink-0" style={{ color: theme.gold }} />
                  ) : (
                    <Sun className="h-3.5 w-3.5 shrink-0" style={{ color: theme.gold }} />
                  )}
                  <span className="text-[10px] lg:text-[0.76vw] font-black tracking-[0.12em] truncate">
                    {slot.label}
                  </span>
                </div>
                <div className="text-right leading-none shrink-0">
                  <div className="text-xl lg:text-[1.75vw] tabular-nums" style={{ fontFamily: CLOCK, color: theme.gold }}>
                    {af.hm}
                    {af.ampm && <span className="text-[9px] font-sans ml-0.5 opacity-75">{af.ampm}</span>}
                  </div>
                  {qf && (
                    <div className="text-[9px] lg:text-[0.64vw] font-bold" style={{ color: theme.accent }}>
                      Iq {qf.hm}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* ═══ ROW 4: CELEBRATORY QR & TAKBIRAT MARQUEE FOOTER ══════════════════ */}
      <footer
        className="fixed bottom-0 inset-x-0 z-20 flex items-stretch h-[7vh] min-h-[54px] border-t backdrop-blur-xl overflow-hidden"
        style={{ borderColor: theme.border, background: theme.footerBg }}
      >
        <div
          className="shrink-0 flex items-center gap-2.5 px-3 lg:px-[1.1vw] border-r"
          style={{ borderColor: theme.border }}
        >
          {qrTargetUrl ? (
            <div className="rounded-lg bg-white p-1 border border-black/10">
              <QRCodeSVG value={qrTargetUrl} size={36} bgColor="#ffffff" fgColor="#061611" level="M" />
            </div>
          ) : (
            <div className="h-9 w-9 rounded-lg bg-white/10" />
          )}
          <div className="hidden sm:block leading-tight">
            <div className="text-[10px] lg:text-[0.65vw] font-black tracking-[0.2em]" style={{ color: theme.gold }}>
              {qrHeading}
            </div>
            <div className="text-[10px] lg:text-[0.64vw]" style={{ color: theme.muted }}>
              {mosqueTz || "Eid Sanctuary"}
            </div>
          </div>
        </div>

        <div className="flex-1 flex items-center overflow-hidden px-4">
          <div className="marquee-track text-sm lg:text-[1.15vw] font-semibold tracking-[0.04em]">
            <span className="pr-24">{marqueeText}</span>
            <span className="pr-24" aria-hidden="true">
              {marqueeText}
            </span>
          </div>
        </div>

        <div
          className="hidden md:flex shrink-0 items-center px-4 lg:px-[1.1vw] border-l"
          style={{ borderColor: theme.border }}
        >
          <span
            className="text-[11px] lg:text-[0.75vw] font-black tracking-[0.3em] uppercase"
            style={{ color: theme.gold }}
          >
            EID MUBARAK
          </span>
        </div>
      </footer>

      <KioskShortcutsModal
        open={showShortcutsHelp}
        onClose={() => setShowShortcutsHelp(false)}
        surfaceLabel="Royal Andalusian Eid Display"
      />
    </div>
  );
}
