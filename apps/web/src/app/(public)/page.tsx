"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Globe2,
  MapPin,
  Megaphone,
  QrCode,
  ShieldCheck,
  Sparkles,
  Sunrise,
  Tv,
  VolumeX,
  Wifi,
} from "lucide-react";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import type { Lottie3DIconName } from "@/lib/lottie-3d-data";
import { cn } from "@/lib/utils";

/* =========================================================
   REACT 19 PURE CLOCK STORE (No setState-in-effect, SSR-safe)
   ========================================================= */
function subscribeTick(onStoreChange: () => void) {
  const id = setInterval(onStoreChange, 1000);
  return () => clearInterval(id);
}

function getClientEpochSec() {
  return Math.floor(Date.now() / 1000);
}

function getServerEpochSec() {
  return 0;
}

function useLiveSecond() {
  return useSyncExternalStore(subscribeTick, getClientEpochSec, getServerEpochSec);
}

/* =========================================================
   PRAYER SCHEDULE & TIME HELPERS
   ========================================================= */
interface DailyPrayer {
  key: string;
  name: string;
  arabic: string;
  adhan24: string;
  iqamah24: string;
  accent: string;
}

const DAILY_PRAYERS: DailyPrayer[] = [
  { key: "fajr", name: "Fajr", arabic: "الفجر", adhan24: "05:12", iqamah24: "05:32", accent: "#818cf8" },
  { key: "dhuhr", name: "Dhuhr", arabic: "الظهر", adhan24: "12:15", iqamah24: "12:30", accent: "#d97706" },
  { key: "asr", name: "Asr", arabic: "العصر", adhan24: "15:35", iqamah24: "15:50", accent: "#ea580c" },
  { key: "maghrib", name: "Maghrib", arabic: "المغرب", adhan24: "18:22", iqamah24: "18:27", accent: "#10b981" },
  { key: "isha", name: "Isha", arabic: "العشاء", adhan24: "19:42", iqamah24: "19:57", accent: "#a78bfa" },
];

function formatTime(hhmm: string, is24h: boolean): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (is24h) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
}

function getActiveScheduleState(epochSec: number) {
  if (epochSec === 0) {
    return {
      nextPrayer: DAILY_PRAYERS[3],
      countdown: { h: "01", m: "18", s: "42" },
      clockStr: "05:03:18 PM",
      gregorianStr: "Friday, Sanctuary Live Preview",
      hijriEn: "14 Ramadan 1447 AH",
      hijriAr: "١٤ رمضان ١٤٤٧ هـ",
    };
  }

  const now = new Date(epochSec * 1000);
  const nowSecOfDay = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  let chosen = DAILY_PRAYERS[0];
  let diff = 0;
  let matchedToday = false;

  for (const p of DAILY_PRAYERS) {
    const [ph, pm] = p.adhan24.split(":").map(Number);
    const pSec = ph * 3600 + pm * 60;
    if (pSec > nowSecOfDay) {
      chosen = p;
      diff = pSec - nowSecOfDay;
      matchedToday = true;
      break;
    }
  }

  if (!matchedToday) {
    const [fh, fm] = DAILY_PRAYERS[0].adhan24.split(":").map(Number);
    chosen = DAILY_PRAYERS[0];
    diff = 86400 - nowSecOfDay + fh * 3600 + fm * 60;
  }

  const h = String(Math.floor(diff / 3600)).padStart(2, "0");
  const m = String(Math.floor((diff % 3600) / 60)).padStart(2, "0");
  const s = String(diff % 60).padStart(2, "0");

  let hijriEn = "Islamic Umm al-Qura Calendar";
  let hijriAr = "التقويم الهجري";
  try {
    hijriEn = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(now);
    hijriAr = new Intl.DateTimeFormat("ar-u-ca-islamic-umalqura", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(now);
  } catch {
    // Fallback if browser Intl lacks islamic-umalqura
  }

  return {
    nextPrayer: chosen,
    countdown: { h, m, s },
    clockStr: now.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
    gregorianStr: now.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }),
    hijriEn,
    hijriAr,
  };
}

/* =========================================================
   STATIC SHOWCASE DATA
   ========================================================= */
const PLATFORM_METRICS = [
  { value: "4K 60fps", label: "Kiosk & Smart TV Engine" },
  { value: "11 Modules", label: "Granular Mosque Configs" },
  { value: "365-Day", label: "CSV & Timezone Schedules" },
  { value: "TOTP 2FA", label: "Multi-Tenant Admin Security" },
];

