"use client";

import { useState, useEffect, useCallback, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  Accessibility,
  BookOpen,
  Calendar,
  Car,
  CheckCircle2,
  Droplets,
  LayoutGrid,
  MapPin,
  Maximize2,
  Megaphone,
  Minimize2,
  Moon,
  Palette,
  Radio,
  Smartphone,
  Sparkles,
  Sun,
  Sunrise,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Wind,
} from "lucide-react";
import {
  applyAdhanOffset,
  applyHijriAdjust,
  calculateQiblaBearing,
  computeKioskPhase,
  computeLinearMediaShowcase,
  computeSacredTimes,
  computeSolarProgress,
  DEFAULT_SHOWCASE_CONFIG,
  detectEidDay,
  formatCompassDirection,
  formatCountdown,
  formatDurationShort,
  getNextPrayer,
  rollFajrToTomorrow,
  getUpcomingEidCountdown,
  getZonedWallDate,
  resolveIqamahDetail,
  timeToSeconds,
  type AnnouncementShowcaseConfig,
  type EidType,
  type KioskPhaseMode,
  type KioskPhaseResult,
  type MediaAnnouncementItem,
  type NextPrayer,
  type RawIqamahValue,
} from "@/lib/display-utils";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { getWeatherLottieIcon } from "@/lib/lottie-3d-data";
import { playSanctuaryChime } from "@/lib/sanctuary-chime";
import { useKioskHardwareControls } from "@/lib/use-kiosk-hardware";
import { MediaAnnouncementOverlay } from "@/components/display/media-announcement-overlay";
import { EidDisplayClient, type EidConfigShape } from "./eid/eid-client";

// ── Types ───────────────────────────────────────────────────────────────────────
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

type WidgetAnnouncement = MediaAnnouncementItem;

interface WidgetEvent {
  id: string;
  title: string;
  description?: string | null;
  category?: string | null;
  startsAt: string;
  endsAt?: string | null;
  location?: string | null;
  imageUrl?: string | null;
}

interface WidgetData {
  mosque: {
    id: string;
    slug: string;
    name: string;
    city?: string;
    countryCode?: string;
    latitude?: number;
    longitude?: number;
    timezone: string;
    logoUrl?: string | null;
    paymentUrl?: string | null;
    associationName?: string | null;
    capacityMen?: number | null;
    capacityWomen?: number | null;
    facilities?: Record<string, boolean> | null;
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
        sound?: string;
        countdown?: boolean;
        displaySecs?: number;
        always24h?: boolean;
      };
      jumua?: {
        time1?: string;
        time2?: string;
        time3?: string;
        times?: string[];
        enabled?: boolean;
        summerTime?: boolean;
        blockScreen?: boolean;
        duration?: number;
        reminder?: boolean;
      };
      display?: {
        wallpaper?: string;
        bgImageUrl?: string;
        bgColor?: string;
        cityName?: boolean;
        logo?: boolean;
        footer?: boolean;
        prayersOnScreen?: boolean;
        blackScreen?: boolean;
        hijriDate?: boolean;
        temperature?: boolean;
        theme?: string;
      };
      durations?: {
        fajr?: number;
        dhuhr?: number;
        asr?: number;
        maghrib?: number;
        isha?: number;
      };
      content?: {
        closeAfterAthan?: boolean;
        invocationsAfterSunnah?: boolean;
        randomHadith?: boolean;
        dhikrDurationMins?: number;
        announcementShowcase?: AnnouncementShowcaseConfig;
      };
      eid?: EidConfigShape;
    };
  };
  scheduleMeta?: { source?: string | null; method?: string | null };
  today: PrayerDay | null;
  tomorrow: PrayerDay | null;
  flashMessages?: { content: string }[];
  announcements?: WidgetAnnouncement[];
  upcomingEvents?: WidgetEvent[];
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
  capacityMen?: number;
  capacityWomen?: number;
  facilities?: Record<string, boolean>;
}

interface Props {
  mosque: MosqueData;
  widget: WidgetData | null;
}

interface PrayerEntry {
  key: string;
  label: string;
  arabic: string;
  color: string;
  glow: string;
  isDark: boolean;
  adhan: string;
  iqamaTime: string;
  iqamaTag: string;
  hasIqamah: boolean;
  athanEnabled: boolean;
}

interface ThemePalette {
  id: string;
  label: string;
  isLight: boolean;
  bg: string;
  gold: string;
  green: string;
  cardBg: string;
  subCardBg: string;
  border: string;
  accentGlow: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  headerBg: string;
  footerBg: string;
}

// ── Constants & Themes ──────────────────────────────────────────────────────────
const PRE_JUMUA_SECS = 20 * 60;
const MONO = "var(--font-orbitron), 'Courier New', monospace";
const CLOCK = "var(--font-bebas), 'Bebas Neue', Impact, sans-serif";
const API = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";

