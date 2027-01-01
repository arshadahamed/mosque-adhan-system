"use client";

import { useState, useEffect, useCallback, useRef, useSyncExternalStore } from "react";
import {
  LayoutGrid,
  Maximize2,
  Minimize2,
  Palette,
  Smartphone,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  applyAdhanOffset,
  applyHijriAdjust,
  calculateQiblaBearing,
  computeLinearMediaShowcase,
  computeSacredTimes,
  computeSolarProgress,
  DEFAULT_SHOWCASE_CONFIG,
  detectEidDay,
  isRamadanDay,
  formatCompassDirection,
  formatCountdown,
  getNextPrayer,
  prayerTimeline,
  rollFajrToTomorrow,
  getUpcomingEidCountdown,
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
import { getWeatherLottieIcon, type Lottie3DIconName } from "@/lib/lottie-icons";
import { KioskControls, KioskFooter } from "@/components/display/kiosk-chrome";
import { BoardName, Digits, MihrabArch, PendingLabel, SkyArc, TimeText } from "@/components/display/kiosk-primitives";
import { AdhkarPreview } from "@/components/display/adhkar-overlay";
import { RowsOverlay } from "@/components/display/rows-overlay";
import {
  AdhanCallingOverlay,
  FlashBroadcastOverlay,
  IqamahOverlay,
  JumuaOverlay,
  phaseScreen,
  PrayerDarkOverlay,
  SilenceOverlay,
} from "@/components/display/kiosk-overlays";
import { TaraweehOverlay } from "@/components/display/taraweeh-overlay";
import {
  fmtTime,
  PRAYER_CFG,
  SPIRITUAL_WISDOM,
  THEME_CYCLE_ORDER,
  THEME_PALETTES,
  timeLabel,
  u,
  ut,
  WALLPAPER_BG,
  type PrayerEntry,
} from "@/components/display/kiosk-theme";
import { playSanctuaryChime } from "@/lib/sanctuary-chime";
import { useMosqueStream } from "@/lib/live-stream";
import { recentlyForced, restartWhenFree, useScreenState } from "@/lib/offline";
import { useWeather } from "@/lib/use-weather";
import { useLiveWidget } from "@/lib/use-live-widget";
import { comingFriday, formatDayKey, iqamahNotices, wallTime, type ScheduleDay } from "@/lib/schedule-utils";
import { fridayDhuhr, jumuahTimes, screenPhase } from "@/lib/jumuah";
import { readTaraweeh, taraweehPlan, taraweehSample, taraweehTonight } from "@/lib/taraweeh";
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
        dhikrMeaning?: boolean;
        announcementShowcase?: AnnouncementShowcaseConfig;
      };
      eid?: EidConfigShape;
    };
  };
  scheduleMeta?: { source?: string | null; method?: string | null };
  today: PrayerDay | null;
  tomorrow: PrayerDay | null;
  days?: ScheduleDay[];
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

// ── Constants & Themes ──────────────────────────────────────────────────────────
const PRAYER_ICON: Partial<Record<string, Lottie3DIconName>> = {
  fajr: "crescent",
  dhuhr: "sun",
  asr: "sun",
  maghrib: "sun",
  isha: "crescent",
};

/** Shown while the mosque has no messages of its own. */
const DEFAULT_MESSAGES = [
  "Indeed, prayer has been decreed upon the believers a decree of specified times. — Surah An-Nisa 4:103",
  "Please keep mobile phones silenced inside the prayer hall.",
];

// ── Utility Functions ───────────────────────────────────────────────────────────
function validTime(t: string | undefined): string | undefined {
  if (!t?.trim()) return undefined;
  return timeToSeconds(t) > 0 ? t : undefined;
}