const BENTO_CAPABILITIES: Array<{
  lottie: Lottie3DIconName;
  eyebrow: string;
  title: string;
  description: string;
  bullets: string[];
  span: string;
}> = [
  {
    lottie: "display",
    eyebrow: "Prayer Hall Kiosk Engine",
    title: "7-State Autonomous Smart TV & 3D Lottie Icons",
    description:
      "Long-range typography with automatic transitions through Pre-Adhan, Adhan Calling, 60-tick Iqamah rings, Phone Silence, Black Screen, and Post-Prayer Dhikr.",
    bullets: ["14 offline-safe 3D animated Lottie icons", "8 Dark & Daylight Ivory TV themes + live SSE sync"],
    span: "lg:col-span-7",
  },
  {
    lottie: "media-reel",
    eyebrow: "Linear Media Showcase",
    title: "Photo & Video Announcements With Exact Interval Gaps",
    description:
      "Upload HD photos, MP4/WebM videos, or YouTube messages to play full-screen on configurable linear gaps with clear structured details and pinned prayer clocks.",
    bullets: ["Split, Cinema & Editorial Card layouts", "Auto-pauses before Adhan so prayers stay unobstructed"],
    span: "lg:col-span-5",
  },
  {
    lottie: "lantern",
    eyebrow: "Royal Celebration Mode",
    title: "Special Eid al-Fitr & Eid al-Adha Display",
    description:
      "Activates automatically on 1 Shawwal & 10 Dhul Hijjah with multi-session Eid Jama’ah countdowns, illuminated Takbirat, Fitrana, Qurbani & Imam/hall details.",
    bullets: ["Auto Hijri activation or 1-click admin override", "Swinging lanterns & Eid al-Fitr / Adha palettes"],
    span: "lg:col-span-4",
  },
  {
    lottie: "compass",
    eyebrow: "Observatory Horology",
    title: "Qibla Astrolabe, 3D Weather & Solar Arc",
    description:
      "Displays live Qibla bearing toward Makkah, animated 3D local weather, solar/night horizon arc, Ramadan Imsak/Iftar, and scannable Sadaqah QR footers.",
    bullets: ["1-click 365-day astronomical schedule generator", "Per-prayer Adhan offsets & Delay/Fixed Iqamah"],
    span: "lg:col-span-4",
  },
  {
    lottie: "security",
    eyebrow: "Multi-Tenant Governance",
    title: "Role-Scoped Staff, Audit Logs & TOTP 2FA",
    description:
      "Assign Mosque Admins and Volunteers with strict tenant isolation, token-family refresh rotation, redacted activity logs, and QR-enrolled TOTP 2FA.",
    bullets: ["Bcrypt cost-12 credential hashing", "Interactive 16:9 Live Config Simulator"],
    span: "lg:col-span-4",
  },
];

const TV_THEMES = [
  {
    id: "emerald",
    name: "Sanctuary Emerald",
    bg: "linear-gradient(155deg, #04130e 0%, #0a291f 55%, #05110d 100%)",
    card: "rgba(9, 24, 18, 0.92)",
    accent: "#dbb35c",
    secondary: "#10b981",
  },
  {
    id: "classic",
    name: "Classic Brass",
    bg: "linear-gradient(155deg, #120e07 0%, #261c0c 55%, #0d0a05 100%)",
    card: "rgba(22, 17, 9, 0.92)",
    accent: "#f0c75e",
    secondary: "#22c55e",
  },
  {
    id: "minimal",
    name: "Minimal Slate",
    bg: "linear-gradient(155deg, #060b14 0%, #0f1d33 55%, #070c16 100%)",
    card: "rgba(10, 18, 30, 0.92)",
    accent: "#94a3b8",
    secondary: "#38bdf8",
  },
  {
    id: "cosmic",
    name: "Nocturnal Indigo",
    bg: "linear-gradient(155deg, #090617 0%, #1d103b 55%, #090614 100%)",
    card: "rgba(15, 10, 30, 0.92)",
    accent: "#e2be6b",
    secondary: "#a78bfa",
  },
] as const;

const NOTICE_ITEMS = [
  {
    tag: "Jumu’ah",
    title: "Friday Khutbah & Dual Congregation",
    body: "First Khutbah begins promptly at 12:30 PM (Arabic & English). Second session at 1:45 PM.",
    meta: "Every Friday · Main Prayer Hall",
  },
  {
    tag: "Education",
    title: "Weekend Tajweed & Youth Halaqa",
    body: "Structured Quranic recitation circles for ages 6–16 every Saturday & Sunday morning after Fajr & at 9:30 AM.",
    meta: "Saturdays · Sanctuary Library",
  },
  {
    tag: "Community",
    title: "Monthly Timetable & Ramadan Readiness",
    body: "Congregation members can scan the prayer-hall TV QR code anytime to view live Adhan & Iqamah updates on mobile.",
    meta: "Live Sync · Mobile & Kiosk",
  },
];