const WALLPAPER_BG: Record<string, string> = {
  void: "radial-gradient(ellipse at 18% 12%, #0c2b20 0%, #050d0a 56%, #020504 100%)",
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

const THEME_PALETTES: Record<string, ThemePalette> = {
  default: {
    id: "default",
    label: "Andalusian Emerald",
    isLight: false,
    bg: "radial-gradient(ellipse at 18% 12%, #0c2f23 0%, #050f0c 58%, #020605 100%)",
    gold: "#e2bc67",
    green: "#22c55e",
    cardBg: "rgba(7, 22, 17, 0.78)",
    subCardBg: "rgba(255, 255, 255, 0.045)",
    border: "rgba(226, 188, 103, 0.24)",
    accentGlow: "rgba(16, 185, 129, 0.24)",
    textPrimary: "#f7f3ea",
    textSecondary: "rgba(247, 243, 234, 0.78)",
    textMuted: "rgba(247, 243, 234, 0.54)",
    headerBg: "rgba(4, 12, 9, 0.72)",
    footerBg: "rgba(4, 11, 8, 0.90)",
  },
  green: {
    id: "green",
    label: "Emerald Sanctuary",
    isLight: false,
    bg: "radial-gradient(ellipse at 20% 15%, #0b4a32 0%, #041e14 60%, #020c08 100%)",
    gold: "#e8c46d",
    green: "#34d399",
    cardBg: "rgba(6, 28, 20, 0.78)",
    subCardBg: "rgba(255, 255, 255, 0.05)",
    border: "rgba(52, 211, 153, 0.25)",
    accentGlow: "rgba(52, 211, 153, 0.28)",
    textPrimary: "#f6f3eb",
    textSecondary: "rgba(246, 243, 235, 0.80)",
    textMuted: "rgba(246, 243, 235, 0.55)",
    headerBg: "rgba(3, 18, 12, 0.74)",
    footerBg: "rgba(3, 16, 11, 0.92)",
  },
  blue: {
    id: "blue",
    label: "Midnight Dome",
    isLight: false,
    bg: "radial-gradient(ellipse at 20% 10%, #103263 0%, #07142b 60%, #030916 100%)",
    gold: "#eab95e",
    green: "#38bdf8",
    cardBg: "rgba(8, 20, 42, 0.80)",
    subCardBg: "rgba(255, 255, 255, 0.05)",
    border: "rgba(96, 165, 250, 0.24)",
    accentGlow: "rgba(56, 189, 248, 0.24)",
    textPrimary: "#f4f7fb",
    textSecondary: "rgba(244, 247, 251, 0.78)",
    textMuted: "rgba(244, 247, 251, 0.55)",
    headerBg: "rgba(5, 13, 28, 0.76)",
    footerBg: "rgba(4, 10, 22, 0.92)",
  },
  gold: {
    id: "gold",
    label: "Warm Mihrab",
    isLight: false,
    bg: "radial-gradient(ellipse at 25% 15%, #3d2608 0%, #170e04 60%, #090602 100%)",
    gold: "#f2c96b",
    green: "#34d399",
    cardBg: "rgba(24, 16, 7, 0.82)",
    subCardBg: "rgba(255, 235, 190, 0.055)",
    border: "rgba(242, 201, 107, 0.30)",
    accentGlow: "rgba(245, 158, 11, 0.26)",
    textPrimary: "#fbf6eb",
    textSecondary: "rgba(251, 246, 235, 0.80)",
    textMuted: "rgba(251, 246, 235, 0.56)",
    headerBg: "rgba(18, 12, 4, 0.78)",
    footerBg: "rgba(14, 9, 3, 0.92)",
  },
  classic: {
    id: "classic",
    label: "Classic Gold",
    isLight: false,
    bg: "radial-gradient(ellipse at 25% 15%, #362208 0%, #150e04 60%, #080602 100%)",
    gold: "#eab308",
    green: "#22c55e",
    cardBg: "rgba(18, 15, 8, 0.84)",
    subCardBg: "rgba(255, 235, 180, 0.05)",
    border: "rgba(234, 179, 8, 0.28)",
    accentGlow: "rgba(234, 179, 8, 0.22)",
    textPrimary: "#faf6ec",
    textSecondary: "rgba(250, 246, 236, 0.78)",
    textMuted: "rgba(250, 246, 236, 0.54)",
    headerBg: "rgba(14, 11, 5, 0.78)",
    footerBg: "rgba(10, 8, 3, 0.92)",
  },
  dark: {
    id: "dark",
    label: "Obsidian Night",
    isLight: false,
    bg: "radial-gradient(ellipse at 25% 15%, #161d1b 0%, #090b0b 60%, #040505 100%)",
    gold: "#dbb35c",
    green: "#10b981",
    cardBg: "rgba(12, 15, 16, 0.86)",
    subCardBg: "rgba(255, 255, 255, 0.045)",
    border: "rgba(255, 255, 255, 0.14)",
    accentGlow: "rgba(16, 185, 129, 0.18)",
    textPrimary: "#f5f5f4",
    textSecondary: "rgba(245, 245, 244, 0.78)",
    textMuted: "rgba(245, 245, 244, 0.52)",
    headerBg: "rgba(8, 10, 11, 0.80)",
    footerBg: "rgba(7, 9, 10, 0.94)",
  },
  minimal: {
    id: "minimal",
    label: "Nordic Slate",
    isLight: false,
    bg: "radial-gradient(ellipse at 30% 15%, #162338 0%, #0b111c 62%, #05080f 100%)",
    gold: "#e2c37a",
    green: "#38bdf8",
    cardBg: "rgba(11, 18, 30, 0.82)",
    subCardBg: "rgba(255, 255, 255, 0.045)",
    border: "rgba(148, 163, 184, 0.22)",
    accentGlow: "rgba(56, 189, 248, 0.22)",
    textPrimary: "#f8fafc",
    textSecondary: "rgba(248, 250, 252, 0.78)",
    textMuted: "rgba(248, 250, 252, 0.52)",
    headerBg: "rgba(8, 13, 22, 0.78)",
    footerBg: "rgba(6, 10, 18, 0.92)",
  },
  light: {
    id: "light",
    label: "Daylight Ivory",
    isLight: true,
    bg: "radial-gradient(ellipse at 18% 12%, #ffffff 0%, #f5efe2 56%, #e7decb 100%)",
    gold: "#a87920",
    green: "#0b6e4f",
    cardBg: "rgba(255, 253, 248, 0.84)",
    subCardBg: "rgba(11, 93, 67, 0.055)",
    border: "rgba(168, 121, 32, 0.26)",
    accentGlow: "rgba(11, 110, 79, 0.16)",
    textPrimary: "#10211a",
    textSecondary: "#32493f",
    textMuted: "#5e7268",
    headerBg: "rgba(255, 252, 245, 0.88)",
    footerBg: "rgba(250, 245, 234, 0.95)",
  },
};

const THEME_CYCLE_ORDER = ["default", "green", "blue", "gold", "dark", "light"] as const;

const PRAYER_CFG = [
  { key: "fajr", label: "FAJR", arabic: "الفجر", isDark: true, color: "#818cf8", glow: "rgba(129,140,248,0.28)" },
  { key: "dhuhr", label: "DHUHR", arabic: "الظهر", isDark: false, color: "#f59e0b", glow: "rgba(245,158,11,0.28)" },
  { key: "asr", label: "ASR", arabic: "العصر", isDark: false, color: "#fb923c", glow: "rgba(251,146,60,0.28)" },
  { key: "maghrib", label: "MAGHRIB", arabic: "المغرب", isDark: false, color: "#10b981", glow: "rgba(16,185,129,0.28)" },
  { key: "isha", label: "ISHA", arabic: "العشاء", isDark: true, color: "#a78bfa", glow: "rgba(167,139,250,0.28)" },
] as const;

const SPIRITUAL_WISDOM = [
  {
    badge: "QURANIC REFLECTION",
    arabic: "إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا",
    english: "Indeed, prayer has been decreed upon the believers a decree of specified times.",
    source: "Surah An-Nisa 4:103",
  },
  {
    badge: "PROPHETIC HADITH",
    arabic: "الصَّلَاةُ فِي جَمَاعَةٍ تَفْضُلُ صَلَاةَ الْفَذِّ بِسَبْعٍ وَعِشْرِينَ دَرَجَةً",
    english: "Prayer in congregation is twenty-seven degrees superior to praying alone.",
    source: "Sahih al-Bukhari & Muslim",
  },
  {
    badge: "SANCTUARY REMEMBRANCE",
    arabic: "أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ",
    english: "Unquestionably, by the remembrance of Allah do hearts find tranquility.",
    source: "Surah Ar-Ra'd 13:28",
  },
  {
    badge: "ROW ETIQUETTE",
    arabic: "أَقِيمُوا الصُّفُوفَ وَحَاذُوا بَيْنَ الْمَنَاكِبِ وَسُدُّوا الْخَلَلَ",
    english: "Straighten your rows, align shoulder to shoulder, and close the gaps gently.",
    source: "Sunan Abi Dawud",
  },
];

const POST_PRAYER_ADHKAR = [
  { arabic: "أَسْتَغْفِرُ اللَّهَ (×٣)", english: "I seek the forgiveness of Allah (3 times)" },
  {
    arabic: "اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ",
    english: "O Allah, You are Peace and from You comes peace. Blessed are You, O Possessor of majesty and honor.",
  },
  {
    arabic: "سُبْحَانَ اللَّهِ (٣٣) · الْحَمْدُ لِلَّهِ (٣٣) · اللَّهُ أَكْبَرُ (٣٣)",
    english: "Glory be to Allah (33) · Praise be to Allah (33) · Allah is the Greatest (33)",
  },
];

const DEFAULT_QUOTE =
  "Indeed, prayer has been decreed upon the believers a decree of specified times. — Surah An-Nisa 4:103   ✦   Please keep mobile phones silenced inside the prayer hall.";

// ── Utility Functions ───────────────────────────────────────────────────────────
function validTime(t: string | undefined): string | undefined {
  if (!t?.trim()) return undefined;
  return timeToSeconds(t) > 0 ? t : undefined;
}

function fmtTime(time: string | undefined, is24h: boolean): { hm: string; ampm: string } {
  if (!time?.includes(":")) return { hm: "--:--", ampm: "" };
  const [h, m] = time.split(":").map(Number);
  if (isNaN(h) || isNaN(m)) return { hm: "--:--", ampm: "" };
  if (is24h) return { hm: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`, ampm: "" };
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return { hm: `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")}`, ampm: h >= 12 ? "PM" : "AM" };
}

function getWeather(code: number | null, isDay?: boolean): { label: string; icon: string } {
  if (code === null) return { label: "LOCAL WEATHER", icon: "✦" };
  if (code === 0) return { label: "CLEAR SKY", icon: isDay === false ? "🌙" : "☀️" };
  if (code === 1) return { label: "MAINLY CLEAR", icon: isDay === false ? "✨" : "🌤️" };
  if (code === 2) return { label: "PARTLY CLOUDY", icon: "⛅" };
  if (code === 3) return { label: "OVERCAST", icon: "☁️" };
  if (code <= 48) return { label: "MISTY", icon: "🌫️" };
  if (code <= 55) return { label: "DRIZZLE", icon: "🌦️" };
  if (code <= 65) return { label: "RAIN", icon: "🌧️" };
  if (code <= 75) return { label: "SNOW", icon: "❄️" };
  if (code <= 82) return { label: "SHOWERS", icon: "🌦️" };
  return { label: "STORM", icon: "⛈️" };
}

function resolveSafeBgUrl(raw?: string): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (/^https?:\/\//.test(trimmed)) return trimmed;
  if (/^\/images\/[a-zA-Z0-9._/-]+$/.test(trimmed)) return trimmed;
  return "";
}

function computeBetweenPrayerProgress(zonedNow: Date, prayers: PrayerEntry[]): number {
  if (!prayers.length) return 0;
  const nowSec = zonedNow.getHours() * 3600 + zonedNow.getMinutes() * 60 + zonedNow.getSeconds();
  const secs = prayers.map((p) => timeToSeconds(p.adhan)).filter((s) => s >= 0);
  if (!secs.length) return 0;

  let prev = 0;
  let next = 86400;
  for (let i = 0; i < secs.length; i++) {
    if (secs[i] > nowSec) {
      next = secs[i];
      prev = i > 0 ? secs[i - 1] : 0;
      break;
    }
    if (i === secs.length - 1) {
      prev = secs[i];
      next = 86400 + secs[0];
    }
  }
  return Math.max(0, Math.min(100, ((nowSec - prev) / Math.max(1, next - prev)) * 100));
}

function subscribeSecond(cb: () => void) {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
}
const getClientSec = () => Math.floor(Date.now() / 1000);
const getServerSec = () => 0;

// ── Celestial Solar Horizon Arc Visualizer ──────────────────────────────────────
function CelestialArcWidget({
  isDaytime,
  arcProgress,
  phaseLabel,
  startLabel,
  endLabel,
  gold,
  green,
  isLight,
}: {
  isDaytime: boolean;
  arcProgress: number;
  phaseLabel: string;
  startLabel: string;
  endLabel: string;
  gold: string;
  green: string;
  isLight: boolean;
}) {
  const t = Math.max(0.02, Math.min(0.98, arcProgress));
  const x = (1 - t) * (1 - t) * 16 + 2 * (1 - t) * t * 150 + t * t * 284;
  const y = (1 - t) * (1 - t) * 74 + 2 * (1 - t) * t * -8 + t * t * 74;
  const orbColor = isDaytime ? "#fbbf24" : "#818cf8";
  const trackColor = isLight ? "rgba(16, 33, 26, 0.14)" : "rgba(255, 255, 255, 0.14)";

  return (
    <div className="w-full px-1">
      <div className="flex items-center justify-between text-[10px] xl:text-[0.68vw] font-bold tracking-[0.2em] uppercase mb-1">
        <span style={{ color: gold }}>{startLabel}</span>
        <span
          className="px-2 py-0.5 rounded-full text-[9px] xl:text-[0.62vw] font-black tracking-[0.2em]"
          style={{
            background: isDaytime ? "rgba(245,158,11,0.16)" : "rgba(129,140,248,0.18)",
            color: orbColor,
          }}
        >
          {phaseLabel}
        </span>
        <span style={{ color: green }}>{endLabel}</span>
      </div>

      <svg viewBox="0 0 300 84" className="w-full h-[42px] xl:h-[4.8vh] overflow-visible">
        <defs>
          <linearGradient id="kioskArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={gold} />
            <stop offset="50%" stopColor={orbColor} />
            <stop offset="100%" stopColor={green} />
          </linearGradient>
        </defs>
        <line x1="12" y1="74" x2="288" y2="74" stroke={trackColor} strokeDasharray="3 4" strokeWidth="1.2" />
        <path d="M 16 74 Q 150 -8 284 74" fill="none" stroke={trackColor} strokeWidth="2.4" strokeLinecap="round" />
        <path
          d="M 16 74 Q 150 -8 284 74"
          fill="none"
          stroke="url(#kioskArcGrad)"
          strokeWidth="3"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${Math.round(t * 100)} 100`}
        />
        <circle cx="16" cy="74" r="3.2" fill={gold} />
        <circle cx="284" cy="74" r="3.2" fill={green} />
        <circle cx={x} cy={y} r="13" fill={orbColor} fillOpacity="0.22" />
        <circle cx={x} cy={y} r="6.5" fill={orbColor} stroke="#ffffff" strokeWidth="1.8" />
      </svg>
    </div>
  );
}

// ── Simulation Watermark Pill ───────────────────────────────────────────────────
function SimulationBadge({ label }: { label: string }) {
  return (
    <div className="fixed top-4 right-4 z-[260] inline-flex items-center gap-2 rounded-full border border-amber-400/60 bg-black/80 px-4 py-1.5 text-xs font-black tracking-[0.2em] uppercase text-amber-300 backdrop-blur-md shadow-xl">
      <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-400" />
      LIVE CONFIG PREVIEW · {label}
    </div>
  );
}

// ── Fullscreen Autonomous State Overlays ────────────────────────────────────────

function AdhanCallingOverlay({
  prayer,
  athanSource,
  secondsRemaining,
  is24h,
  iqama24h,
  simulated,
}: {
  prayer: PrayerEntry;
  athanSource: string;
  secondsRemaining: number;
  is24h: boolean;
  iqama24h: boolean;
  simulated?: boolean;
}) {
  const af = fmtTime(prayer.adhan, is24h);
  const qf = fmtTime(prayer.iqamaTime, iqama24h);
  const mm = String(Math.floor(secondsRemaining / 60)).padStart(2, "0");
  const ss = String(secondsRemaining % 60).padStart(2, "0");

  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center px-8 text-center text-[#f5f2eb]"
      style={{
        background: `radial-gradient(circle at 50% 30%, ${prayer.glow} 0%, #071912 58%, #020705 100%)`,
      }}
    >
      {simulated && <SimulationBadge label="ADHAN CALLING" />}
      <div className="absolute inset-0 geometric-pattern-dark opacity-45 pointer-events-none" />
      <div className="relative z-10 flex flex-col items-center gap-6 max-w-4xl">
        <div className="flex items-center gap-5">
          <Lottie3DIcon name="adhan" size={124} />
          <Lottie3DIcon name="mosque" size={112} />
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/50 bg-amber-400/15 px-6 py-2 text-xs font-black tracking-[0.36em] uppercase text-amber-300 animate-pulse">
          <Volume2 className="h-4 w-4" />
          CALL TO PRAYER · ADHAN IN PROGRESS
        </div>
        <div className="space-y-2">
          <div
            className="font-arabic text-7xl lg:text-[7.5vw] font-bold leading-none"
            style={{ color: prayer.color, textShadow: `0 0 48px ${prayer.glow}` }}
          >
            {prayer.arabic}
          </div>
          <h1
            className="text-4xl lg:text-[4vw] font-black tracking-[0.32em] uppercase text-white"
            style={{ fontFamily: MONO }}
          >
            {prayer.label} ADHAN
          </h1>
        </div>

        <p className="font-arabic text-2xl lg:text-[2.2vw] text-amber-200/90">
          اللَّهُ أَكْبَرُ · حَيَّ عَلَى الصَّلَاةِ · حَيَّ عَلَى الْفَلَاحِ
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 w-full max-w-2xl">
          <div className="rounded-2xl border border-amber-400/35 bg-black/35 p-4 backdrop-blur-md">
            <div className="text-[11px] font-bold tracking-[0.26em] text-amber-300">ADHAN TIME</div>
            <div className="text-4xl lg:text-[3vw] leading-none text-white mt-1" style={{ fontFamily: CLOCK }}>
              {af.hm} <span className="text-sm text-amber-300">{af.ampm}</span>
            </div>
          </div>
          <div className="rounded-2xl border border-emerald-400/35 bg-black/35 p-4 backdrop-blur-md">
            <div className="text-[11px] font-bold tracking-[0.26em] text-emerald-300">IQAMAH TIME</div>
            <div className="text-4xl lg:text-[3vw] leading-none text-emerald-300 mt-1" style={{ fontFamily: CLOCK }}>
              {qf.hm} <span className="text-sm text-emerald-200">{qf.ampm}</span>
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-2xl border border-white/15 bg-black/35 p-4 backdrop-blur-md">
            <div className="text-[11px] font-bold tracking-[0.26em] text-white/60">ADHAN WINDOW</div>
            <div className="text-4xl lg:text-[3vw] leading-none text-white mt-1 tabular-nums" style={{ fontFamily: CLOCK }}>
              {mm}:{ss}
            </div>
          </div>
        </div>

        {athanSource && athanSource !== "None (silent)" && (
          <p className="text-xs font-semibold tracking-[0.2em] uppercase text-white/55">
            Mu&apos;adhin Preset: {athanSource}
          </p>
        )}
      </div>
    </div>
  );
}

function IqamahOverlay({
  state,
  is24h,
  iqama24h,
  simulated,
}: {
  state: KioskPhaseResult<PrayerEntry>;
  is24h: boolean;
  iqama24h: boolean;
  simulated?: boolean;
}) {
  const p = state.prayer!;
  const secs = state.secondsUntilIqamah ?? 0;
  const totalSecs = Math.max(60, timeToSeconds(p.iqamaTime) - timeToSeconds(p.adhan));
  const progress = Math.max(0, Math.min(1, (totalSecs - secs) / Math.max(1, totalSecs)));
  const af = fmtTime(p.adhan, is24h);
  const qf = fmtTime(p.iqamaTime, iqama24h);
  const mm = String(Math.floor(secs / 60)).padStart(2, "0");
  const ss = String(secs % 60).padStart(2, "0");
  const isUrgent = secs <= 30;
  const ringR = 128;
  const circ = 2 * Math.PI * ringR;
  const remaining = (1 - progress) * circ;

  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col lg:flex-row overflow-hidden text-[#f5f2eb]"
      style={{
        background: `radial-gradient(circle at 70% 50%, ${p.glow} 0%, #040907 58%, #020504 100%)`,
      }}
    >
      {simulated && <SimulationBadge label="IQAMAH COUNTDOWN" />}
      <div className="absolute inset-0 geometric-pattern-dark opacity-45 pointer-events-none" />

      <div className="relative z-10 lg:w-[42vw] flex flex-col items-center justify-center gap-6 px-8 py-8 lg:px-[3.5vw] lg:border-r border-white/10 bg-black/35 backdrop-blur-xl">
        <Lottie3DIcon name="clock" size={116} />

        <div className="text-center space-y-2">
          <div
            className="font-arabic text-6xl lg:text-[7.5vw] font-bold leading-none"
            style={{ color: p.color, textShadow: `0 0 48px ${p.glow}` }}
          >
            {p.arabic}
          </div>
          <div className="h-[2px] w-40 mx-auto bg-gradient-to-r from-transparent via-amber-400 to-transparent" />
          <div
            className="text-2xl lg:text-[2.6vw] font-black tracking-[0.42em] uppercase text-white"
            style={{ fontFamily: MONO }}
          >
            {p.label}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 w-full max-w-md">
          <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-center backdrop-blur-md">
            <div className="text-xs font-bold tracking-[0.28em] text-amber-300">ADHAN</div>
            <div className="text-4xl lg:text-[3.2vw] leading-none text-white mt-1" style={{ fontFamily: CLOCK }}>
              {af.hm} <span className="text-sm lg:text-[1.1vw] text-amber-300">{af.ampm}</span>
            </div>
          </div>
          <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-4 text-center backdrop-blur-md">
            <div className="text-xs font-bold tracking-[0.28em] text-emerald-300">IQAMAH</div>
            <div className="text-4xl lg:text-[3.2vw] leading-none text-white mt-1" style={{ fontFamily: CLOCK }}>
              {qf.hm} <span className="text-sm lg:text-[1.1vw] text-emerald-300">{qf.ampm}</span>
            </div>
          </div>
        </div>

        <p className="text-center text-sm italic text-white/65 max-w-sm">
          &ldquo;Straighten your rows and stand shoulder to shoulder.&rdquo;
        </p>
      </div>

      <div className="relative z-10 flex-1 flex flex-col items-center justify-center gap-6 py-8">
        <div
          className="inline-flex items-center gap-2.5 rounded-full border px-6 py-2 text-sm font-black tracking-[0.35em] uppercase backdrop-blur-md"
          style={{
            borderColor: isUrgent ? "rgba(239,68,68,0.6)" : `${p.color}55`,
            background: isUrgent ? "rgba(239,68,68,0.16)" : `${p.color}18`,
            color: isUrgent ? "#f87171" : p.color,
          }}
        >
          <Sparkles className="h-4 w-4" />
          {isUrgent ? "IQAMAH IMMINENT" : "IQAMAH IN"}
        </div>

        <div
          className={`relative flex items-center justify-center w-[280px] h-[280px] lg:w-[38vw] lg:h-[38vw] max-w-[520px] max-h-[520px] ${
            isUrgent ? "animate-pulse" : ""
          }`}
        >
          <svg viewBox="0 0 300 300" className="absolute inset-0 w-full h-full">
            {Array.from({ length: 60 }).map((_, i) => {
              const angle = (i / 60) * 2 * Math.PI - Math.PI / 2;
              const major = i % 5 === 0;
              const r1 = major ? 139 : 143;
              return (
                <line
                  key={i}
                  x1={150 + r1 * Math.cos(angle)}
                  y1={150 + r1 * Math.sin(angle)}
                  x2={150 + 148 * Math.cos(angle)}
                  y2={150 + 148 * Math.sin(angle)}
                  stroke={isUrgent ? "#ef4444" : p.color}
                  strokeOpacity={major ? 0.65 : 0.22}
                  strokeWidth={major ? 2.5 : 1}
                />
              );
            })}
            <circle cx="150" cy="150" r={ringR} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="11" />
            <circle
              cx="150"
              cy="150"
              r={ringR}
              fill="none"
              stroke={isUrgent ? "#ef4444" : p.color}
              strokeWidth="11"
              strokeLinecap="round"
              strokeDasharray={`${remaining} ${circ}`}
              transform="rotate(-90 150 150)"
              style={{
                transition: "stroke-dasharray 1s linear",
                filter: `drop-shadow(0 0 14px ${isUrgent ? "#ef4444" : p.color})`,
              }}
            />
          </svg>

          <div className="relative z-10 text-center">
            <div
              className="leading-none tabular-nums"
              style={{
                fontFamily: CLOCK,
                fontSize: "clamp(64px, 10.5vw, 165px)",
                color: isUrgent ? "#f87171" : "#ffffff",
                textShadow: `0 0 42px ${isUrgent ? "rgba(239,68,68,0.55)" : p.glow}`,
              }}
            >
              {mm}:{ss}
            </div>
            <div className="text-xs font-bold tracking-[0.35em] uppercase text-white/60 mt-2">
              MINUTES · SECONDS
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SilenceOverlay({
  prayer,
  secondsRemaining,
  simulated,
}: {
  prayer?: PrayerEntry;
  secondsRemaining?: number;
  simulated?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-[200] bg-[#020403] flex flex-col items-center justify-center gap-8 text-center px-8">
      {simulated && <SimulationBadge label="SILENCE PHONE SIGNAL" />}
      <div className="relative flex h-44 w-44 items-center justify-center rounded-full border-2 border-amber-400/40 bg-amber-400/10 shadow-[0_0_80px_rgba(219,179,92,0.22)]">
        <Lottie3DIcon name="silence-phone" size={142} pedestal={false} />
      </div>
      <div className="space-y-3">
        <h1 className="text-4xl lg:text-[5.2vw] font-black tracking-wider text-white leading-tight uppercase">
          Please Silence Your Phone
        </h1>
        {prayer && (
          <p className="text-xl lg:text-[2vw] font-bold tracking-[0.26em] text-amber-300 uppercase">
            {prayer.label} Congregation Is Beginning
          </p>
        )}
      </div>
      <p className="font-arabic text-2xl lg:text-[2.2vw] text-white/60">
        أَقِيمُوا الصُّفُوفَ وَسَدُّوا الْخَلَلَ
      </p>
      {typeof secondsRemaining === "number" && (
        <span className="text-xs font-mono uppercase tracking-[0.3em] text-white/35">
          Signal active · {secondsRemaining}s
        </span>
      )}
    </div>
  );
}

function PrayerDarkOverlay({
  prayer,
  secondsRemaining,
  simulated,
}: {
  prayer?: PrayerEntry;
  secondsRemaining?: number;
  simulated?: boolean;
}) {
  const minsLeft =
    typeof secondsRemaining === "number" ? Math.max(1, Math.ceil(secondsRemaining / 60)) : null;
  return (
    <div className="fixed inset-0 z-[200] bg-[#010202] flex flex-col items-center justify-center gap-5 text-center px-8">
      {simulated && <SimulationBadge label="BLACK SCREEN DURING PRAYER" />}
      <div className="opacity-20">
        <Lottie3DIcon name="mosque" size={140} pedestal={false} />
      </div>
      {prayer && (
        <div
          className="text-3xl lg:text-[4vw] font-black tracking-[0.22em] text-white/35 uppercase"
          style={{ fontFamily: MONO }}
        >
          {prayer.label}
        </div>
      )}
      <p className="text-sm lg:text-[1.4vw] font-bold tracking-[0.35em] text-amber-400/45 uppercase">
        Congregational Prayer In Progress
      </p>
      {minsLeft !== null && (
        <span className="text-xs font-mono tracking-[0.25em] text-white/25 uppercase">
          Display resumes in ~{minsLeft} min
        </span>
      )}
    </div>
  );
}

function PostPrayerDhikrOverlay({
  prayer,
  simulated,
}: {
  prayer?: PrayerEntry;
  simulated?: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-[190] flex flex-col items-center justify-center px-8 py-10 text-center text-[#f5f2eb]"
      style={{
        background: "radial-gradient(circle at 50% 20%, #0d3a2a 0%, #05140e 60%, #020806 100%)",
      }}
    >
      {simulated && <SimulationBadge label="POST-PRAYER DHIKR" />}
      <div className="absolute inset-0 geometric-pattern-dark opacity-40 pointer-events-none" />
      <div className="relative z-10 max-w-5xl w-full space-y-6">
        <div className="flex flex-col items-center gap-2">
          <Lottie3DIcon name="tasbih" size={96} pedestal={false} />
          <span className="text-xs font-black tracking-[0.36em] uppercase text-emerald-300">
            INVOCATIONS AFTER {prayer?.label ?? "PRAYER"} · ADHKAR
          </span>
        </div>

        <div className="space-y-4">
          {POST_PRAYER_ADHKAR.map((dhikr) => (
            <div
              key={dhikr.arabic}
              className="rounded-2xl border border-amber-400/25 bg-black/35 px-6 py-4 backdrop-blur-md space-y-1.5"
            >
              <p className="font-arabic text-2xl lg:text-[2.1vw] font-bold text-amber-300 leading-relaxed">
                {dhikr.arabic}
              </p>
              <p className="text-xs lg:text-base text-white/75">{dhikr.english}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function JumuaOverlay({
  isPre,
  jumuaTime,
  is24h,
  mosqueName,
  simulated,
}: {
  isPre: boolean;
  jumuaTime?: string;
  is24h: boolean;
  mosqueName: string;
  simulated?: boolean;
}) {
  const jf = fmtTime(jumuaTime, is24h);
  return (
    <div
      className="fixed inset-0 z-[195] flex flex-col items-center justify-center gap-6 px-10 text-center text-white"
      style={{
        background: isPre
          ? "radial-gradient(circle at 50% 30%, #0e3827 0%, #05120d 60%, #020605 100%)"
          : "#020303",
      }}
    >
      {simulated && <SimulationBadge label={isPre ? "PRE-JUMU'AH REMINDER" : "JUMU'AH BLOCK SCREEN"} />}
      <div className="absolute inset-0 geometric-pattern-dark opacity-35 pointer-events-none" />
      <div className="relative z-10 flex flex-col items-center gap-5 max-w-4xl">
        <Lottie3DIcon name="lantern" size={110} />
        <p className="text-xs font-bold tracking-[0.45em] uppercase text-amber-300">
          Friday · {mosqueName}
        </p>
        <h1
          className="text-5xl lg:text-[6vw] font-black tracking-[0.12em] text-amber-300 leading-none"
          style={{ fontFamily: MONO }}
        >
          JUMU&apos;AH
        </h1>
        {isPre && jumuaTime ? (
          <div className="flex items-baseline gap-3">
            <span className="text-7xl lg:text-[9vw] leading-none text-emerald-400" style={{ fontFamily: CLOCK }}>
              {jf.hm}
            </span>
            {jf.ampm && <span className="text-2xl lg:text-[2.4vw] font-bold text-emerald-300">{jf.ampm}</span>}
          </div>
        ) : (
          <p className="text-xl lg:text-[2vw] font-bold tracking-[0.28em] text-white/75 uppercase">
            Khutbah &amp; Friday Prayer In Progress
          </p>
        )}
        <p className="text-base italic text-white/65 max-w-2xl leading-relaxed">
          &ldquo;O you who believe! When the call is proclaimed for prayer on Friday, hasten to the
          remembrance of Allah.&rdquo; — Surah Al-Jumu&apos;ah 62:9
        </p>
      </div>
    </div>
  );
}

function FlashBroadcastOverlay({
  message,
  total,
  current,
  simulated,
}: {
  message: string;
  total: number;
  current: number;
  simulated?: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-[180] flex flex-col items-center justify-center px-[8vw] text-center text-white"
      style={{
        background: "radial-gradient(circle at 50% 25%, #0e3d2b 0%, #04150f 65%, #020806 100%)",
      }}
    >
      {simulated && <SimulationBadge label="LIVE FLASH BROADCAST" />}
      <div className="absolute inset-0 geometric-pattern-dark opacity-45 pointer-events-none" />
      <div className="relative z-10 flex flex-col items-center gap-6 max-w-5xl rounded-3xl border border-amber-400/40 bg-black/45 p-10 backdrop-blur-2xl shadow-2xl">
        <Lottie3DIcon name="media-reel" size={110} />
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/50 bg-amber-400/15 px-5 py-1.5 text-xs font-black tracking-[0.4em] text-amber-300 uppercase">
          <Megaphone className="h-4 w-4" />
          Live Sanctuary Broadcast
        </div>
        <p className="text-3xl lg:text-[4.2vw] font-black leading-tight text-white">{message}</p>
        {total > 1 && (
          <div className="flex gap-2.5 pt-2">
            {Array.from({ length: total }).map((_, i) => (
              <span
                key={i}
                className={`h-2.5 rounded-full transition-all duration-300 ${
                  i === current - 1 ? "w-8 bg-amber-400" : "w-2.5 bg-white/25"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main Flagship 4K Informative Smart Mosque Kiosk ─────────────────────────────
export function DisplayClient({ mosque, widget: initial }: Props) {
  const cacheKey = `mawaqit:kiosk-cache:${mosque.id}`;
  const [widget, setWidget] = useState<WidgetData | null>(() => {
    if (initial) return initial;
    if (typeof window === "undefined") return null;
    try {
      const cached = window.localStorage.getItem(cacheKey);
      return cached ? (JSON.parse(cached) as WidgetData) : null;
    } catch {
      return null;
    }
  });
  const epochSec = useSyncExternalStore(subscribeSecond, getClientSec, getServerSec);
  const rawNow = epochSec > 0 ? new Date(epochSec * 1000) : null;
  const mosqueTz = widget?.mosque.timezone ?? mosque.timezone;
  const now = rawNow ? getZonedWallDate(rawNow, mosqueTz) : null;
  const displayUrl = epochSec > 0 ? window.location.href : "";
  const simParam =
    epochSec > 0 ? new URLSearchParams(window.location.search).get("simulate") : null;
  const simAnnId =
    epochSec > 0 ? new URLSearchParams(window.location.search).get("annId") : null;

  const [weatherData, setWeatherData] = useState<{
    temp: number | null;
    feelsLike: number | null;
    humidity: number | null;
    code: number | null;
    isDay?: boolean;
  }>({ temp: null, feelsLike: null, humidity: null, code: null });

  const [sseConnected, setSseConnected] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [themeOverride, setThemeOverride] = useState<string | null>(null);

  const [showFlash, setShowFlash] = useState(false);
  const [urgentMessage, setUrgentMessage] = useState<string | null>(null);
  const [flashIndex, setFlashIndex] = useState(0);
  const [hubSlideIndex, setHubSlideIndex] = useState(0);
  const [forcedAnn, setForcedAnn] = useState<{
    announcementId?: string;
    startedAtEpoch: number;
    durationSec: number;
  } | null>(null);
  const [dismissedCycleSlot, setDismissedCycleSlot] = useState<string | null>(null);

  const refreshRef = useRef<() => void>(() => {});
  const pendingFlashRef = useRef(false);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevMode = useRef<KioskPhaseMode>("NORMAL");

  const triggerFlashWindow = useCallback((customMessage?: string) => {
    setUrgentMessage(customMessage ?? null);
    setFlashIndex(0);
    setShowFlash(true);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => {
      setShowFlash(false);
      setUrgentMessage(null);
    }, 22_000);
  }, []);

  const refreshWidget = useCallback(async () => {
    try {
      const r = await fetch(`${API}/mosques/${mosque.id}/widget`);
      if (r.ok) {
        const nextWidget = (await r.json()).data as WidgetData;
        setWidget(nextWidget);
        try {
          window.localStorage.setItem(cacheKey, JSON.stringify(nextWidget));
        } catch {
          // ignore quota errors
        }
        if (pendingFlashRef.current) {
          pendingFlashRef.current = false;
          if ((nextWidget?.flashMessages ?? []).length > 0) {
            triggerFlashWindow();
          }
        }
      }
    } catch {
      // resilient offline cache retention
    }
  }, [mosque.id, cacheKey, triggerFlashWindow]);

  useEffect(() => {
    if (!initial) return;
    try {
      window.localStorage.setItem(cacheKey, JSON.stringify(initial));
    } catch {
      // ignore
    }
  }, [initial, cacheKey]);

  useEffect(() => {
    refreshRef.current = refreshWidget;
  }, [refreshWidget]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  // Real-time SSE sync + remote broadcast receiver
  useEffect(() => {
    const source = new EventSource(`${API}/mosques/${mosque.id}/stream`);
    source.onopen = () => setSseConnected(true);
    source.onerror = () => setSseConnected(false);
    source.onmessage = (e) => {
      try {
        const payload = JSON.parse(e.data) as {
          type?: string;
          message?: string;
          announcementId?: string;
        };
        if (payload.type === "connected") {
          setSseConnected(true);
        } else if (payload.type === "flash-now" && payload.message) {
          triggerFlashWindow(payload.message);
          refreshRef.current();
        } else if (payload.type === "play-announcement") {
          setForcedAnn({
            announcementId: payload.announcementId,
            startedAtEpoch: Math.floor(Date.now() / 1000),
            durationSec: 25,
          });
          refreshRef.current();
        } else if (payload.type === "refresh") {
          window.location.reload();
        } else if (payload.type === "config-updated") {
          pendingFlashRef.current = true;
          refreshRef.current();
        }
      } catch {
        // ignore malformed frames
      }
    };
    return () => {
      source.close();
      setSseConnected(false);
    };
  }, [mosque.id, triggerFlashWindow]);

  useEffect(() => {
    const id = setInterval(() => refreshRef.current(), 30_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshRef.current();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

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

  const { cursorHidden, showShortcutsHelp, closeShortcutsHelp } = useKioskHardwareControls({
    onToggleFullscreen: toggleFullscreen,
    onCycleTheme: () => {
      const currentKey = themeOverride ?? widget?.mosque.config?.display?.theme ?? "default";
      const idx = THEME_CYCLE_ORDER.indexOf(currentKey as (typeof THEME_CYCLE_ORDER)[number]);
      setThemeOverride(THEME_CYCLE_ORDER[(idx + 1) % THEME_CYCLE_ORDER.length]);
    },
    onToggleSound: () => setSoundEnabled((v) => !v),
    onDismissOverlay: () => setForcedAnn(null),
  });

  // Rich Open-Meteo telemetry
  const tempUnit = (widget?.mosque.config?.regional?.tempUnit ?? "C") as "C" | "F";
  const lat = widget?.mosque.latitude ?? mosque.latitude;
  const lng = widget?.mosque.longitude ?? mosque.longitude;

  const fetchWeather = useCallback(async () => {
    const unit = tempUnit === "F" ? "fahrenheit" : "celsius";
    try {
      const r = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day&temperature_unit=${unit}`
      );
      const j = await r.json();
      if (j.current) {
        setWeatherData({
          temp: j.current.temperature_2m != null ? Math.round(j.current.temperature_2m) : null,
          feelsLike:
            j.current.apparent_temperature != null
              ? Math.round(j.current.apparent_temperature)
              : null,
          humidity:
            j.current.relative_humidity_2m != null
              ? Math.round(j.current.relative_humidity_2m)
              : null,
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

  // ── Apply ALL Configuration Sections ──────────────────────────────────────────
  const cfg = widget?.mosque.config;
  const offsets = cfg?.offsets ?? {};
  const athanCfg = cfg?.athan ?? {};
  const iqamaCfg = cfg?.iqama ?? {};
  const jumuaCfg = cfg?.jumua;
  const durCfg = cfg?.durations ?? {};
  const contentCfg = cfg?.content ?? {};
  const dispCfg = cfg?.display;
  const eidCfg = cfg?.eid ?? {};

  // Apply manual Adhan ±minute offsets cleanly to today & tomorrow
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

  const iqamaEnabled = iqamaCfg.enabled !== false;
  const iqamaCountdownEnabled = iqamaCfg.countdown !== false;
  const silenceDisplaySecs =
    typeof iqamaCfg.displaySecs === "number" && iqamaCfg.displaySecs >= 5
      ? iqamaCfg.displaySecs
      : 15;
  const is24h = cfg?.regional?.timeFormat === "24";
  const iqama24h = Boolean(iqamaCfg.always24h) || is24h;
  const hijriAdjustDays = cfg?.regional?.hijriAdjust ?? 0;

  const msgs = widget?.flashMessages ?? [];
  const announcements = widget?.announcements ?? [];
  const upcomingEvents = widget?.upcomingEvents ?? [];

  const athanEnabledMap: Record<string, boolean> = {
    fajr: athanCfg.fajrEnabled !== false,
    dhuhr: athanCfg.dhuhrEnabled !== false,
    asr: athanCfg.asrEnabled !== false,
    maghrib: athanCfg.maghribEnabled !== false,
    isha: athanCfg.ishaEnabled !== false,
  };

  const prayers: PrayerEntry[] = today
    ? PRAYER_CFG.map((pc) => {
        const adhan = today[pc.key as keyof PrayerDay] as string;
        const { iqamaTime, iqamaTag, hasIqamah } = resolveIqamahDetail(
          adhan,
          iqamaEnabled,
          iqamaCfg[pc.key] as RawIqamahValue
        );
        return {
          ...pc,
          adhan,
          iqamaTime,
          iqamaTag,
          hasIqamah,
          athanEnabled: athanEnabledMap[pc.key],
        };
      })
    : [];

  const showBlackScreen = dispCfg?.blackScreen !== false;

  const displayState: KioskPhaseResult<PrayerEntry> =
    now && prayers.length
      ? computeKioskPhase(now, prayers, {
          preAdhanMins: athanCfg.preAdhanMins ?? 10,
          athanDurationMins: athanCfg.duration ?? 3,
          iqamaCountdownEnabled,
          silenceDisplaySecs,
          blackScreenEnabled: showBlackScreen,
          prayerDurations: {
            fajr: durCfg.fajr ?? 15,
            dhuhr: durCfg.dhuhr ?? 12,
            asr: durCfg.asr ?? 12,
            maghrib: durCfg.maghrib ?? 10,
            isha: durCfg.isha ?? 15,
          },
          invocationsAfterSunnah: Boolean(contentCfg.invocationsAfterSunnah),
          dhikrDurationMins: contentCfg.dhikrDurationMins ?? 5,
        })
      : { mode: "NORMAL" };

  useEffect(() => {
    if (displayState.mode !== prevMode.current) {
      const allowSound =
        soundEnabled &&
        iqamaCfg.sound !== "None (silent)" &&
        athanCfg.source !== "None (silent)";
      if (
        allowSound &&
        (displayState.mode === "ADHAN_CALLING" ||
          displayState.mode === "IQAMAH_COUNTDOWN" ||
          displayState.mode === "SILENCE")
      ) {
        playSanctuaryChime((iqamaCfg.sound as string) || "Gentle Chime");
      }
      if (
        displayState.mode === "NORMAL" &&
        (prevMode.current === "PRAYER_DARK" || prevMode.current === "POST_PRAYER_DHIKR")
      ) {
        refreshRef.current();
      }
      prevMode.current = displayState.mode;
    }
  }, [displayState.mode, soundEnabled, iqamaCfg.sound, athanCfg.source]);

  // Respect content.closeAfterAthan & content.randomHadith
  const hideAnnouncementsNow =
    contentCfg.closeAfterAthan !== false &&
    (displayState.mode === "PRE_ADHAN" || displayState.mode === "ADHAN_CALLING");
  const showWisdomSlides = contentCfg.randomHadith !== false || announcements.length === 0;

  type HubSlide =
    | { kind: "announcement"; item: WidgetAnnouncement }
    | { kind: "events"; items: WidgetEvent[] }
    | { kind: "wisdom"; item: (typeof SPIRITUAL_WISDOM)[number] };

  const hubSlides: HubSlide[] = [
    ...(!hideAnnouncementsNow
      ? announcements.map((item) => ({ kind: "announcement" as const, item }))
      : []),
    ...(upcomingEvents.length > 0
      ? [{ kind: "events" as const, items: upcomingEvents.slice(0, 3) }]
      : []),
    ...(showWisdomSlides
      ? SPIRITUAL_WISDOM.slice(0, announcements.length > 0 ? 2 : 4).map((item) => ({
          kind: "wisdom" as const,
          item,
        }))
      : []),
  ];

  useEffect(() => {
    if (!showFlash || urgentMessage || msgs.length <= 1) return;
    const id = setInterval(() => setFlashIndex((i) => (i + 1) % msgs.length), 4_500);
    return () => clearInterval(id);
  }, [showFlash, urgentMessage, msgs.length]);

  useEffect(() => {
    if (hubSlides.length <= 1) return;
    const id = setInterval(() => setHubSlideIndex((i) => (i + 1) % hubSlides.length), 11_000);
    return () => clearInterval(id);
  }, [hubSlides.length]);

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
      // fallback
    }
  }

  const tFajr = adjustedTomorrowFajr ? { fajr: adjustedTomorrowFajr } : null;
  const nextPray: NextPrayer | null =
    today && now
      ? getNextPrayer(
          prayers.map((p) => ({ key: p.key, label: p.label, adhan: p.adhan })),
          now,
          tFajr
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
  const progressPct = now ? computeBetweenPrayerProgress(now, prayers) : 0;

  const tomorrowFajrDelta =
    today?.fajr && adjustedTomorrowFajr
      ? Math.round((timeToSeconds(adjustedTomorrowFajr) - timeToSeconds(today.fajr)) / 60)
      : null;

  const customImsakMins =
    typeof eidCfg.imsak === "number" && eidCfg.imsak > 0 ? eidCfg.imsak : 10;
  const sacredTimes = today
    ? computeSacredTimes(today, adjustedTomorrowFajr, customImsakMins)
    : null;
  const solarArc =
    now && today?.shuruq && today?.maghrib
      ? computeSolarProgress(now, today.shuruq, today.maghrib)
      : null;

  const qiblaDeg = calculateQiblaBearing(lat, lng);
  const qiblaDir = formatCompassDirection(qiblaDeg);

  // Jumu'ah times (respecting summerTime shift when Dhuhr > 12:05)
  const rawJumuaTimes = [
    ...(jumuaCfg?.times ?? []),
    validTime(jumuaCfg?.time1),
    validTime(jumuaCfg?.time2),
    validTime(jumuaCfg?.time3),
  ].filter((v, idx, arr): v is string => Boolean(v) && arr.indexOf(v) === idx);
  const effectiveJumuaTimes =
    rawJumuaTimes.length > 0 ? rawJumuaTimes : today?.dhuhr ? [today.dhuhr] : [];

  // Configured Eid prayer slots & Taraweeh time
  const eidTimes = [validTime(eidCfg.time1), validTime(eidCfg.time2), validTime(eidCfg.time3)].filter(
    (v): v is string => Boolean(v)
  );
  const taraweehTime = validTime(eidCfg.taraweehTime);
  const upcomingEid = now ? getUpcomingEidCountdown(now, hijriAdjustDays) : null;

  const isRamadan =
    simParam === "ramadan" ||
    (() => {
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
  const isIftarNext = isRamadan && (nextPray?.key === "maghrib" || simParam === "ramadan");

  // Display config & adaptive theme
  const configuredThemeKey = dispCfg?.theme ?? "default";
  const activeThemeKey = themeOverride ?? configuredThemeKey;
  const palette = THEME_PALETTES[activeThemeKey] ?? THEME_PALETTES.default;
  const safeBgImageUrl = resolveSafeBgUrl(dispCfg?.bgImageUrl);
  const bgColorCfg = dispCfg?.bgColor ?? "";
  const wallpaper = dispCfg?.wallpaper ?? "void";

  const showCityName = dispCfg?.cityName !== false;
  const showLogo = dispCfg?.logo !== false;
  const showFooter = dispCfg?.footer !== false;
  const showPrayerBar = dispCfg?.prayersOnScreen !== false;
  const showHijriDate = dispCfg?.hijriDate !== false;
  const showTemperature = dispCfg?.temperature !== false;

  const isPreAdhan = displayState.mode === "PRE_ADHAN";
  const weather = getWeather(weatherData.code, weatherData.isDay);
  const cityLabel =
    (widget?.mosque.city ?? mosque.city)?.toUpperCase() ??
    mosqueTz?.split("/")[1]?.replace(/_/g, " ").toUpperCase() ??
    "";
  const logoUrl = widget?.mosque.logoUrl ?? mosque.logoUrl;
  const paymentUrl = widget?.mosque.paymentUrl ?? mosque.paymentUrl;
  const associationName = widget?.mosque.associationName ?? mosque.associationName;
  const facilities = widget?.mosque.facilities ?? mosque.facilities ?? {};
  const capacityMen = widget?.mosque.capacityMen ?? mosque.capacityMen ?? 0;
  const capacityWomen = widget?.mosque.capacityWomen ?? mosque.capacityWomen ?? 0;

  const tickerText =
    msgs.length > 0 ? msgs.map((m) => m.content).join("   ✦   ") : DEFAULT_QUOTE;
  const mobileSlug = mosque.slug ?? widget?.mosque.slug;
  const mobileUrl =
    epochSec > 0 && mobileSlug ? `${window.location.origin}/mosques/${mobileSlug}/mobile` : displayUrl;
  const qrTargetUrl = paymentUrl?.trim() ? paymentUrl : mobileUrl;
  const qrLabel = paymentUrl?.trim() ? "SCAN TO DONATE" : "MOBILE VIEW";
  const activeSlide = hubSlides[hubSlideIndex % Math.max(1, hubSlides.length)];

  // Friday Jumu'ah screens
  const preJumuaTime =
    now && now.getDay() === 5 && jumuaCfg?.enabled && jumuaCfg?.reminder
      ? effectiveJumuaTimes[0] ?? null
      : null;
  const isPreJumua = (() => {
    if (!now || !preJumuaTime) return false;
    const jSec = timeToSeconds(preJumuaTime);
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    return jSec > 0 && nowSec >= jSec - PRE_JUMUA_SECS && nowSec < jSec;
  })();
  const isJumuahBlocked = (() => {
    if (!now || !jumuaCfg?.enabled || !jumuaCfg?.blockScreen || now.getDay() !== 5) return false;
    const duration = jumuaCfg.duration ?? 45;
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    return effectiveJumuaTimes.some((t) => {
      const start = timeToSeconds(t);
      return start >= 0 && nowSec >= start && nowSec < start + duration * 60;
    });
  })();

  // ── Live Admin Preview Simulator (`?simulate=...`) ────────────────────────────
  const samplePrayer: PrayerEntry = nextData ??
    prayers[1] ?? {
      key: "dhuhr",
      label: "DHUHR",
      arabic: "الظهر",
      color: "#f59e0b",
      glow: "rgba(245,158,11,0.28)",
      isDark: false,
      adhan: "12:15",
      iqamaTime: "12:30",
      iqamaTag: "+15m",
      hasIqamah: true,
      athanEnabled: true,
    };

  if (simParam === "adhan") {
    return (
      <AdhanCallingOverlay
        prayer={samplePrayer}
        athanSource={athanCfg.source ?? "Default"}
        secondsRemaining={(athanCfg.duration ?? 3) * 60 - (epochSec % 60)}
        is24h={is24h}
        iqama24h={iqama24h}
        simulated
      />
    );
  }
  if (simParam === "iqamah") {
    const simRemaining = Math.max(45, 900 - (epochSec % 300));
    return (
      <IqamahOverlay
        state={{ mode: "IQAMAH_COUNTDOWN", prayer: samplePrayer, secondsUntilIqamah: simRemaining }}
        is24h={is24h}
        iqama24h={iqama24h}
        simulated
      />
    );
  }
  if (simParam === "silence") {
    return (
      <SilenceOverlay
        prayer={samplePrayer}
        secondsRemaining={silenceDisplaySecs}
        simulated
      />
    );
  }
  if (simParam === "blackscreen") {
    return (
      <PrayerDarkOverlay
        prayer={samplePrayer}
        secondsRemaining={(durCfg[samplePrayer.key as keyof typeof durCfg] ?? 12) * 60}
        simulated
      />
    );
  }
  if (simParam === "dhikr") {
    return <PostPrayerDhikrOverlay prayer={samplePrayer} simulated />;
  }
  if (simParam === "jumua") {
    return (
      <JumuaOverlay
        isPre={!jumuaCfg?.blockScreen}
        jumuaTime={effectiveJumuaTimes[0] ?? "12:30"}
        is24h={is24h}
        mosqueName={mosque.name}
        simulated
      />
    );
  }
  if (simParam === "eid" || simParam === "eid-fitr") {
    return (
      <EidDisplayClient
        mosque={mosque}
        widget={widget}
        initialEidType="fitr"
        simulated
      />
    );
  }
  if (simParam === "eid-adha") {
    return (
      <EidDisplayClient
        mosque={mosque}
        widget={widget}
        initialEidType="adha"
        simulated
      />
    );
  }
  const showcaseCfg: Required<AnnouncementShowcaseConfig> = {
    ...DEFAULT_SHOWCASE_CONFIG,
    ...(contentCfg.announcementShowcase ?? {}),
  };

  const linearShowcase = computeLinearMediaShowcase(
    announcements,
    epochSec,
    showcaseCfg,
    nextPray?.secondsUntil
  );

  const nextPrayerAdhanFormatted = nextData?.adhan
    ? `${fmtTime(nextData.adhan, is24h).hm}${fmtTime(nextData.adhan, is24h).ampm ? ` ${fmtTime(nextData.adhan, is24h).ampm}` : ""}`
    : undefined;

  if (simParam === "announcement") {
    const picked =
      (simAnnId ? announcements.find((a) => a.id === simAnnId) : null) ??
      announcements[0] ?? {
        id: "sample-announcement",
        title: "Community Quran & Family Night",
        subtitle: "Every Friday After Maghrib · All Families Welcome",
        type: "IMAGE" as const,
        imageUrl: "/images/mosque-courtyard.jpg",
        content:
          "Join our weekly reflection circle with Shaykh Yusuf followed by community dinner in the courtyard. Dedicated seating available for brothers, sisters, and youth.",
        durationSec: 25,
        details: {
          category: "COMMUNITY SPOTLIGHT",
          dateLabel: "This Friday · 7:15 PM – 9:00 PM",
          location: "Main Prayer Hall & Courtyard",
          speakerOrContact: "Mosque Office · info@sanctuary.org",
          layout: showcaseCfg.defaultLayout,
          accentColor: "gold" as const,
        },
      };
    const simDur = picked.durationSec ?? showcaseCfg.defaultDurationSec;
    const simRem = Math.max(1, simDur - (epochSec % simDur));
    return (
      <MediaAnnouncementOverlay
        item={picked}
        mosqueName={mosque.name}
        logoUrl={logoUrl}
        slideIndex={0}
        totalSlides={Math.max(1, announcements.length)}
        secondsRemaining={simRem}
        durationSec={simDur}
        intervalGapSec={showcaseCfg.intervalGapSec}
        showPrayerMiniBar={showcaseCfg.showPrayerMiniBar}
        showProgressBar={showcaseCfg.showProgressBar}
        allowVideoSound={showcaseCfg.allowVideoSound}
        defaultLayout={showcaseCfg.defaultLayout}
        isLight={palette.isLight}
        clockHM={clockHM}
        clockSecs={secs}
        clockAmPm={ampm}
        nextPrayerLabel={nextPray?.label?.toUpperCase()}
        nextPrayerAdhan={nextPrayerAdhanFormatted}
        nextPrayerCountdown={countdown}
        simulated
      />
    );
  }
  if (simParam === "flash") {
    return (
      <FlashBroadcastOverlay
        message={
          msgs[0]?.content ??
          "Please straighten the rows and switch mobile phones to silent mode."
        }
        total={1}
        current={1}
        simulated
      />
    );
  }

  // ── Real-Time Autonomous Overlays ─────────────────────────────────────────────
  if (isJumuahBlocked) {
    return <JumuaOverlay isPre={false} is24h={is24h} mosqueName={mosque.name} />;
  }
  if (isPreJumua && preJumuaTime) {
    return (
      <JumuaOverlay isPre jumuaTime={preJumuaTime} is24h={is24h} mosqueName={mosque.name} />
    );
  }
  if (showFlash && (urgentMessage || msgs.length > 0) && displayState.mode === "NORMAL") {
    return (
      <FlashBroadcastOverlay
        message={urgentMessage ?? msgs[flashIndex]?.content ?? ""}
        total={urgentMessage ? 1 : msgs.length}
        current={urgentMessage ? 1 : flashIndex + 1}
      />
    );
  }
  if (displayState.mode === "ADHAN_CALLING" && displayState.prayer) {
    return (
      <AdhanCallingOverlay
        prayer={displayState.prayer}
        athanSource={athanCfg.source ?? "Default"}
        secondsRemaining={displayState.secondsRemaining ?? 180}
        is24h={is24h}
        iqama24h={iqama24h}
      />
    );
  }
  if (displayState.mode === "IQAMAH_COUNTDOWN") {
    return <IqamahOverlay state={displayState} is24h={is24h} iqama24h={iqama24h} />;
  }
  if (displayState.mode === "SILENCE") {
    return (
      <SilenceOverlay
        prayer={displayState.prayer}
        secondsRemaining={displayState.secondsRemaining}
      />
    );
  }
  if (displayState.mode === "PRAYER_DARK" && showBlackScreen) {
    return (
      <PrayerDarkOverlay
        prayer={displayState.prayer}
        secondsRemaining={displayState.secondsRemaining}
      />
    );
  }
  if (displayState.mode === "POST_PRAYER_DHIKR") {
    return <PostPrayerDhikrOverlay prayer={displayState.prayer} />;
  }

  // ── Automatic or Admin-Forced Special Eid Day Screen ──────────────────────────
  const detectedEidDay: EidType | null = now ? detectEidDay(now, hijriAdjustDays) : null;
  const activeEidScreenType: EidType | null =
    eidCfg.screenMode === "off"
      ? null
      : eidCfg.screenMode === "force_fitr"
        ? "fitr"
        : eidCfg.screenMode === "force_adha"
          ? "adha"
          : detectedEidDay;

  if (activeEidScreenType) {
    return (
      <EidDisplayClient
        mosque={mosque}
        widget={widget}
        initialEidType={activeEidScreenType}
      />
    );
  }

  // ── Full-Screen Photo/Video Announcement Showcase (SSE Instant OR Linear Interval) ──
  const forcedItem =
    forcedAnn && announcements.length > 0
      ? (forcedAnn.announcementId
          ? announcements.find((a) => a.id === forcedAnn.announcementId)
          : announcements[0]) ?? null
      : null;
  const forcedDur = forcedItem?.durationSec ?? forcedAnn?.durationSec ?? showcaseCfg.defaultDurationSec;
  const forcedRem = forcedAnn ? forcedAnn.startedAtEpoch + forcedDur - epochSec : 0;

  if (forcedItem && forcedRem > 0 && displayState.mode === "NORMAL") {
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
        defaultLayout={showcaseCfg.defaultLayout}
        isLight={palette.isLight}
        clockHM={clockHM}
        clockSecs={secs}
        clockAmPm={ampm}
        nextPrayerLabel={nextPray?.label?.toUpperCase()}
        nextPrayerAdhan={nextPrayerAdhanFormatted}
        nextPrayerCountdown={countdown}
        onDismiss={() => setForcedAnn(null)}
      />
    );
  }

  const currentSlotKey =
    linearShowcase.active && linearShowcase.cycleSeconds > 0
      ? `${Math.floor(epochSec / linearShowcase.cycleSeconds)}-${linearShowcase.activeIndex}`
      : null;

  if (
    linearShowcase.active &&
    displayState.mode === "NORMAL" &&
    currentSlotKey !== dismissedCycleSlot
  ) {
    return (
      <MediaAnnouncementOverlay
        item={linearShowcase.active}
        mosqueName={mosque.name}
        logoUrl={logoUrl}
        slideIndex={linearShowcase.activeIndex}
        totalSlides={linearShowcase.totalItems}
        secondsRemaining={linearShowcase.secondsRemaining}
        durationSec={linearShowcase.durationSec}
        intervalGapSec={showcaseCfg.intervalGapSec}
        showPrayerMiniBar={showcaseCfg.showPrayerMiniBar}
        showProgressBar={showcaseCfg.showProgressBar}
        allowVideoSound={showcaseCfg.allowVideoSound}
        defaultLayout={showcaseCfg.defaultLayout}
        isLight={palette.isLight}
        clockHM={clockHM}
        clockSecs={secs}
        clockAmPm={ampm}
        nextPrayerLabel={nextPray?.label?.toUpperCase()}
        nextPrayerAdhan={nextPrayerAdhanFormatted}
        nextPrayerCountdown={countdown}
        onDismiss={() => setDismissedCycleSlot(currentSlotKey)}
      />
    );
  }

  const containerStyle: React.CSSProperties =
    safeBgImageUrl && !palette.isLight
      ? {
          backgroundImage: `linear-gradient(rgba(4,11,9,0.72), rgba(4,11,9,0.84)), url(${safeBgImageUrl})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          color: palette.textPrimary,
        }
      : safeBgImageUrl && palette.isLight
        ? {
            backgroundImage: `linear-gradient(rgba(250,247,240,0.84), rgba(244,238,225,0.90)), url(${safeBgImageUrl})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            color: palette.textPrimary,
          }
        : bgColorCfg && !themeOverride
          ? { background: bgColorCfg, color: palette.textPrimary }
          : {
              background:
                themeOverride || activeThemeKey !== "default"
                  ? palette.bg
                  : WALLPAPER_BG[wallpaper] ?? palette.bg,
              color: palette.textPrimary,
            };

  const activeColor = isPreAdhan ? "#f59e0b" : nextData?.color ?? palette.gold;
  const activeGlow = isPreAdhan ? "rgba(245,158,11,0.34)" : nextData?.glow ?? palette.accentGlow;
  const panelClass = palette.isLight ? "kiosk-panel-light" : "kiosk-panel";
  const slug = mosque.slug ?? widget?.mosque.slug;
  const nowSec = now ? now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() : -1;

  const cycleTheme = () => {
    const idx = THEME_CYCLE_ORDER.indexOf(activeThemeKey as (typeof THEME_CYCLE_ORDER)[number]);
    const next = THEME_CYCLE_ORDER[(idx + 1) % THEME_CYCLE_ORDER.length];
    setThemeOverride(next);
  };

  const activeAmenities = [
    (facilities.wudu || facilities.wuduFacilities) && { label: "Wudu", icon: Droplets },
    (facilities.womenSpace || facilities.womenSection) && { label: "Women", icon: Users },
    facilities.parking && { label: "Parking", icon: Car },
    (facilities.handicap || facilities.wheelchairAccess) && {
      label: "Accessible",
      icon: Accessibility,
    },
  ].filter(Boolean) as { label: string; icon: React.ElementType }[];

  return (
    <div
      style={containerStyle}
      className={`relative min-h-screen lg:h-screen w-full flex flex-col overflow-y-auto lg:overflow-hidden select-none ${
        cursorHidden ? "cursor-none" : ""
      }`}
    >
      {/* Ambient Islamic Lattice & Celestial Breathing Orbs */}
      <div
        className={`absolute inset-0 pointer-events-none ${
          palette.isLight ? "geometric-pattern opacity-40" : "geometric-pattern-dark opacity-50"
        }`}
      />
      <div
        className="kiosk-orb-animate absolute -top-[16vh] left-[8vw] h-[44vh] w-[44vw] rounded-full blur-[110px] pointer-events-none"
        style={{ background: `radial-gradient(circle, ${activeGlow} 0%, transparent 72%)` }}
      />
      <div
        className="kiosk-orb-animate absolute bottom-[8vh] right-[4vw] h-[38vh] w-[38vw] rounded-full blur-[100px] pointer-events-none"
        style={{
          animationDelay: "4s",
          background: `radial-gradient(circle, ${palette.gold}40 0%, transparent 72%)`,
        }}
      />

      {/* ═══ ROW 1: SLIM ARCHITECTURAL TELEMETRY HEADER ═══════════════════════ */}
      {showShortcutsHelp && (
        <div
          onClick={closeShortcutsHelp}
          className="fixed inset-0 z-[270] bg-black/75 backdrop-blur-md flex items-center justify-center p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-amber-400/40 bg-[#05140e] text-[#f7f4ec] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-[0.2em] text-amber-300">
                TV Keyboard &amp; Remote Shortcuts
              </h2>
              <button
                type="button"
                onClick={closeShortcutsHelp}
                className="text-xs font-bold text-white/60 hover:text-white cursor-pointer"
              >
                ESC
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                { k: "F", d: "Toggle Fullscreen TV Mode" },
                { k: "T", d: "Cycle 8 Sanctuary Themes (Dark & Light)" },
                { k: "M", d: "Toggle Adhan / Iqamah Chime Sound" },
                { k: "ESC", d: "Dismiss Active Media Notice" },
                { k: "? / H", d: "Show or Hide Shortcuts Guide" },
              ].map((row) => (
                <div
                  key={row.k}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3.5 py-2"
                >
                  <span className="text-white/80 font-medium">{row.d}</span>
                  <kbd className="rounded-lg bg-amber-400/20 border border-amber-400/40 px-2 py-0.5 font-mono text-[11px] font-black text-amber-300">
                    {row.k}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {simParam === "ramadan" && <SimulationBadge label="RAMADAN SUHOOR & IFTAR MODE" />}
      <header
        className="relative z-20 flex flex-wrap lg:flex-nowrap items-center gap-2.5 lg:gap-[1vw] px-4 lg:px-[1.5vw] py-2 lg:py-[0.7vh] border-b backdrop-blur-xl shrink-0"
        style={{
          borderColor: isPreAdhan ? "rgba(245,158,11,0.65)" : palette.border,
          background: isPreAdhan ? "rgba(245,158,11,0.14)" : palette.headerBg,
        }}
      >
        <div
          className="flex items-center justify-center pr-2.5 lg:pr-[0.9vw] border-r shrink-0"
          style={{ borderColor: palette.border }}
        >
          {showLogo && logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={mosque.name}
              className="h-10 w-10 lg:h-[4.4vh] lg:w-[4.4vh] object-contain rounded-xl bg-white/10 p-1 border border-white/15"
            />
          ) : (
            <Lottie3DIcon name="mosque" size={42} pedestal={false} />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2 lg:gap-[0.7vw] flex-wrap">
            <h1 className="text-lg lg:text-[1.9vw] font-black tracking-[0.03em] leading-none truncate">
              {mosque.name.toUpperCase()}
            </h1>
            {showCityName && cityLabel && (
              <span
                className="text-xs lg:text-[1.05vw] font-bold tracking-[0.12em] shrink-0"
                style={{ color: palette.gold }}
              >
                · {cityLabel}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] lg:text-[0.62vw] font-bold tracking-[0.16em] uppercase"
              style={{ borderColor: palette.border, background: palette.subCardBg }}
            >
              {sseConnected ? (
                <>
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 kiosk-beacon-pulse" />
                  <Wifi className="h-2.5 w-2.5 text-emerald-400" /> Live Sync
                </>
              ) : (
                <>
                  <WifiOff className="h-2.5 w-2.5 text-amber-400" /> Auto Poll
                </>
              )}
            </span>

            {widget?.scheduleMeta?.method && (
              <span
                className="hidden sm:inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] lg:text-[0.6vw] font-bold tracking-[0.14em] uppercase"
                style={{
                  borderColor: palette.border,
                  color: palette.gold,
                  background: palette.subCardBg,
                }}
              >
                {widget.scheduleMeta.method.replace(":", " · ")}
              </span>
            )}

            {associationName && (
              <span
                className="hidden xl:inline text-[0.7vw] tracking-[0.08em] truncate max-w-[18vw]"
                style={{ color: palette.textMuted }}
              >
                {associationName}
              </span>
            )}

            {activeAmenities.length > 0 && (
              <div className="hidden md:flex items-center gap-1 ml-1">
                {activeAmenities.map(({ label, icon: Icon }) => (
                  <span
                    key={label}
                    title={label}
                    className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] lg:text-[0.58vw] font-semibold"
                    style={{ background: palette.subCardBg, color: palette.textSecondary }}
                  >
                    <Icon className="h-2.5 w-2.5" style={{ color: palette.green }} />
                    <span className="hidden 2xl:inline">{label}</span>
                  </span>
                ))}
              </div>
            )}

            {showcaseCfg.enabled &&
              !linearShowcase.active &&
              linearShowcase.nextItem &&
              linearShowcase.secondsUntilNext > 0 && (
                <span
                  className="hidden lg:inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] lg:text-[0.58vw] font-bold tracking-[0.12em] uppercase"
                  style={{
                    borderColor: palette.border,
                    background: palette.subCardBg,
                    color: palette.textSecondary,
                  }}
                  title={`Next notice: ${linearShowcase.nextItem.title}`}
                >
                  <Megaphone className="h-2.5 w-2.5" style={{ color: palette.gold }} />
                  Notice in {formatDurationShort(linearShowcase.secondsUntilNext)}
                </span>
              )}

            {(capacityMen > 0 || capacityWomen > 0) && (
              <span
                className="hidden 2xl:inline-flex items-center gap-1 text-[0.6vw] font-semibold"
                style={{ color: palette.textMuted }}
              >
                · Cap {capacityMen + capacityWomen}
              </span>
            )}
          </div>
        </div>

        {isPreAdhan && (
          <div className="shrink-0 flex items-center gap-2 rounded-xl border border-amber-400/80 bg-amber-500/20 px-3 py-1 animate-pulse">
            <Lottie3DIcon name="adhan" size={34} pedestal={false} />
            <div className="text-center">
              <div className="text-[10px] lg:text-[0.66vw] font-black tracking-[0.22em] text-amber-300">
                ADHAN APPROACHING
              </div>
              <div className="text-sm lg:text-[1.1vw] font-black" style={{ fontFamily: MONO }}>
                {displayState.prayer?.label}
              </div>
            </div>
          </div>
        )}

        {/* Live Qibla Compass Telemetry (Animated 3D Astrolabe) */}
        <div
          className="hidden sm:flex shrink-0 items-center gap-2 rounded-2xl border px-2.5 lg:px-[0.85vw] py-1"
          style={{ borderColor: palette.border, background: palette.subCardBg }}
          title={`Qibla bearing from ${mosque.name} toward Makkah`}
        >
          <Lottie3DIcon name="compass" size={38} pedestal={false} />
          <div className="leading-tight">
            <div
              className="text-[8px] lg:text-[0.58vw] font-black tracking-[0.2em] uppercase"
              style={{ color: palette.gold }}
            >
              QIBLA
            </div>
            <div className="text-sm lg:text-[1.3vw] leading-none font-bold" style={{ fontFamily: CLOCK }}>
              {qiblaDeg}°{" "}
              <span className="text-[9px] lg:text-[0.66vw] font-sans font-extrabold" style={{ color: palette.green }}>
                {qiblaDir}
              </span>
            </div>
          </div>
        </div>

        {showTemperature && (
          <div
            className="shrink-0 flex items-center gap-2 rounded-2xl border px-2.5 lg:px-[0.95vw] py-1"
            style={{ borderColor: palette.border, background: palette.subCardBg }}
          >
            <Lottie3DIcon
              name={getWeatherLottieIcon(weatherData.code, weatherData.isDay)}
              size={40}
              pedestal={false}
            />
            <div className="leading-tight">
              <div className="flex items-baseline gap-1.5">
                <span
                  className="text-xl lg:text-[1.9vw] leading-none"
                  style={{ fontFamily: CLOCK, color: palette.gold }}
                >
                  {weatherData.temp !== null ? `${weatherData.temp}°${tempUnit}` : "--°"}
                </span>
                {weatherData.humidity !== null && (
                  <span
                    className="hidden sm:inline-flex items-center gap-0.5 text-[9px] lg:text-[0.6vw] font-bold"
                    style={{ color: palette.textMuted }}
                  >
                    <Wind className="h-2.5 w-2.5" /> {weatherData.humidity}%
                  </span>
                )}
              </div>
              <div
                className="text-[8px] lg:text-[0.6vw] font-bold tracking-[0.14em] uppercase"
                style={{ color: palette.textSecondary }}
              >
                {weather.label}
                {weatherData.feelsLike !== null ? ` · FEELS ${weatherData.feelsLike}°` : ""}
              </div>
            </div>
          </div>
        )}

        <div className="shrink-0 flex items-center gap-1 opacity-45 hover:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={cycleTheme}
            title={`Theme: ${palette.label} (click to cycle)`}
            className="flex h-7 w-7 lg:h-8 lg:w-8 items-center justify-center rounded-xl border hover:scale-105 transition-all cursor-pointer"
            style={{ borderColor: palette.border, background: palette.subCardBg }}
          >
            <Palette className="h-3.5 w-3.5" style={{ color: palette.gold }} />
          </button>
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            title={soundEnabled ? "Mute Adhan/Iqamah Chime" : "Enable Gentle Chime on Adhan/Iqamah"}
            className="flex h-7 w-7 lg:h-8 lg:w-8 items-center justify-center rounded-xl border hover:scale-105 transition-all cursor-pointer"
            style={{ borderColor: palette.border, background: palette.subCardBg }}
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 opacity-60" />
            )}
          </button>
          {slug && (
            <Link
              href={`/mosques/${slug}/eid`}
              title="Open Special Eid Day Display"
              className="flex h-7 w-7 lg:h-8 lg:w-8 items-center justify-center rounded-xl border hover:scale-105 transition-all"
              style={{ borderColor: palette.border, background: palette.subCardBg }}
            >
              <Sparkles className="h-3.5 w-3.5" style={{ color: palette.gold }} />
            </Link>
          )}
          {slug && (
            <Link
              href={`/mosques/${slug}/portrait`}
              title="Switch to 9:16 Portrait Lobby Totem"
              className="flex h-7 w-7 lg:h-8 lg:w-8 items-center justify-center rounded-xl border hover:scale-105 transition-all"
              style={{ borderColor: palette.border, background: palette.subCardBg }}
            >
              <Smartphone className="h-3.5 w-3.5" />
            </Link>
          )}
          {slug && (
            <Link
              href={`/mosques/${slug}/classic`}
              title="Switch to Classic Minimal Board"
              className="flex h-7 w-7 lg:h-8 lg:w-8 items-center justify-center rounded-xl border hover:scale-105 transition-all"
              style={{ borderColor: palette.border, background: palette.subCardBg }}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </Link>
          )}
          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
            className="flex h-7 w-7 lg:h-8 lg:w-8 items-center justify-center rounded-xl border hover:scale-105 transition-all cursor-pointer"
            style={{ borderColor: palette.border, background: palette.subCardBg }}
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {/* ═══ ROW 2: LONG-RANGE 2-ZONE CATHEDRAL HOROLOGY STAGE (6 + 6 COLS) ═══ */}
      <main className="relative z-10 flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-[1.1vw] p-3 lg:p-[1vh] lg:px-[1.5vw]">
        {/* LEFT MONOLITH (6 cols — 50% width): NEXT CONGREGATION + GIANT ADHAN/IQAMAH + GIANT COUNTDOWN */}
        <section
          className={`lg:col-span-6 rounded-3xl border flex flex-col overflow-hidden relative ${panelClass}`}
          style={{
            background: palette.cardBg,
            borderColor: isPreAdhan ? "#f59e0b" : `${activeColor}66`,
            boxShadow: isPreAdhan
              ? "0 0 44px -8px rgba(245,158,11,0.45)"
              : `0 24px 64px -20px rgba(0,0,0,0.7), 0 0 36px -14px ${activeGlow}`,
          }}
        >
          <div
            className="h-[4px] w-full shrink-0"
            style={{ background: `linear-gradient(90deg, ${activeColor}, ${palette.gold}, transparent)` }}
          />

          {/* Dramatic Next Prayer Banner */}
          <div
            className="flex items-center justify-between px-5 lg:px-[1.8vw] py-2.5 lg:py-[1vh] border-b shrink-0"
            style={{
              borderColor: palette.border,
              background: `linear-gradient(125deg, ${activeGlow} 0%, transparent 72%)`,
            }}
          >
            <div className="min-w-0">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-0.5 text-[10px] lg:text-[0.78vw] font-black tracking-[0.22em] uppercase text-[#04110c] shadow-sm"
                style={{
                  background: isPreAdhan
                    ? "linear-gradient(90deg, #f59e0b, #fde047)"
                    : `linear-gradient(90deg, ${palette.gold}, #f7e4ab)`,
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {isIftarNext
                  ? "NEXT · IFTAR (MAGHRIB)"
                  : isPreAdhan
                    ? "ADHAN APPROACHING"
                    : "NEXT CONGREGATION"}
              </span>

              <div className="flex items-baseline gap-3 lg:gap-[1.2vw] mt-1">
                <div
                  className="font-black leading-none tracking-[0.04em]"
                  style={{
                    fontFamily: MONO,
                    fontSize: "clamp(34px, 4.1vw, 84px)",
                  }}
                >
                  {nextPray ? nextPray.label.toUpperCase() : "——"}
                </div>
                {nextData?.arabic && (
                  <div
                    className="font-arabic leading-none font-bold"
                    style={{
                      color: activeColor,
                      fontSize: "clamp(28px, 3.3vw, 68px)",
                    }}
                  >
                    {nextData.arabic}
                  </div>
                )}
              </div>
            </div>
            <div className="shrink-0 hidden sm:block">
              <Lottie3DIcon name={isPreAdhan ? "adhan" : "clock"} size={66} />
            </div>
          </div>

          {/* GIANT SIDE-BY-SIDE ADHAN & IQAMAH VAULTS (Visible from 25m!) */}
          {(() => {
            const af = fmtTime(nextData?.adhan, is24h);
            const qf = fmtTime(nextData?.iqamaTime, iqama24h);
            return (
              <div
                className="grid grid-cols-2 border-b shrink-0"
                style={{ borderColor: palette.border }}
              >
                <div
                  className="flex flex-col items-center justify-center py-3 lg:py-[1.3vh] px-3 border-r"
                  style={{
                    borderColor: palette.border,
                    background: palette.isLight ? "rgba(180,120,20,0.08)" : "rgba(251,191,36,0.07)",
                  }}
                >
                  <span
                    className="text-xs lg:text-[0.95vw] font-black tracking-[0.34em]"
                    style={{ color: palette.gold }}
                  >
                    ADHAN TIME
                  </span>
                  <div className="flex items-baseline gap-1.5 mt-1">
                    <span
                      className="leading-[0.88] tabular-nums kiosk-hero-clock-shadow"
                      style={{
                        fontFamily: CLOCK,
                        color: palette.gold,
                        fontSize: "clamp(54px, 6.8vw, 138px)",
                      }}
                    >
                      {af.hm}
                    </span>
                    {af.ampm && (
                      <span
                        className="font-black tracking-wide"
                        style={{
                          color: palette.gold,
                          fontSize: "clamp(16px, 1.75vw, 34px)",
                        }}
                      >
                        {af.ampm}
                      </span>
                    )}
                  </div>
                </div>

                <div
                  className="flex flex-col items-center justify-center py-3 lg:py-[1.3vh] px-3"
                  style={{
                    background: palette.isLight ? "rgba(11,110,79,0.09)" : "rgba(16,185,129,0.08)",
                  }}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="text-xs lg:text-[0.95vw] font-black tracking-[0.34em]"
                      style={{ color: palette.green }}
                    >
                      IQAMAH
                    </span>
                    {nextData?.iqamaTag && (
                      <span
                        className="rounded-md px-2 py-0.5 text-[10px] lg:text-[0.72vw] font-black tracking-wider"
                        style={{ background: `${palette.green}26`, color: palette.green }}
                      >
                        {nextData.iqamaTag}
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1.5 mt-1">
                    <span
                      className="leading-[0.88] tabular-nums kiosk-hero-clock-shadow"
                      style={{
                        fontFamily: CLOCK,
                        color: palette.green,
                        fontSize: "clamp(54px, 6.8vw, 138px)",
                      }}
                    >
                      {iqamaEnabled && nextData?.hasIqamah ? qf.hm : "——"}
                    </span>
                    {iqamaEnabled && nextData?.hasIqamah && qf.ampm && (
                      <span
                        className="font-black tracking-wide"
                        style={{
                          color: palette.green,
                          fontSize: "clamp(16px, 1.75vw, 34px)",
                        }}
                      >
                        {qf.ampm}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* GIANT LONG-RANGE COUNTDOWN TO ADHAN */}
          <div className="flex-1 flex flex-col items-center justify-center px-4 lg:px-[1.8vw] py-3 lg:py-[1.2vh] gap-2 lg:gap-[1vh]">
            <div
              className="text-xs lg:text-[1vw] font-black tracking-[0.36em] uppercase"
              style={{ color: isIftarNext ? "#fb923c" : palette.isLight ? "#dc2626" : "#fb7185" }}
            >
              {isIftarNext ? "COUNTDOWN TO IFTAR" : "COUNTDOWN TO ADHAN"}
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
                      style={{
                        fontFamily: CLOCK,
                        fontSize: "clamp(48px, 6.4vw, 128px)",
                      }}
                    >
                      :
                    </span>
                  )}
                  <div
                    className={`text-center min-w-[84px] lg:min-w-[7.8vw] rounded-2xl border px-3 lg:px-[1.1vw] py-2 lg:py-[0.8vh] ${
                      palette.isLight ? "kiosk-counter-tile-light" : "kiosk-counter-tile"
                    }`}
                    style={{
                      borderColor: isPreAdhan ? "rgba(245,158,11,0.55)" : palette.border,
                      background: palette.subCardBg,
                    }}
                  >
                    <div
                      className="leading-[0.88] tabular-nums"
                      style={{
                        fontFamily: CLOCK,
                        fontSize: "clamp(58px, 7.6vw, 154px)",
                        color: isIftarNext
                          ? "#f97316"
                          : isPreAdhan
                            ? "#f59e0b"
                            : palette.isLight
                              ? "#dc2626"
                              : "#fb7185",
                        textShadow: palette.isLight ? "none" : "0 0 32px rgba(251,113,133,0.34)",
                      }}
                    >
                      {v}
                    </div>
                    <div
                      className="text-[10px] lg:text-[0.76vw] font-black tracking-[0.24em] mt-1"
                      style={{ color: palette.gold }}
                    >
                      {l}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Elapsed Prayer-Cycle Bar + Tomorrow Fajr Preview */}
            <div className="w-full max-w-2xl space-y-1 pt-0.5">
              <div
                className="h-2 w-full rounded-full overflow-hidden"
                style={{ background: palette.isLight ? "rgba(16,33,26,0.12)" : "rgba(255,255,255,0.12)" }}
              >
                <div
                  className="h-full rounded-full transition-all duration-1000"
                  style={{
                    width: `${progressPct}%`,
                    background: `linear-gradient(90deg, ${palette.green}, ${palette.gold}, ${activeColor})`,
                  }}
                />
              </div>
              {adjustedTomorrowFajr && (
                <div
                  className="flex items-center justify-between text-[11px] lg:text-[0.78vw] font-bold"
                  style={{ color: palette.textMuted }}
                >
                  <span>Cycle {Math.round(progressPct)}% Elapsed</span>
                  <span>
                    Tomorrow Fajr{" "}
                    <strong style={{ color: palette.gold }}>
                      {fmtTime(adjustedTomorrowFajr, is24h).hm}
                      {fmtTime(adjustedTomorrowFajr, is24h).ampm
                        ? ` ${fmtTime(adjustedTomorrowFajr, is24h).ampm}`
                        : ""}
                    </strong>
                    {tomorrowFajrDelta !== null && tomorrowFajrDelta !== 0
                      ? ` (${tomorrowFajrDelta > 0 ? `+${tomorrowFajrDelta}` : tomorrowFajrDelta}m)`
                      : ""}
                  </span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT MONOLITH (6 cols — 50% width): COLOSSAL LIVE CLOCK + SOLAR ARC + OBSERVATORY DECK */}
        <section
          className={`lg:col-span-6 rounded-3xl border flex flex-col justify-between overflow-hidden ${panelClass}`}
          style={{ background: palette.cardBg, borderColor: palette.border }}
        >
          {/* Top Bilingual Calendar & Hijri Ribbon */}
          <div
            className="flex items-center justify-between gap-3 px-5 lg:px-[1.8vw] py-2 lg:py-[0.85vh] border-b shrink-0"
            style={{ borderColor: palette.border, background: palette.subCardBg }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="text-sm lg:text-[1.25vw] font-black tracking-[0.18em] uppercase"
                  style={{ color: palette.gold }}
                >
                  {dayLabel || "SANCTUARY TIME"}
                </span>
                <span className="text-xs lg:text-[1vw] font-bold tracking-[0.06em]" style={{ color: palette.textSecondary }}>
                  · {gregDate}
                </span>
                {isRamadan && (
                  <span className="rounded-full bg-teal-500/20 border border-teal-400/40 px-2.5 py-0.5 text-[10px] font-black tracking-wider text-teal-400">
                    RAMADAN MUBARAK
                  </span>
                )}
              </div>
              {showHijriDate && (
                <div className="flex items-center gap-2.5 flex-wrap mt-0.5">
                  <span className="text-xs lg:text-[0.95vw] font-bold" style={{ color: palette.textSecondary }}>
                    {hijriEn}
                  </span>
                  {hijriAr && (
                    <span className="font-arabic text-base lg:text-[1.25vw] font-bold" style={{ color: palette.gold }}>
                      · {hijriAr}
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="shrink-0 hidden sm:block">
              <Lottie3DIcon name={solarArc?.isDaytime ? "sun" : "crescent"} size={52} pedestal={false} />
            </div>
          </div>

          {/* COLOSSAL CURRENT TIME + LIVE SOLAR HORIZON ARC (Readable from 25m+!) */}
          <div className="flex-1 flex flex-col items-center justify-center px-4 lg:px-[1.8vw] py-1.5 lg:py-[0.5vh]">
            <div className="flex items-end justify-center gap-2 lg:gap-[0.7vw]">
              <div
                className="leading-[0.82] tracking-[0.03em] tabular-nums kiosk-hero-clock-shadow"
                style={{
                  fontFamily: CLOCK,
                  fontSize: "clamp(84px, 12.6vw, 240px)",
                }}
              >
                {clockHM}
              </div>
              <div className="flex flex-col items-start gap-1.5 pb-1.5 lg:pb-[0.9vh]">
                <div
                  className="leading-none tabular-nums"
                  style={{
                    fontFamily: CLOCK,
                    color: palette.green,
                    fontSize: "clamp(34px, 4.2vw, 82px)",
                  }}
                >
                  :{secs}
                </div>
                {ampm && (
                  <span
                    className="rounded-lg border px-2.5 py-0.5 font-black tracking-wider"
                    style={{
                      fontSize: "clamp(14px, 1.35vw, 26px)",
                      borderColor: palette.border,
                      background: `${palette.green}22`,
                      color: palette.green,
                    }}
                  >
                    {ampm}
                  </span>
                )}
              </div>
            </div>

            {solarArc && today && (
              <div className="w-full max-w-2xl mt-1.5">
                <CelestialArcWidget
                  isDaytime={solarArc.isDaytime}
                  arcProgress={solarArc.arcProgress}
                  phaseLabel={solarArc.phaseLabel}
                  startLabel={
                    solarArc.isDaytime
                      ? `SUNRISE ${fmtTime(today.shuruq, is24h).hm}`
                      : `SUNSET ${fmtTime(today.maghrib, is24h).hm}`
                  }
                  endLabel={
                    solarArc.isDaytime
                      ? `SUNSET ${fmtTime(today.maghrib, is24h).hm}`
                      : `FAJR ${fmtTime(adjustedTomorrowFajr ?? today.fajr, is24h).hm}`
                  }
                  gold={palette.gold}
                  green={palette.green}
                  isLight={palette.isLight}
                />
              </div>
            )}
          </div>

          {/* BOTTOM DUAL OBSERVATORY DECK: Sacred Times + Jumu'ah | Rotating Community & Events Hub */}
          <div
            className="grid grid-cols-1 md:grid-cols-12 gap-2.5 lg:gap-[0.8vw] px-4 lg:px-[1.4vw] pb-3 lg:pb-[1vh] pt-2 border-t shrink-0"
            style={{ borderColor: palette.border }}
          >
            {/* Left Half (6 cols): Sacred Devotional Times + Jumu'ah / Eid */}
            <div className="md:col-span-6 flex flex-col justify-between gap-2">
              {sacredTimes && today && (
                <div className="grid grid-cols-4 gap-1.5">
                  {(isRamadan || (typeof eidCfg.imsak === "number" && eidCfg.imsak > 0)
                    ? [
                        { label: "IMSAK", val: fmtTime(sacredTimes.imsak, is24h).hm, accent: "#38bdf8" },
                        { label: "SHURUQ", val: fmtTime(today.shuruq, is24h).hm, accent: "#f59e0b" },
                        {
                          label: isRamadan ? "IFTAR" : "MIDNIGHT",
                          val: fmtTime(
                            isRamadan ? today.maghrib : sacredTimes.islamicMidnight,
                            is24h
                          ).hm,
                          accent: isRamadan ? "#fb923c" : "#818cf8",
                        },
                        {
                          label: isRamadan ? (taraweehTime ? "TARAWEEH" : "FAST") : "TAHAJJUD",
                          val: isRamadan
                            ? taraweehTime
                              ? fmtTime(taraweehTime, is24h).hm
                              : sacredTimes.fastingDuration
                            : fmtTime(sacredTimes.lastThirdNight, is24h).hm,
                          accent: palette.gold,
                        },
                      ]
                    : [
                        { label: "SHURUQ", val: fmtTime(today.shuruq, is24h).hm, accent: "#f59e0b" },
                        { label: "DUHA", val: fmtTime(sacredTimes.ishraq, is24h).hm, accent: palette.gold },
                        { label: "MIDNIGHT", val: fmtTime(sacredTimes.islamicMidnight, is24h).hm, accent: "#818cf8" },
                        { label: "TAHAJJUD", val: fmtTime(sacredTimes.lastThirdNight, is24h).hm, accent: "#a78bfa" },
                      ]
                  ).map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border px-1 py-1.5 text-center"
                      style={{ borderColor: palette.border, background: palette.subCardBg }}
                    >
                      <div
                        className="text-[8px] lg:text-[0.58vw] font-black tracking-[0.12em]"
                        style={{ color: item.accent }}
                      >
                        {item.label}
                      </div>
                      <div
                        className="text-lg lg:text-[1.45vw] leading-none mt-0.5 tabular-nums"
                        style={{ fontFamily: CLOCK }}
                      >
                        {item.val}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {eidTimes.length > 0 ? (
                <div
                  className="rounded-xl border px-3 py-1.5 flex items-center justify-between gap-2"
                  style={{ borderColor: `${palette.gold}80`, background: `${palette.gold}18` }}
                >
                  <span
                    className="text-[10px] lg:text-[0.68vw] font-black tracking-[0.2em] uppercase"
                    style={{ color: palette.gold }}
                  >
                    {upcomingEid
                      ? `✦ ${upcomingEid.label.toUpperCase()} IN ${upcomingEid.daysUntil}D`
                      : "✦ EID SALAH"}
                  </span>
                  <div className="flex items-center gap-2 flex-wrap justify-end">
                    {eidTimes.map((et, idx) => {
                      const ef = fmtTime(et, is24h);
                      return (
                        <span key={`${et}-${idx}`} className="text-lg lg:text-[1.4vw] leading-none font-bold" style={{ fontFamily: CLOCK }}>
                          {eidTimes.length > 1 && <span className="text-[9px] font-sans mr-0.5 opacity-65">#{idx + 1}</span>}
                          {ef.hm} <span className="text-[9px] font-sans opacity-70">{ef.ampm}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              ) : (
                jumuaCfg?.enabled !== false &&
                effectiveJumuaTimes.length > 0 && (
                  <div
                    className="rounded-xl border px-3 py-1.5 flex items-center justify-between gap-2"
                    style={{
                      borderColor: now?.getDay() === 5 ? `${palette.green}80` : palette.border,
                      background: now?.getDay() === 5 ? `${palette.green}18` : palette.subCardBg,
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <Sunrise className="h-3.5 w-3.5 shrink-0" style={{ color: palette.green }} />
                      <span
                        className="text-[10px] lg:text-[0.68vw] font-black tracking-[0.2em] uppercase"
                        style={{ color: palette.green }}
                      >
                        JUMU&apos;AH{now?.getDay() === 5 ? " · TODAY" : ""}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      {effectiveJumuaTimes.map((jt, idx) => {
                        const jf = fmtTime(jt, is24h);
                        return (
                          <span
                            key={`${jt}-${idx}`}
                            className="text-lg lg:text-[1.45vw] leading-none font-bold tabular-nums"
                            style={{ fontFamily: CLOCK }}
                          >
                            {effectiveJumuaTimes.length > 1 && (
                              <span className="text-[9px] font-sans mr-0.5 opacity-65">#{idx + 1}</span>
                            )}
                            {jf.hm}{" "}
                            <span className="text-[9px] font-sans opacity-70">{jf.ampm}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )
              )}
            </div>

            {/* Right Half (6 cols): Compact Rotating Community, Events & Sacred Wisdom Spotlight */}
            <div
              className="md:col-span-6 rounded-2xl border p-2.5 lg:px-[0.9vw] lg:py-[0.7vh] flex flex-col justify-between overflow-hidden"
              style={{ borderColor: palette.border, background: palette.subCardBg }}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  {activeSlide?.kind === "events" ? (
                    <Calendar className="h-3.5 w-3.5 shrink-0" style={{ color: palette.green }} />
                  ) : activeSlide?.kind === "announcement" ? (
                    <Megaphone className="h-3.5 w-3.5 shrink-0" style={{ color: palette.gold }} />
                  ) : (
                    <BookOpen className="h-3.5 w-3.5 shrink-0" style={{ color: palette.gold }} />
                  )}
                  <span
                    className="text-[9px] lg:text-[0.64vw] font-black tracking-[0.2em] uppercase truncate"
                    style={{ color: palette.gold }}
                  >
                    {activeSlide?.kind === "events"
                      ? "UPCOMING EVENTS"
                      : activeSlide?.kind === "announcement"
                        ? activeSlide.item.title
                        : activeSlide?.item.badge ?? "DAILY WISDOM"}
                  </span>
                </div>

                {hubSlides.length > 1 && (
                  <div className="flex items-center gap-1 shrink-0">
                    {hubSlides.map((_, idx) => {
                      const isCurr = idx === hubSlideIndex % hubSlides.length;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setHubSlideIndex(idx)}
                          aria-label={`Slide ${idx + 1}`}
                          className="h-1.5 rounded-full transition-all duration-300 cursor-pointer"
                          style={{
                            width: isCurr ? 14 : 5,
                            background: isCurr ? palette.gold : `${palette.gold}44`,
                          }}
                        />
                      );
                    })}
                  </div>
                )}
              </div>

              <div key={hubSlideIndex} className="kiosk-slide-fade flex-1 flex flex-col justify-center min-h-[58px]">
                {activeSlide?.kind === "announcement" && (
                  <div className="flex items-center gap-2.5">
                    {activeSlide.item.type === "VIDEO" && activeSlide.item.videoUrl ? (
                      <div
                        className="relative h-14 w-20 rounded-lg overflow-hidden border shrink-0 bg-black flex items-center justify-center"
                        style={{ borderColor: palette.border }}
                      >
                        {activeSlide.item.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={activeSlide.item.imageUrl}
                            alt={activeSlide.item.title}
                            className="h-full w-full object-cover opacity-75"
                          />
                        ) : (
                          <Lottie3DIcon name="media-reel" size={38} pedestal={false} />
                        )}
                        <span className="absolute bottom-0.5 right-0.5 rounded bg-black/80 px-1 text-[8px] font-black uppercase text-emerald-300">
                          VIDEO
                        </span>
                      </div>
                    ) : activeSlide.item.type === "IMAGE" && activeSlide.item.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={activeSlide.item.imageUrl}
                        alt={activeSlide.item.title}
                        className="h-14 w-20 rounded-lg object-cover border shrink-0"
                        style={{ borderColor: palette.border }}
                      />
                    ) : (
                      <div className="shrink-0 hidden sm:block">
                        <Lottie3DIcon name="lantern" size={38} pedestal={false} />
                      </div>
                    )}
                    <div className="min-w-0">
                      {activeSlide.item.subtitle && (
                        <p
                          className="text-[10px] lg:text-[0.72vw] font-bold truncate"
                          style={{ color: palette.gold }}
                        >
                          {activeSlide.item.subtitle}
                        </p>
                      )}
                      <p
                        className="text-xs lg:text-[0.85vw] leading-snug line-clamp-2 font-medium"
                        style={{ color: palette.textSecondary }}
                      >
                        {activeSlide.item.content || activeSlide.item.title}
                      </p>
                    </div>
                  </div>
                )}

                {activeSlide?.kind === "events" && (
                  <div className="space-y-1">
                    {activeSlide.items.slice(0, 2).map((ev) => {
                      const evDate = new Date(ev.startsAt);
                      const shortDate = evDate.toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      });
                      return (
                        <div key={ev.id} className="flex items-center justify-between gap-2 text-xs lg:text-[0.78vw]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="rounded px-1.5 py-0.5 text-[9px] font-black uppercase shrink-0"
                              style={{ background: `${palette.gold}22`, color: palette.gold }}
                            >
                              {shortDate}
                            </span>
                            <span className="font-bold truncate">{ev.title}</span>
                          </div>
                          {ev.location && (
                            <span
                              className="hidden sm:inline-flex items-center gap-0.5 text-[10px] shrink-0"
                              style={{ color: palette.textMuted }}
                            >
                              <MapPin className="h-2.5 w-2.5" /> {ev.location}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {activeSlide?.kind === "wisdom" && (
                  <div className="space-y-0.5">
                    <p
                      className="font-arabic text-sm lg:text-[1.05vw] font-bold truncate"
                      style={{ color: palette.gold }}
                    >
                      {activeSlide.item.arabic}
                    </p>
                    <p
                      className="text-[11px] lg:text-[0.78vw] italic line-clamp-2 leading-snug"
                      style={{ color: palette.textSecondary }}
                    >
                      &ldquo;{activeSlide.item.english}&rdquo;{" "}
                      <span className="not-italic font-bold" style={{ color: palette.green }}>
                        — {activeSlide.item.source}
                      </span>
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ═══ ROW 3: HIGH-VISIBILITY 5 DAILY PRAYERS HOROLOGY DOCK ═════════════ */}
      {showPrayerBar && (
        <section
          className="relative z-10 grid grid-cols-2 sm:grid-cols-5 lg:flex gap-2.5 lg:gap-[0.9vw] px-3 lg:px-[1.5vw] shrink-0"
          style={{ paddingBottom: showFooter ? "8.2vh" : "1.2vh" }}
        >
          {shownPrayers.map((p) => {
            const isNext = nextPray?.key === p.key;
            const prayerSec = timeToSeconds(p.adhan);
            const hasPassed = nowSec >= 0 && prayerSec >= 0 && prayerSec < nowSec && !isNext;
            const af = fmtTime(p.adhan, is24h);
            const qf = fmtTime(p.iqamaTime, iqama24h);
            const c = isPreAdhan && isNext ? "#f59e0b" : p.color;

            return (
              <div
                key={p.key}
                className={`relative rounded-2xl border flex flex-col justify-between overflow-hidden transition-all duration-500 ${panelClass}`}
                style={{
                  flex: isNext ? 1.44 : 1,
                  padding: isNext ? "0.9vh 1vw" : "0.75vh 0.85vw",
                  opacity: hasPassed ? 0.72 : 1,
                  borderColor: isNext ? `${c}dd` : palette.border,
                  background: isNext
                    ? palette.isLight
                      ? `linear-gradient(155deg, ${p.glow} 0%, rgba(255,253,248,0.96) 68%)`
                      : `linear-gradient(155deg, ${p.glow} 0%, ${palette.cardBg} 64%)`
                    : palette.cardBg,
                  boxShadow: isNext ? `0 0 36px -4px ${p.glow}` : undefined,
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
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isNext ? (
                      <Lottie3DIcon
                        name={p.isDark ? "crescent" : "sun"}
                        size={30}
                        pedestal={false}
                      />
                    ) : p.isDark ? (
                      <Moon className="h-4 w-4 lg:h-[1.4vw] lg:w-[1.4vw] shrink-0" style={{ color: c }} />
                    ) : (
                      <Sun className="h-4 w-4 lg:h-[1.4vw] lg:w-[1.4vw] shrink-0" style={{ color: c }} />
                    )}
                    <span
                      className="font-black tracking-[0.08em] truncate"
                      style={{
                        fontSize: isNext ? "clamp(15px, 1.65vw, 32px)" : "clamp(13px, 1.25vw, 24px)",
                        color: isNext ? c : palette.textPrimary,
                      }}
                    >
                      {p.label}
                    </span>
                    {isNext && (
                      <span
                        className="hidden sm:inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] lg:text-[0.62vw] font-black uppercase text-white"
                        style={{ background: c }}
                      >
                        NEXT
                      </span>
                    )}
                    {hasPassed && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500/80 shrink-0" />
                    )}
                  </div>
                  <span className="font-arabic text-base lg:text-[1.25vw] shrink-0" style={{ color: `${c}dd` }}>
                    {p.arabic}
                  </span>
                </div>

                <div
                  className="h-[1px] my-1 lg:my-[0.35vh]"
                  style={{ background: `linear-gradient(90deg, ${c}44, transparent)` }}
                />

                <div className="flex items-center">
                  <div className="flex-1 text-center border-r" style={{ borderColor: palette.border }}>
                    <div
                      className="text-[10px] lg:text-[0.72vw] font-black tracking-[0.18em]"
                      style={{ color: palette.gold }}
                    >
                      ADHAN
                    </div>
                    <div
                      className="leading-[0.9] mt-0.5 tabular-nums"
                      style={{
                        fontFamily: CLOCK,
                        color: palette.gold,
                        fontSize: isNext ? "clamp(34px, 4.1vw, 82px)" : "clamp(28px, 3.4vw, 68px)",
                      }}
                    >
                      {af.hm}
                    </div>
                    {af.ampm && (
                      <div className="text-[10px] lg:text-[0.78vw] font-bold opacity-80">{af.ampm}</div>
                    )}
                  </div>

                  {iqamaEnabled && p.hasIqamah && (
                    <div className="flex-1 text-center">
                      <div
                        className="text-[10px] lg:text-[0.72vw] font-black tracking-[0.18em]"
                        style={{ color: palette.green }}
                      >
                        IQAMAH {p.iqamaTag && isNext ? `(${p.iqamaTag})` : ""}
                      </div>
                      <div
                        className="leading-[0.9] mt-0.5 tabular-nums"
                        style={{
                          fontFamily: CLOCK,
                          color: palette.green,
                          fontSize: isNext ? "clamp(34px, 4.1vw, 82px)" : "clamp(28px, 3.4vw, 68px)",
                        }}
                      >
                        {qf.hm}
                      </div>
                      {qf.ampm && (
                        <div className="text-[10px] lg:text-[0.78vw] font-bold opacity-80">{qf.ampm}</div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* ═══ ROW 4: SLIM GLASS TICKER & QR FOOTER ═════════════════════════════ */}
      {showFooter && (
        <footer
          className="fixed bottom-0 inset-x-0 z-20 flex items-stretch h-[7.2vh] min-h-[56px] border-t backdrop-blur-xl overflow-hidden"
          style={{ borderColor: palette.border, background: palette.footerBg }}
        >
          <div
            className="shrink-0 flex items-center gap-2.5 px-3 lg:px-[1.1vw] border-r"
            style={{ borderColor: palette.border }}
          >
            {qrTargetUrl ? (
              <div className="rounded-lg bg-white p-1 shadow-xs border border-black/10">
                <QRCodeSVG value={qrTargetUrl} size={38} bgColor="#ffffff" fgColor="#061611" level="M" />
              </div>
            ) : (
              <div className="h-10 w-10 rounded-lg bg-white/10" />
            )}
            <div className="hidden sm:block leading-tight">
              <div
                className="text-[10px] lg:text-[0.66vw] font-black tracking-[0.2em]"
                style={{ color: palette.gold }}
              >
                {qrLabel}
              </div>
              <div className="text-[10px] lg:text-[0.66vw]" style={{ color: palette.textMuted }}>
                {mosqueTz || "Local Sanctuary"}
              </div>
            </div>
          </div>

          <div className="flex-1 flex items-center overflow-hidden px-4">
            <div className="marquee-track text-sm lg:text-[1.2vw] font-semibold tracking-[0.03em]">
              <span className="pr-24">{tickerText}</span>
              <span className="pr-24" aria-hidden="true">
                {tickerText}
              </span>
            </div>
          </div>

          <div
            className="hidden md:flex shrink-0 items-center gap-2 px-4 lg:px-[1.1vw] border-l"
            style={{ borderColor: palette.border }}
          >
            <span
              className="text-[11px] lg:text-[0.75vw] font-black tracking-[0.3em] uppercase"
              style={{ color: palette.gold }}
            >
              MAWAQIT
            </span>
          </div>
        </footer>
      )}
    </div>
  );
}