function getWeatherLabel(code: number | null): string {
  if (code === null) return "";
  if (code === 0) return "Clear";
  if (code === 1) return "Mostly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code <= 48) return "Misty";
  if (code <= 55) return "Drizzle";
  if (code <= 65) return "Rain";
  if (code <= 75) return "Snow";
  if (code <= 82) return "Showers";
  return "Storm";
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

const SLIDE_ICONS = {
  announcement: "megaphone",
  friday: "mosque",
  events: "calendar",
} as const satisfies Record<string, Lottie3DIconName>;

function subscribeSecond(cb: () => void) {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
}
const getClientSec = () => Math.floor(Date.now() / 1000);
const getServerSec = () => 0;

// ── Main Flagship 4K Informative Smart Mosque Kiosk ─────────────────────────────
export function DisplayClient({ mosque, widget: initial }: Props) {
  const epochSec = useSyncExternalStore(subscribeSecond, getClientSec, getServerSec);
  const { widget, now, dateKey, timezone: mosqueTz, offline, offlineNote, pending, refresh } = useLiveWidget(
    mosque,
    initial,
    epochSec,
    { pollMs: null, kiosk: true }
  );
  const displayUrl = epochSec > 0 ? window.location.href : "";
  const simParam =
    epochSec > 0 ? new URLSearchParams(window.location.search).get("simulate") : null;
  const simAnnId =
    epochSec > 0 ? new URLSearchParams(window.location.search).get("annId") : null;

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
    const next = await refresh();
    if (!next || !pendingFlashRef.current) return;
    pendingFlashRef.current = false;
    if ((next.flashMessages ?? []).length > 0) triggerFlashWindow();
  }, [refresh, triggerFlashWindow]);

  useEffect(() => {
    refreshRef.current = refreshWidget;
  }, [refreshWidget]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  // Live updates and messages from the admin panel
  useMosqueStream(mosque.id, {
    onReconnect: refreshWidget,
    onMessage: ({ type, message, announcementId }) => {
      if (type === "flash-now" && message) triggerFlashWindow(message);
      if (type === "play-announcement") {
        setForcedAnn({ announcementId, startedAtEpoch: Math.floor(Date.now() / 1000), durationSec: 25 });
      }
      if (type === "config-updated") pendingFlashRef.current = true;
      if (type === "refresh") restartWhenFree();
      if (type !== "connected") void refreshWidget();
    },
  });

  useEffect(() => {
    const id = setInterval(() => refreshRef.current(), 30_000);
    return () => clearInterval(id);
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

  const weatherData = useWeather({ latitude: lat, longitude: lng }, tempUnit, epochSec);

  // ── Apply ALL Configuration Sections ──────────────────────────────────────────
  const cfg = widget?.mosque.config;
  const offsets = cfg?.offsets ?? {};
  const athanCfg = cfg?.athan ?? {};
  const iqamaCfg = cfg?.iqama ?? {};
  const jumuaCfg = cfg?.jumua;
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
  const is24h = cfg?.regional?.timeFormat === "24";
  const hijriAdjustDays = cfg?.regional?.hijriAdjust ?? 0;

  const msgs = widget?.flashMessages ?? [];
  const announcements = widget?.announcements ?? [];
  const upcomingEvents = widget?.upcomingEvents ?? [];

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
        };
      })
    : [];

  const displayState: KioskPhaseResult<PrayerEntry> =
    now && prayers.length ? screenPhase(now, prayers, cfg) : { mode: "NORMAL" };

  useScreenState({
    busy: displayState.mode !== "NORMAL" || showFlash || recentlyForced(forcedAnn, epochSec) || Boolean(simParam),
    soundOn: soundEnabled,
  });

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
        ["PRAYER_DARK", "POST_PRAYER_DHIKR", "TARAWEEH"].includes(prevMode.current)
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

  const friday = dateKey && jumuaCfg?.enabled !== false ? comingFriday(jumuaCfg, dateKey) : null;

  type HubSlide =
    | { kind: "announcement"; item: WidgetAnnouncement }
    | { kind: "friday"; item: NonNullable<typeof friday> }
    | { kind: "events"; items: WidgetEvent[] }
    | { kind: "wisdom"; item: (typeof SPIRITUAL_WISDOM)[number] };

  const hubSlides: HubSlide[] = [
    ...(friday ? [{ kind: "friday" as const, item: friday }] : []),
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
    widget?.tomorrowFajrRule
  );
  const nextData = shownPrayers.find((p) => p.key === nextPray?.key);
  const countdown = nextPray ? formatCountdown(nextPray.secondsUntil) : "00:00:00";
  const progressPct = now ? computeBetweenPrayerProgress(now, prayers) : 0;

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

  const effectiveJumuaTimes = jumuahTimes(
    jumuaCfg,
    fridayDhuhr(widget?.days, dateKey, offsets.dhuhr) ?? today?.dhuhr
  );

  // Configured Eid prayer slots
  const eidTimes = [validTime(eidCfg.time1), validTime(eidCfg.time2), validTime(eidCfg.time3)].filter(
    (v): v is string => Boolean(v)
  );
  const upcomingEid = now ? getUpcomingEidCountdown(now, hijriAdjustDays) : null;

  const isRamadan = simParam === "ramadan" || Boolean(now && isRamadanDay(now, hijriAdjustDays));
  const isIftarNext = isRamadan && nextPray?.key === "maghrib";
  const taraweehTime =
    simParam === "ramadan" && cfg && readTaraweeh(eidCfg).enabled
      ? taraweehPlan(prayers, cfg)?.time
      : now && taraweehTonight(now, prayers, cfg);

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
  const weatherLabel = getWeatherLabel(weatherData.code);
  const cityLabel =
    (widget?.mosque.city ?? mosque.city) ??
    mosqueTz?.split("/")[1]?.replace(/_/g, " ") ??
    "";
  const logoUrl = widget?.mosque.logoUrl ?? mosque.logoUrl;
  const paymentUrl = widget?.mosque.paymentUrl ?? mosque.paymentUrl;
  const associationName = widget?.mosque.associationName ?? mosque.associationName;

  const notices = dateKey
    ? iqamahNotices(iqamaCfg, dateKey, (t) => timeLabel(t, is24h), hijriAdjustDays)
    : [];
  const tickerItems = [...notices, ...msgs.map((m) => m.content)];
  const mobileSlug = mosque.slug ?? widget?.mosque.slug;
  const mobileUrl =
    epochSec > 0 && mobileSlug ? `${window.location.origin}/mosques/${mobileSlug}/mobile` : displayUrl;
  // Phones cannot open the page before the approval.
  const qrTargetUrl = paymentUrl?.trim() ? paymentUrl : pending ? null : mobileUrl;
  const qrLabel = paymentUrl?.trim() ? "Scan to donate" : undefined;
  const activeSlide = hubSlides[hubSlideIndex % Math.max(1, hubSlides.length)];

  // ── Live Admin Preview Simulator (`?simulate=...`) ────────────────────────────
  const samplePrayer: PrayerEntry = nextData ??
    prayers[1] ?? {
      key: "dhuhr",
      label: "Dhuhr",
      arabic: "الظهر",
      adhan: "12:15",
      iqamaTime: "12:30",
      iqamaTag: "+15m",
      hasIqamah: true,
    };

  if (simParam === "adhan") {
    return (
      <AdhanCallingOverlay
        prayer={samplePrayer}
        is24h={is24h}
        simulated
      />
    );
  }
  if (simParam === "iqamah" || simParam === "iqamah-last-minute") {
    const times = prayerTimeline(samplePrayer, { athanDurationMins: athanCfg.duration });
    const countdownSecs = (times && times.iqamah - times.adhanEnd) || 600;
    const secondsUntilIqamah =
      simParam === "iqamah" ? Math.max(60, countdownSecs - (epochSec % 300)) : 59 - (epochSec % 59);
    return (
      <IqamahOverlay
        state={{ mode: "IQAMAH_COUNTDOWN", prayer: samplePrayer, secondsUntilIqamah }}
        is24h={is24h}
        simulated
      />
    );
  }
  if (simParam === "rows") return <RowsOverlay simulated />;
  if (simParam === "silence") {
    return (
      <SilenceOverlay
        prayer={samplePrayer}
        simulated
      />
    );
  }
  if (simParam === "blackscreen") {
    return (
      <PrayerDarkOverlay
        prayer={samplePrayer}
        simulated
      />
    );
  }
  if (simParam === "dhikr") {
    return now && (
      <AdhkarPreview
        prayer={samplePrayer}
        now={epochSec}
        clock={wallTime(now)}
        meaning={contentCfg.dhikrMeaning !== false}
        is24h={is24h}
      />
    );
  }
  if (simParam === "jumua" || simParam === "jumua-during") {
    const speaker = friday?.entries[0];
    const time = effectiveJumuaTimes[(speaker?.session ?? 1) - 1] ?? "12:30";
    return (
      <JumuaOverlay
        jumuah={{ phase: simParam === "jumua" ? "before" : "during", time, clock: now ? wallTime(now) : time, speaker }}
        is24h={is24h}
        mosqueName={mosque.name}
        simulated
      />
    );
  }
  if (simParam === "taraweeh" || simParam === "taraweeh-during") {
    if (!now) return null;
    const phase = simParam === "taraweeh" ? "before" : "during";
    return <TaraweehOverlay moment={taraweehSample(phase, now, prayers, cfg)} is24h={is24h} simulated />;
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
        offline={offline}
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
  // Just before an adhan only a message sent by hand may cover the board.
  const boardIsFree =
    displayState.mode === "NORMAL" || (displayState.mode === "PRE_ADHAN" && Boolean(urgentMessage));
  if (showFlash && (urgentMessage || msgs.length > 0) && boardIsFree) {
    return (
      <FlashBroadcastOverlay
        message={urgentMessage ?? msgs[flashIndex]?.content ?? ""}
        total={urgentMessage ? 1 : msgs.length}
        current={urgentMessage ? 1 : flashIndex + 1}
      />
    );
  }
  const prayerScreen = phaseScreen(displayState, { is24h, alert: urgentMessage, mosqueName: mosque.name });
  if (prayerScreen) return prayerScreen;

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
        offline={offline}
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
        offline={offline}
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

  const slug = mosque.slug ?? widget?.mosque.slug;
  const nowSec = now ? now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() : -1;

  const cycleTheme = () => {
    const idx = THEME_CYCLE_ORDER.indexOf(activeThemeKey as (typeof THEME_CYCLE_ORDER)[number]);
    const next = THEME_CYCLE_ORDER[(idx + 1) % THEME_CYCLE_ORDER.length];
    setThemeOverride(next);
  };

  const lastTime = taraweehTime
    ? { label: "Tharaweeh", time: taraweehTime }
    : { label: "Last third", time: sacredTimes?.lastThirdNight ?? "" };
  const extraTimes: { label: string; time: string }[] =
    sacredTimes && today
      ? isRamadan || (typeof eidCfg.imsak === "number" && eidCfg.imsak > 0)
        ? [
            { label: "Imsak", time: sacredTimes.imsak },
            { label: "Sunrise", time: today.shuruq },
            isRamadan
              ? { label: "Iftar", time: today.maghrib }
              : { label: "Midnight", time: sacredTimes.islamicMidnight },
            lastTime,
          ]
        : [
            { label: "Sunrise", time: today.shuruq },
            { label: "Duha", time: sacredTimes.ishraq },
            { label: "Midnight", time: sacredTimes.islamicMidnight },
            lastTime,
          ]
      : [];
  const specialTimes =
    eidTimes.length > 0
      ? {
          label: upcomingEid ? `${upcomingEid.label} in ${upcomingEid.daysUntil} days` : "Eid prayer",
          times: eidTimes,
        }
      : jumuaCfg?.enabled !== false && effectiveJumuaTimes.length > 0
        ? { label: now?.getDay() === 5 ? "Jumu'ah today" : "Jumu'ah", times: effectiveJumuaTimes }
        : null;
  const fact = { fontSize: ut(1.25), color: palette.textSecondary };
  const hairline = `1px solid ${palette.border}`;

  return (
    <div
      style={containerStyle}
      className={`kiosk-root kiosk-enter relative flex min-h-full w-full select-none flex-col overflow-y-auto h-full tv:overflow-hidden ${
        cursorHidden ? "cursor-none" : ""
      }`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          palette.isLight ? "geometric-pattern opacity-50" : "geometric-pattern-dark opacity-60"
        }`}
      />

      {showShortcutsHelp && (
        <div
          onClick={closeShortcutsHelp}
          className="fixed inset-0 z-[270] flex items-center justify-center bg-black/70 p-6"
        >
          <div
            role="dialog"
            aria-label="Remote and keyboard shortcuts"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[#0a1f17] p-7 text-[#f7f4ec] shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold">Remote and keyboard</h2>
              <button type="button" onClick={closeShortcutsHelp} className="cursor-pointer rounded-lg px-3 py-2 text-sm text-white/75 hover:text-white">
                Close
              </button>
            </div>
            <dl className="divide-y divide-white/10">
              {[
                ["F", "Full screen on or off"],
                ["T", "Next colour theme"],
                ["M", "Chime on or off"],
                ["Esc", "Dismiss the current notice"],
                ["H", "Show or hide this guide"],
              ].map(([k, d]) => (
                <div key={k} className="flex items-center justify-between py-3 text-base">
                  <dd className="order-1">{d}</dd>
                  <dt className="order-2 min-w-11 rounded-lg bg-white/10 px-3 py-1 text-center font-semibold text-amber-200">
                    {k}
                  </dt>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
      {simParam === "ramadan" && (
        <div className="absolute left-1/2 top-5 z-[210] -translate-x-1/2 rounded-full bg-amber-300 px-5 py-2 text-sm font-semibold text-black">
          Preview: Ramadan
        </div>
      )}

      <KioskControls
        hidden={cursorHidden}
        items={[
          { label: `Change theme, now ${palette.label}`, icon: <Palette />, onClick: cycleTheme },
          {
            label: soundEnabled ? "Turn chime off" : "Turn chime on",
            icon: soundEnabled ? <Volume2 /> : <VolumeX />,
            onClick: () => setSoundEnabled((v) => !v),
          },
          ...(slug
            ? [
                { label: "Eid display", icon: <Sparkles />, href: `/mosques/${slug}/eid` },
                { label: "Portrait display", icon: <Smartphone />, href: `/mosques/${slug}/portrait` },
                { label: "Classic display", icon: <LayoutGrid />, href: `/mosques/${slug}/classic` },
              ]
            : []),
          {
            label: isFullscreen ? "Exit full screen" : "Full screen",
            icon: isFullscreen ? <Minimize2 /> : <Maximize2 />,
            onClick: toggleFullscreen,
          },
        ]}
      />

      <header
        className="relative z-10 flex shrink-0 flex-wrap items-center justify-between tv:flex-nowrap"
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
            <BoardName>{mosque.name}</BoardName>
            {pending ? (
              <PendingLabel />
            ) : (
              (showCityName || associationName) && (
                <p className="truncate" style={fact}>
                  {[showCityName && cityLabel, associationName].filter(Boolean).join(", ")}
                </p>
              )
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center" style={{ gap: u(2.4) }}>
          <div className="tv:text-right">
            <p className="font-medium leading-tight" style={{ fontSize: ut(1.6) }}>
              {gregDate}
            </p>
            {showHijriDate && hijriEn && (
              <p style={{ ...fact, color: palette.gold }}>
                {hijriEn} <span className="font-arabic">{hijriAr}</span>
                {isRamadan && ", Ramadan Mubarak"}
              </p>
            )}
          </div>
          {showTemperature && weatherData.temp !== null && (
            <div className="flex items-center" style={{ gap: u(0.6) }}>
              <Lottie3DIcon name={getWeatherLottieIcon(weatherData.code, weatherData.isDay)} play="still" size={u(4.2)} />
              <div>
                <p className="font-semibold leading-tight" style={{ fontSize: ut(1.8) }}>
                  {weatherData.temp}°{tempUnit}
                </p>
                <p style={fact}>{weatherLabel}</p>
              </div>
            </div>
          )}
        </div>
      </header>

      <main
        className="relative z-10 grid flex-[1_0_auto] grid-cols-1 tv:min-h-0 tv:flex-1 tv:grid-cols-[1fr_calc(var(--u)*36)] tv:grid-rows-[minmax(0,1fr)]"
        style={{ padding: `${u(0.5)} ${u(2.4)} ${u(1)}`, gap: u(2.2) }}
      >
        <section aria-label="Current time" className="order-2 flex min-h-0 min-w-0 flex-col justify-between tv:order-1" style={{ gap: u(0.9) }}>
          <div className="flex flex-1 items-center justify-center tv:justify-start">
            <div className="flex items-end font-semibold" style={{ gap: u(1) }}>
              <div style={{ fontSize: u(15.4), lineHeight: 0.84, marginLeft: "-0.04em" }}>
                <Digits>{clockHM}</Digits>
              </div>
              <div className="flex flex-col" style={{ gap: u(0.8), color: palette.textSecondary }}>
                {ampm && <span className="font-medium leading-none" style={{ fontSize: u(2.6) }}>{ampm}</span>}
                <span className="font-medium" style={{ fontSize: u(4), lineHeight: 0.84 }}>
                  <Digits>{secs}</Digits>
                </span>
              </div>
            </div>
          </div>

          {solarArc && today && (
            <SkyArc
              isDaytime={solarArc.isDaytime}
              progress={solarArc.arcProgress}
              palette={palette}
              start={
                <>
                  {solarArc.isDaytime ? "Sunrise" : "Sunset"}{" "}
                  <TimeText time={solarArc.isDaytime ? today.shuruq : today.maghrib} is24h={is24h} />
                </>
              }
              end={
                <>
                  {solarArc.isDaytime ? "Sunset" : "Sunrise"}{" "}
                  <TimeText time={solarArc.isDaytime ? today.maghrib : today.shuruq} is24h={is24h} />
                </>
              }
            />
          )}

          <div className="grid grid-cols-1 items-center tv:grid-cols-[auto_1fr]" style={{ gap: u(2.4), borderTop: hairline, paddingTop: u(0.9) }}>
            <dl className="grid grid-cols-2" style={{ columnGap: u(2), rowGap: u(0.35), lineHeight: 1.3 }}>
              {extraTimes.map((item) => (
                <div key={item.label} className="flex items-baseline justify-between" style={{ gap: u(1.2) }}>
                  <dt style={fact}>{item.label}</dt>
                  <dd className="font-semibold" style={{ fontSize: ut(1.5) }}>
                    <TimeText time={item.time} is24h={is24h} />
                  </dd>
                </div>
              ))}
              {specialTimes && (
                <div className="col-span-2 flex flex-wrap items-baseline justify-between" style={{ gap: `0 ${u(1.2)}` }}>
                  <dt style={{ ...fact, color: palette.green }}>{specialTimes.label}</dt>
                  <dd className="flex font-semibold" style={{ fontSize: ut(1.5), gap: u(1.2) }}>
                    {specialTimes.times.map((t) => (
                      <TimeText key={t} time={t} is24h={is24h} />
                    ))}
                  </dd>
                </div>
              )}
            </dl>

            {activeSlide && (
              <div
                key={hubSlideIndex}
                className="kiosk-slide-fade flex min-w-0 items-center"
                style={{ gap: u(1.2), minHeight: u(6) }}
              >
                {activeSlide.kind === "announcement" && activeSlide.item.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeSlide.item.imageUrl}
                    alt=""
                    className="shrink-0 rounded-xl object-cover"
                    style={{ width: u(8.4), height: u(6) }}
                  />
                ) : (
                  activeSlide.kind !== "wisdom" && (
                    <Lottie3DIcon name={SLIDE_ICONS[activeSlide.kind]} play="still" size={u(5.4)} />
                  )
                )}
                <div className="min-w-0 flex-1">
                  {activeSlide.kind === "announcement" && (
                    <>
                      <p className="line-clamp-2 font-semibold" style={{ fontSize: ut(1.4), lineHeight: 1.25 }}>{activeSlide.item.title}</p>
                      <p className="line-clamp-2" style={{ ...fact, lineHeight: 1.4 }}>
                        {activeSlide.item.content || activeSlide.item.subtitle}
                      </p>
                    </>
                  )}
                  {activeSlide.kind === "friday" && (
                    <>
                      <p style={{ ...fact, color: palette.green }}>
                        {activeSlide.item.date === dateKey
                          ? "Jumu'ah today"
                          : `Jumu'ah, ${formatDayKey(activeSlide.item.date)}`}
                      </p>
                      {activeSlide.item.entries.map((e) => (
                        <p key={e.session} className="truncate" style={{ fontSize: ut(1.4), lineHeight: 1.45 }}>
                          {activeSlide.item.entries.length > 1 && (
                            <span style={{ color: palette.gold }}>
                              {effectiveJumuaTimes[e.session - 1]
                                ? timeLabel(effectiveJumuaTimes[e.session - 1], is24h)
                                : `${e.session}.`}{" "}
                            </span>
                          )}
                          <span className="font-semibold">{e.khateeb}</span>
                          {e.topic && activeSlide.item.entries.length > 1 && (
                            <span style={{ color: palette.textSecondary }}>, {e.topic}</span>
                          )}
                        </p>
                      ))}
                      {activeSlide.item.entries.length === 1 && activeSlide.item.entries[0].topic && (
                        <p className="line-clamp-2" style={{ ...fact, lineHeight: 1.35 }}>
                          {activeSlide.item.entries[0].topic}
                        </p>
                      )}
                    </>
                  )}
                  {activeSlide.kind === "events" &&
                    activeSlide.items.slice(0, 3).map((ev) => (
                      <p key={ev.id} className="truncate" style={{ fontSize: ut(1.3), lineHeight: 1.5 }}>
                        <span style={{ color: palette.gold }}>
                          {new Date(ev.startsAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                        </span>{" "}
                        <span className="font-semibold">{ev.title}</span>
                        {ev.location && <span style={{ color: palette.textSecondary }}>, {ev.location}</span>}
                      </p>
                    ))}
                  {activeSlide.kind === "wisdom" && (
                    // Never cut off: a verse or hadith is shown whole, so it gets the icon's room too.
                    <>
                      <p className="font-arabic font-bold" style={{ fontSize: ut(1.35), color: palette.gold, lineHeight: 1.7 }}>
                        {activeSlide.item.arabic}
                      </p>
                      <p style={{ ...fact, lineHeight: 1.35 }}>
                        {activeSlide.item.english} <span className="whitespace-nowrap">{activeSlide.item.source}</span>
                      </p>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        <MihrabArch
          palette={palette}
          className="order-1 mx-auto tv:order-2"
          style={{ width: `min(100%, ${u(36)})`, minWidth: `min(100%, ${u(36)})`, minHeight: u(27.8) }}
        >
          <section
            aria-label="Next prayer"
            className="flex h-full flex-col items-center justify-center text-center"
            style={{ padding: `${u(2.6)} ${u(1.6)} ${u(0.4)}` }}
          >
            <Lottie3DIcon
              name={isPreAdhan ? "adhan" : isIftarNext ? "star" : (nextPray && PRAYER_ICON[nextPray.key]) || "mosque"}
              size={u(4.8)}
            />
            <p style={{ ...fact, fontSize: ut(1.4), lineHeight: 1.35 }}>
              {isPreAdhan ? "Adhan is approaching" : isIftarNext ? "Iftar at Maghrib" : nextPray?.isTomorrow ? "Next prayer, tomorrow" : "Next prayer"}
            </p>
            <p className="flex items-center font-semibold" style={{ fontSize: u(4), lineHeight: 1.25, gap: u(1.2) }}>
              <span>{nextPray?.label ?? "No timetable"}</span>
              <span className="font-arabic font-bold" style={{ color: palette.gold }}>{nextData?.arabic}</span>
            </p>

            <div className="flex items-start justify-center" style={{ gap: u(2.2), marginTop: u(0.6) }}>
              <div>
                <p className="font-medium" style={{ fontSize: ut(1.3), color: palette.gold }}>Adhan</p>
                <TimeText time={nextData?.adhan} is24h={is24h} className="font-semibold" style={{ fontSize: u(4.2), lineHeight: 1.1 }} />
              </div>
              {iqamaEnabled && nextData?.hasIqamah && (
                <div>
                  <p className="font-medium" style={{ fontSize: ut(1.3), color: palette.green }}>Iqamah</p>
                  <TimeText time={nextData.iqamaTime} is24h={is24h} className="font-semibold" style={{ fontSize: u(4.2), lineHeight: 1.1 }} />
                </div>
              )}
            </div>

            {nextPray && (
              <div className="w-full" style={{ marginTop: u(0.9), padding: `0 ${u(2.2)}` }}>
                <div className="overflow-hidden rounded-full" style={{ height: 3, background: `${palette.gold}33` }}>
                  <div
                    className="h-full origin-left transition-transform duration-1000 ease-linear"
                    style={{ background: palette.gold, transform: `scaleX(${progressPct / 100})` }}
                  />
                </div>
                <p className="flex items-baseline justify-center" style={{ gap: u(1), marginTop: u(0.7) }}>
                  <span style={{ ...fact, fontSize: ut(1.4) }}>{isIftarNext ? "Iftar in" : "Adhan in"}</span>
                  <span className="font-semibold leading-none" style={{ fontSize: u(4.2), color: palette.gold }}>
                    <Digits>{countdown}</Digits>
                  </span>
                </p>
              </div>
            )}
          </section>
        </MihrabArch>
      </main>

      {showPrayerBar && shownPrayers.length > 0 && (
        <section
          aria-label="Today's prayer times"
          className="relative z-10 grid shrink-0 grid-cols-1 overflow-hidden tv:grid-cols-[auto_repeat(5,minmax(0,1fr))]"
          style={{
            margin: `0 ${u(2.4)} ${u(0.9)}`,
            border: hairline,
            borderRadius: u(1.4),
            background: palette.cardBg,
          }}
        >
          {/* On a wide screen these words stand once, at the side, and leave the width to the times. */}
          <div aria-hidden="true" className="hidden font-medium tv:block" style={{ padding: `${u(0.6)} ${u(0.8)} ${u(0.6)} ${u(1.2)}` }}>
            <p className="prayer-names" />
            <p className="prayer-time"><span style={{ fontSize: "0.4em", color: palette.gold }}>Adhan</span></p>
            {iqamaEnabled && (
              <p className="prayer-time"><span style={{ fontSize: "0.4em", color: palette.green }}>Iqamah</span></p>
            )}
          </div>
          {shownPrayers.map((p) => {
            const isNext = nextPray?.key === p.key;
            const prayerSec = timeToSeconds(p.adhan);
            const hasPassed = nowSec >= 0 && prayerSec >= 0 && prayerSec < nowSec && !isNext;
            return (
              <div
                key={p.key}
                aria-current={isNext ? "true" : undefined}
                className="flex items-center justify-between tv:block tv:border-l"
                style={{
                  padding: `${u(0.6)} ${u(0.8)}`,
                  borderColor: palette.border,
                  background: isNext ? palette.gold : undefined,
                  color: isNext ? (palette.isLight ? "#ffffff" : "#17130a") : palette.textPrimary,
                }}
              >
                <p className="prayer-names flex items-baseline justify-between" style={{ gap: u(0.7), opacity: hasPassed ? 0.8 : 1 }}>
                  <span className="font-semibold">{p.label}</span>
                  <span className="font-arabic font-bold" style={{ fontSize: "0.86em" }}>{p.arabic}</span>
                </p>
                <p className="prayer-time" style={{ opacity: hasPassed ? 0.8 : 1 }}>
                  <TimeText time={p.adhan} is24h={is24h} className="font-semibold" />
                </p>
                {iqamaEnabled && p.hasIqamah && (
                  <p className="prayer-time prayer-iqamah" style={{ color: isNext ? undefined : palette.green, opacity: hasPassed ? 0.85 : 1 }}>
                    <span className="text-xs font-medium tv:sr-only">Iqamah </span>
                    <TimeText time={p.iqamaTime} is24h={is24h} className="font-semibold" />
                  </p>
                )}
              </div>
            );
          })}
        </section>
      )}

      {showFooter && (
        <KioskFooter
          palette={palette}
          qrUrl={qrTargetUrl}
          qrLabel={qrLabel}
          messages={tickerItems.length > 0 ? tickerItems : DEFAULT_MESSAGES}
          end={offlineNote ?? `Qibla ${qiblaDeg}° ${qiblaDir}`}
        />
      )}
    </div>
  );
}