const UPCOMING_EVENTS = [
  { day: "14", month: "RAM", title: "Community Iftar & Maghrib Gathering", time: "6:15 PM · Courtyard" },
  { day: "19", month: "RAM", title: " Tafsir Evening: Architecture of Gratitude", time: "After Isha · Main Hall" },
  { day: "27", month: "RAM", title: "Qiyam al-Layl & Suhoor Congregation", time: "2:30 AM · Full Sanctuary" },
];

/* =========================================================
   SECTION HEADER COMPONENT
   ========================================================= */
function SectionHeading({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center mb-12">
      <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/25 bg-amber-500/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--islamic-gold)] mb-3">
        <Sparkles className="h-3 w-3" />
        {eyebrow}
      </span>
      <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-foreground leading-tight">
        {title}
      </h2>
      <p className="mt-3 text-base text-muted-foreground leading-relaxed">{subtitle}</p>
    </div>
  );
}

/* =========================================================
   MAIN HOMEPAGE
   ========================================================= */
export default function HomePage() {
  const epochSec = useLiveSecond();
  const live = getActiveScheduleState(epochSec);

  const [is24h, setIs24h] = useState(false);
  const [tvThemeId, setTvThemeId] = useState<(typeof TV_THEMES)[number]["id"]>("emerald");
  const [tvMode, setTvMode] = useState<"normal" | "iqamah" | "silence">("normal");

  const activeTvTheme = TV_THEMES.find((t) => t.id === tvThemeId) ?? TV_THEMES[0];

  return (
    <div className="relative overflow-x-hidden">
      {/* =====================================================
          1. EDITORIAL HERO SECTION
          ===================================================== */}
      <section className="relative overflow-hidden border-b border-border pt-10 pb-20 lg:pt-16 lg:pb-28">
        {/* Adaptive Background Texture & Soft Ambient Orbs */}
        <div className="absolute inset-0 geometric-pattern-subtle opacity-70 pointer-events-none" aria-hidden="true" />
        <div
          className="absolute -top-24 -left-24 h-[420px] w-[420px] rounded-full opacity-35 blur-3xl pointer-events-none"
          style={{ background: "radial-gradient(circle, var(--islamic-green-glow), transparent 70%)" }}
          aria-hidden="true"
        />
        <div
          className="absolute top-1/3 -right-24 h-[380px] w-[380px] rounded-full opacity-30 blur-3xl pointer-events-none"
          style={{ background: "radial-gradient(circle, var(--islamic-gold-glow), transparent 70%)" }}
          aria-hidden="true"
        />

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Left Copy & Live Horology Pill (6 cols) */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 space-y-6"
            >
              {/* Bismillah + 3D Crescent Lottie */}
              <div className="inline-flex items-center gap-3 rounded-full border border-border bg-card/85 pr-5 pl-2 py-1.5 shadow-xs backdrop-blur-md">
                <Lottie3DIcon name="crescent" size={36} pedestal={false} />
                <span className="font-arabic text-base sm:text-lg text-[var(--islamic-gold)]">
                  بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ
                </span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-black tracking-tight text-foreground leading-[1.06]">
                Sacred Architecture Meets{" "}
                <span className="shimmer-gold">Precision Prayer</span>{" "}
                Horology.
              </h1>

              <p className="max-w-xl text-base sm:text-lg text-muted-foreground leading-relaxed">
                Transform any prayer hall TV or kiosk into a serene, autonomous Adhan &amp; Iqamah
                sanctuary display—synchronized with Hijri calendars, CSV timetables, flash
                announcements, and multi-tenant mosque administration.
              </p>

              {/* Live Synchronized Clock & Hijri Strip */}
              <div className="sanctuary-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 max-w-xl">
                <div className="flex items-center gap-3.5">
                  <Lottie3DIcon name="clock" size={52} />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
                        Live Local Horology
                      </span>
                    </div>
                    <p className="text-2xl sm:text-3xl font-black tabular-nums text-foreground tracking-tight">
                      {live.clockStr}
                    </p>
                    <p className="text-xs text-muted-foreground">{live.gregorianStr}</p>
                  </div>
                </div>

                <div className="sm:text-right border-t sm:border-t-0 border-border pt-3 sm:pt-0 w-full sm:w-auto">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--islamic-gold)]">
                    {live.hijriEn}
                  </p>
                  <p className="font-arabic text-base text-foreground mt-0.5">{live.hijriAr}</p>
                </div>
              </div>

              {/* Primary Actions */}
              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  href="/mosques"
                  id="hero-find-mosque"
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-bold text-primary-foreground shadow-md transition-all hover:opacity-92 hover:shadow-lg"
                >
                  <Compass className="h-4 w-4" />
                  Explore Live Mosques
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/register"
                  id="hero-add-mosque"
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-7 py-3.5 text-sm font-bold text-foreground shadow-2xs transition-all hover:border-amber-500/50 hover:bg-muted"
                >
                  Register Your Mosque
                </Link>
              </div>
            </motion.div>

            {/* Right Visual Showcase — Realistic Prayer Hall Photo + Floating 3D Lottie Overlays (6 cols) */}
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.65, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 relative"
            >
              <div className="relative rounded-3xl overflow-hidden border border-border shadow-2xl bg-card p-2">
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl">
                  <Image
                    src="/images/hero-mosque-display.jpg"
                    alt="Modern mosque prayer hall with wall-mounted Mawaqit digital Adhan display"
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 50vw"
                    className="object-cover transition-transform duration-700 hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

                  {/* Top-left Live Sanctuary Badge */}
                  <div className="absolute top-3.5 left-3.5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/55 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
                    <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Al-Azhar Sanctuary · 4K Kiosk Active</span>
                  </div>

                  {/* Bottom Caption inside Photo */}
                  <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-end justify-between gap-3 text-white">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300">
                        Next Congregation · {live.nextPrayer.name}
                      </p>
                      <p className="text-xl sm:text-2xl font-black tracking-tight">
                        Adhan {formatTime(live.nextPrayer.adhan24, is24h)}{" "}
                        <span className="text-sm font-normal text-white/75">
                          · Iqamah {formatTime(live.nextPrayer.iqamah24, is24h)}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-black/65 px-3.5 py-2 backdrop-blur-md">
                      <Clock className="h-4 w-4 text-amber-300" />
                      <span className="font-mono text-base font-black tabular-nums text-amber-300">
                        -{live.countdown.h}:{live.countdown.m}:{live.countdown.s}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Floating 3D Mosque Badge Card */}
              <div className="hidden sm:flex items-center gap-3 sanctuary-card rounded-2xl px-4 py-3 absolute -bottom-6 -left-5 shadow-xl backdrop-blur-xl">
                <Lottie3DIcon name="mosque" size={48} />
                <div>
                  <p className="text-xs font-bold text-foreground">Autonomous Salah Mode</p>
                  <p className="text-[11px] text-muted-foreground">
                    Auto-dims screen during congregational prayer
                  </p>
                </div>
              </div>
            </motion.div>
          </div>

          {/* Metrics Bar */}
          <div className="mt-16 grid grid-cols-2 lg:grid-cols-4 gap-4 pt-8 border-t border-border">
            {PLATFORM_METRICS.map((m) => (
              <div
                key={m.label}
                className="sanctuary-card rounded-2xl px-5 py-4 flex flex-col justify-center"
              >
                <span className="text-xl sm:text-2xl font-black text-foreground tracking-tight">
                  {m.value}
                </span>
                <span className="text-xs font-medium text-muted-foreground mt-0.5">
                  {m.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================
          2. LIVE DAILY PRAYER HOROLOGY & COUNTDOWN
          ===================================================== */}
      <section id="prayer-times" className="py-20 bg-surface/60 border-b border-border relative">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.22em] text-[var(--islamic-gold)] mb-2">
                <Clock className="h-3.5 w-3.5" />
                Real-Time Daily Schedule
              </span>
              <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-foreground">
                Today&apos;s Five Daily Prayers
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground mt-1">
                Dynamically highlights the upcoming prayer and ticks down to the second.
              </p>
            </div>

            {/* Interactive 12h / 24h Format Switch */}
            <div className="inline-flex items-center gap-1 rounded-full border border-border bg-card p-1 self-start md:self-auto">
              <button
                type="button"
                onClick={() => setIs24h(false)}
                className={cn(
                  "rounded-full px-4 py-1.5 text-xs font-bold transition-all cursor-pointer",
                  !is24h
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                12-Hour (AM/PM)
              </button>
              <button
                type="button"
                onClick={() => setIs24h(true)}
                className={cn(
                  "rounded-full px-4 py-1.5 text-xs font-bold transition-all cursor-pointer",
                  is24h
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                24-Hour
              </button>
            </div>
          </div>

          {/* 5 Prayer Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
            {DAILY_PRAYERS.map((prayer) => {
              const isNext = live.nextPrayer.key === prayer.key;
              return (
                <div
                  key={prayer.key}
                  className={cn(
                    "relative rounded-2xl p-5 transition-all duration-300 flex flex-col justify-between gap-5",
                    isNext
                      ? "border-2 border-[var(--islamic-gold)] bg-gradient-to-b from-emerald-950/90 to-emerald-900/95 text-white shadow-xl -translate-y-1"
                      : "sanctuary-card hover:-translate-y-0.5"
                  )}
                >
                  {isNext && (
                    <span className="absolute -top-3 left-5 rounded-full bg-gradient-to-r from-[#b8892d] via-[#e2be6b] to-[#c4963a] px-3 py-0.5 text-[10px] font-black uppercase tracking-widest text-[#09120f] shadow">
                      Next Prayer
                    </span>
                  )}

                  <div className="flex items-start justify-between">
                    <div>
                      <p
                        className={cn(
                          "text-sm font-bold uppercase tracking-wider",
                          isNext ? "text-amber-300" : "text-foreground"
                        )}
                      >
                        {prayer.name}
                      </p>
                      <p
                        className={cn(
                          "text-[11px]",
                          isNext ? "text-white/70" : "text-muted-foreground"
                        )}
                      >
                        Congregational Salah
                      </p>
                    </div>
                    <span
                      className="font-arabic text-2xl leading-none"
                      style={{ color: isNext ? "#f0d28a" : "var(--islamic-gold)" }}
                    >
                      {prayer.arabic}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-current/10">
                    <div
                      className={cn(
                        "rounded-xl p-2.5",
                        isNext ? "bg-white/10" : "bg-surface"
                      )}
                    >
                      <p
                        className={cn(
                          "text-[10px] font-bold uppercase tracking-wider",
                          isNext ? "text-white/65" : "text-muted-foreground"
                        )}
                      >
                        Adhan
                      </p>
                      <p
                        className={cn(
                          "text-sm font-black tabular-nums mt-0.5",
                          isNext ? "text-white" : "text-foreground"
                        )}
                      >
                        {formatTime(prayer.adhan24, is24h)}
                      </p>
                    </div>
                    <div
                      className={cn(
                        "rounded-xl p-2.5",
                        isNext
                          ? "bg-amber-400/20 border border-amber-300/30"
                          : "bg-primary/8 border border-primary/15"
                      )}
                    >
                      <p
                        className={cn(
                          "text-[10px] font-bold uppercase tracking-wider",
                          isNext ? "text-amber-200" : "text-primary"
                        )}
                      >
                        Iqamah
                      </p>
                      <p
                        className={cn(
                          "text-sm font-black tabular-nums mt-0.5",
                          isNext ? "text-amber-300" : "text-primary"
                        )}
                      >
                        {formatTime(prayer.iqamah24, is24h)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Countdown + Sunrise & Jumu'ah Strip */}
          <div className="sanctuary-card rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <Lottie3DIcon name="clock" size={64} />
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--islamic-gold)]">
                  Countdown to {live.nextPrayer.name} Adhan
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl sm:text-4xl font-black tabular-nums text-foreground">
                    {live.countdown.h}:{live.countdown.m}:{live.countdown.s}
                  </span>
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    hrs · min · sec
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto justify-start lg:justify-end">
              <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3">
                <Sunrise className="h-5 w-5 text-amber-500" />
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Shuruq (Sunrise)
                  </p>
                  <p className="text-sm font-black tabular-nums text-foreground">
                    {formatTime("06:34", is24h)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3">
                <Calendar className="h-5 w-5 text-primary" />
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Jumu&apos;ah Khutbah
                  </p>
                  <p className="text-sm font-black tabular-nums text-foreground">
                    {formatTime("12:30", is24h)} &amp; {formatTime("13:45", is24h)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================
          3. 3D LOTTIE BENTO CAPABILITIES & ADMIN WORKSPACE PHOTO
          ===================================================== */}
      <section id="features" className="py-24 relative">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow="3D Animated System Architecture"
            title="Purpose-Built for Every Sanctuary Workflow"
            subtitle="Every module in Mawaqit connects directly from the mosque administrator's desk to the prayer hall's 4K display."
          />

          {/* Featured Realistic Admin Studio Card */}
          <div className="sanctuary-card rounded-3xl overflow-hidden mb-6 grid lg:grid-cols-12">
            <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center gap-3.5">
                  <Lottie3DIcon name="mosque" size={60} />
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--islamic-gold)]">
                      Unified Command Center
                    </span>
                    <h3 className="text-2xl font-black text-foreground">
                      Remote Timetable &amp; Display Administration
                    </h3>
                  </div>
                </div>

                <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                  Update a single day&apos;s Fajr Iqamah, bulk-import a 12-month CSV calendar, or switch
                  your prayer hall wallpaper—connected displays refresh automatically via live SSE
                  streaming and resilient polling fallbacks.
                </p>

                <ul className="space-y-2.5 pt-1">
                  {[
                    "12-month interactive prayer grid with instant inline day editing",
                    "Downloadable CSV templates supporting comma & semicolon formats",
                    "9-section configuration accordion (Regional, Athan, Iqamah, Jumu’ah, Eid)",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-foreground">
                      <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-primary-foreground shadow-xs hover:opacity-90 transition-opacity"
                >
                  Launch Mosque Dashboard
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-5 py-2.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
                >
                  Admin Sign In
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6 relative min-h-[280px] lg:min-h-full">
              <Image
                src="/images/admin-workspace.jpg"
                alt="Mosque administrator laptop and tablet running Mawaqit timetable dashboard"
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent lg:bg-gradient-to-r lg:from-black/25 lg:to-transparent" />
            </div>
          </div>

          {/* 3D Lottie Bento Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {BENTO_CAPABILITIES.map((item) => (
              <div
                key={item.title}
                className={cn(
                  "sanctuary-card rounded-3xl p-7 flex flex-col justify-between gap-5",
                  item.span
                )}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <Lottie3DIcon name={item.lottie} size={64} />
                    <span className="rounded-full border border-border bg-surface px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                      {item.eyebrow}
                    </span>
                  </div>
                  <h3 className="text-xl font-black text-foreground">{item.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {item.description}
                  </p>
                </div>

                <div className="space-y-2 border-t border-border pt-4">
                  {item.bullets.map((b) => (
                    <div key={b} className="flex items-center gap-2 text-xs font-medium text-foreground">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--islamic-gold)]" />
                      <span>{b}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================
          4. INTERACTIVE SMART TV DISPLAY STUDIO
          ===================================================== */}
      <section id="display-preview" className="py-24 bg-surface/70 border-y border-border">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow="Interactive Kiosk Simulator"
            title="Preview Your Prayer Hall TV Before Installing"
            subtitle="Test the live display themes and autonomous prayer-time state overlays right here."
          />

          {/* Interactive Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            {/* Theme Picker */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground mr-1">
                Theme:
              </span>
              {TV_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTvThemeId(t.id)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                    tvThemeId === t.id
                      ? "border-[var(--islamic-gold)] bg-card text-foreground shadow-xs"
                      : "border-border bg-surface text-muted-foreground hover:text-foreground"
                  )}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: t.secondary }}
                  />
                  {t.name}
                </button>
              ))}
            </div>

            {/* State Mode Switcher */}
            <div className="inline-flex items-center gap-1 rounded-full border border-border bg-card p-1">
              {(
                [
                  { id: "normal", label: "Normal Clock", icon: Tv },
                  { id: "iqamah", label: "Iqamah Ring", icon: Clock },
                  { id: "silence", label: "Phone Silence", icon: VolumeX },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTvMode(id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer",
                    tvMode === id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 16:9 Bezel TV Mockup */}
          <div className="mx-auto max-w-5xl">
            <div className="rounded-[2rem] border-[6px] border-neutral-800 bg-neutral-950 p-1.5 shadow-2xl">
              <div
                className="relative rounded-[1.55rem] overflow-hidden p-5 sm:p-8 text-white transition-all duration-500 min-h-[380px] flex flex-col justify-between"
                style={{ background: activeTvTheme.bg }}
              >
                <div className="absolute inset-0 geometric-pattern-dark opacity-40 pointer-events-none" />

                {/* Top TV Header */}
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/12">
                  <div className="flex items-center gap-3">
                    <Lottie3DIcon name="crescent" size={40} pedestal={false} />
                    <div>
                      <p className="text-base sm:text-lg font-black tracking-wide uppercase">
                        Al-Azhar Jumma Masjid
                      </p>
                      <p className="text-xs text-white/60 flex items-center gap-1">
                        <MapPin className="h-3 w-3" style={{ color: activeTvTheme.accent }} />
                        Galgamuwa · Sri Lanka
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-xl sm:text-2xl font-black tabular-nums">{live.clockStr}</p>
                    <p className="text-xs font-semibold" style={{ color: activeTvTheme.accent }}>
                      {live.hijriEn} · 28°C Clear
                    </p>
                  </div>
                </div>

                {/* Middle Dynamic Screen Mode */}
                <div className="relative z-10 my-6">
                  {tvMode === "normal" && (
                    <div className="grid md:grid-cols-12 gap-4 items-stretch">
                      <div
                        className="md:col-span-6 rounded-2xl p-5 border border-white/12 flex flex-col justify-between"
                        style={{ background: activeTvTheme.card }}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="rounded-full px-3 py-0.5 text-[10px] font-black uppercase tracking-widest text-black"
                            style={{ background: activeTvTheme.accent }}
                          >
                            Next Prayer
                          </span>
                          <span
                            className="font-arabic text-2xl"
                            style={{ color: activeTvTheme.accent }}
                          >
                            {live.nextPrayer.arabic}
                          </span>
                        </div>
                        <div className="my-3">
                          <p className="text-3xl sm:text-4xl font-black uppercase tracking-wide">
                            {live.nextPrayer.name}
                          </p>
                          <p
                            className="font-mono text-2xl sm:text-3xl font-black tabular-nums mt-1"
                            style={{ color: activeTvTheme.secondary }}
                          >
                            -{live.countdown.h}:{live.countdown.m}:{live.countdown.s}
                          </p>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs border-t border-white/10 pt-3">
                          <div>
                            <span className="text-white/50 block">ADHAN</span>
                            <span className="font-bold text-amber-300 text-base tabular-nums">
                              {formatTime(live.nextPrayer.adhan24, is24h)}
                            </span>
                          </div>
                          <div>
                            <span className="text-white/50 block">IQAMAH</span>
                            <span className="font-bold text-emerald-400 text-base tabular-nums">
                              {formatTime(live.nextPrayer.iqamah24, is24h)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="md:col-span-6 grid grid-cols-5 gap-2">
                        {DAILY_PRAYERS.map((p) => {
                          const active = p.key === live.nextPrayer.key;
                          return (
                            <div
                              key={p.key}
                              className="rounded-xl p-2.5 flex flex-col justify-between text-center border"
                              style={{
                                background: active ? "rgba(219,179,92,0.16)" : activeTvTheme.card,
                                borderColor: active ? activeTvTheme.accent : "rgba(255,255,255,0.1)",
                              }}
                            >
                              <span className="text-[10px] font-black uppercase tracking-wider text-white/75">
                                {p.name}
                              </span>
                              <span
                                className="font-arabic text-sm my-1"
                                style={{ color: activeTvTheme.accent }}
                              >
                                {p.arabic}
                              </span>
                              <div>
                                <p className="text-xs font-black tabular-nums text-amber-300">
                                  {p.adhan24}
                                </p>
                                <p className="text-[10px] font-semibold tabular-nums text-emerald-400">
                                  {p.iqamah24}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {tvMode === "iqamah" && (
                    <div className="rounded-2xl border border-white/15 bg-black/45 p-6 flex flex-col sm:flex-row items-center justify-around gap-6 text-center sm:text-left">
                      <div>
                        <p
                          className="text-xs font-bold uppercase tracking-[0.3em]"
                          style={{ color: activeTvTheme.accent }}
                        >
                          Iqamah Countdown Active
                        </p>
                        <p className="text-3xl sm:text-4xl font-black mt-1">
                          {live.nextPrayer.name} Congregation
                        </p>
                        <p className="text-xs text-white/65 mt-1">
                          Please form straight rows shoulder-to-shoulder
                        </p>
                      </div>
                      <div
                        className="flex h-32 w-32 items-center justify-center rounded-full border-4 shadow-lg"
                        style={{ borderColor: activeTvTheme.secondary }}
                      >
                        <div className="text-center">
                          <span className="font-mono text-3xl font-black tabular-nums">
                            04:{live.countdown.s}
                          </span>
                          <span className="block text-[10px] uppercase tracking-widest text-white/60">
                            mins left
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {tvMode === "silence" && (
                    <div className="rounded-2xl border border-amber-400/30 bg-black/75 p-8 text-center space-y-2">
                      <VolumeX className="h-10 w-10 mx-auto text-amber-300" />
                      <p className="text-2xl sm:text-3xl font-black tracking-wide uppercase">
                        Please Silence Your Mobile Phones
                      </p>
                      <p className="text-xs uppercase tracking-[0.25em] text-amber-300">
                        {live.nextPrayer.name} Prayer Is About to Begin
                      </p>
                    </div>
                  )}
                </div>

                {/* Bottom TV Ticker Footer */}
                <div className="relative z-10 flex items-center justify-between gap-4 pt-3 border-t border-white/12 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: activeTvTheme.accent }}>
                    <QrCode className="h-4 w-4" />
                    SCAN FOR MOBILE TIMETABLE
                  </span>
                  <span className="truncate text-white/75">
                    Please silence mobile phones inside the prayer hall · Jumu&apos;ah Khutbah at 12:30 PM
                  </span>
                  <span className="hidden sm:inline font-black tracking-widest" style={{ color: activeTvTheme.accent }}>
                    MAWAQIT
                  </span>
                </div>
              </div>
            </div>
            <div className="mx-auto h-3 w-36 rounded-b-xl bg-neutral-800" />
          </div>
        </div>
      </section>

      {/* =====================================================
          5. COMMUNITY PULSE: NOTICES, EVENTS & COURTYARD CTA
          ===================================================== */}
      <section id="community" className="py-24 relative">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-16">
          {/* Live Notice Marquee */}
          <div className="sanctuary-card rounded-2xl overflow-hidden flex items-center h-12">
            <div className="flex h-full items-center gap-2 bg-primary px-4 text-xs font-black uppercase tracking-widest text-primary-foreground shrink-0">
              <Megaphone className="h-3.5 w-3.5" />
              Flash Ticker
            </div>
            <div className="overflow-hidden flex-1">
              <div className="marquee-track text-xs sm:text-sm font-medium text-foreground">
                <span className="px-6">
                  Jumu&apos;ah Khutbah begins every Friday at 12:30 PM · Weekend Quranic Tajweed registration open · Scan the prayer-hall QR code for mobile prayer times ·
                </span>
                <span className="px-6" aria-hidden="true">
                  Jumu&apos;ah Khutbah begins every Friday at 12:30 PM · Weekend Quranic Tajweed registration open · Scan the prayer-hall QR code for mobile prayer times ·
                </span>
              </div>
            </div>
          </div>

          {/* 2-Column Editorial Split: Announcements vs Events + Quranic Verse */}
          <div className="grid lg:grid-cols-12 gap-8">
            {/* Mosque Announcements (7 cols) */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--islamic-gold)]">
                    Sanctuary Notice Board
                  </p>
                  <h3 className="text-2xl font-black text-foreground">
                    Congregation Announcements
                  </h3>
                </div>
                <Lottie3DIcon name="lantern" size={54} />
              </div>

              {NOTICE_ITEMS.map((item) => (
                <div key={item.title} className="sanctuary-card rounded-2xl p-6 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-primary/10 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-primary">
                      {item.tag}
                    </span>
                    <span className="text-xs text-muted-foreground">{item.meta}</span>
                  </div>
                  <h4 className="text-base font-bold text-foreground">{item.title}</h4>
                  <p className="text-sm text-muted-foreground leading-relaxed">{item.body}</p>
                </div>
              ))}
            </div>

            {/* Upcoming Events + Quranic Reflection (5 cols) */}
            <div className="lg:col-span-5 space-y-5">
              <div className="sanctuary-card rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-black text-foreground">Upcoming Gatherings</h3>
                  <Globe2 className="h-4 w-4 text-[var(--islamic-gold)]" />
                </div>
                <div className="space-y-3">
                  {UPCOMING_EVENTS.map((ev) => (
                    <div
                      key={ev.title}
                      className="flex items-center gap-3.5 rounded-2xl border border-border bg-surface p-3.5"
                    >
                      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-gradient-to-br from-[#b8892d] to-[#d8ad4e] text-[#09120f]">
                        <span className="text-base font-black leading-none">{ev.day}</span>
                        <span className="text-[9px] font-bold uppercase">{ev.month}</span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-foreground truncate">{ev.title}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{ev.time}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Quranic Verse Reflection Card */}
              <div className="sanctuary-card rounded-3xl p-7 relative overflow-hidden">
                <div className="absolute inset-0 geometric-pattern opacity-40 pointer-events-none" />
                <div className="relative z-10 space-y-4 text-center">
                  <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-[var(--islamic-gold)]">
                    Quranic Reflection
                  </span>
                  <p className="font-arabic text-2xl leading-loose text-foreground">
                    وَأَقِيمُوا الصَّلَاةَ وَآتُوا الزَّكَاةَ وَارْكَعُوا مَعَ الرَّاكِعِينَ
                  </p>
                  <div className="gold-divider w-24 mx-auto" />
                  <p className="text-sm italic text-muted-foreground leading-relaxed">
                    &ldquo;And establish prayer and give zakah and bow with those who bow [in
                    worship and obedience].&rdquo;
                  </p>
                  <span className="inline-block rounded-full border border-border bg-surface px-3.5 py-1 text-xs font-bold text-[var(--islamic-gold)]">
                    Surah Al-Baqarah · 2:43
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Realistic Courtyard Architectural CTA Banner */}
          <div className="relative rounded-3xl overflow-hidden border border-border shadow-2xl min-h-[340px] flex items-center">
            <Image
              src="/images/mosque-courtyard.jpg"
              alt="Golden hour Andalusian mosque courtyard with reflection pool and glowing lanterns"
              fill
              sizes="100vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/70 to-black/35" />

            <div className="relative z-10 p-8 sm:p-12 lg:p-16 max-w-2xl space-y-5 text-white">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-400/15 px-3.5 py-1 text-xs font-bold text-amber-300 backdrop-blur-md">
                <ShieldCheck className="h-3.5 w-3.5" />
                Free Sanctuary Onboarding · Ready in Minutes
              </div>
              <h2 className="text-3xl sm:text-4xl font-black tracking-tight leading-tight">
                Bring Serene Digital Horology to Your Mosque Today.
              </h2>
              <p className="text-sm sm:text-base text-white/80 leading-relaxed">
                Create your administrator account, upload or configure your annual prayer schedule,
                and launch your fullscreen TV clock on any browser-enabled display.
              </p>
              <div className="flex flex-wrap gap-3.5 pt-2">
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#b8892d] via-[#e2be6b] to-[#c4963a] px-7 py-3.5 text-sm font-black text-[#09120f] shadow-lg transition-transform hover:scale-[1.02]"
                >
                  Register Your Mosque
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/mosques"
                  className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-7 py-3.5 text-sm font-bold text-white backdrop-blur-md hover:bg-white/20 transition-colors"
                >
                  Browse Live Displays
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
