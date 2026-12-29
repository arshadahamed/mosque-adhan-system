"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import {
  Accessibility,
  ArrowLeft,
  ArrowUpRight,
  Bell,
  BellRing,
  Calendar,
  Car,
  CheckCircle2,
  Compass,
  Download,
  Droplets,
  ExternalLink,
  Film,
  Globe,
  HeartHandshake,
  MapPin,
  Megaphone,
  Moon,
  Navigation,
  Phone,
  Printer,
  Sparkles,
  Star,
  Sun,
  Sunrise,
  Tv,
  User,
  Users,
  WifiOff,
} from "lucide-react";
import {
  applyAdhanOffset,
  applyHijriAdjust,
  calculateQiblaBearing,
  computeSacredTimes,
  formatCompassDirection,
  formatCountdown,
  getNextPrayer,
  rollFajrToTomorrow,
  getUpcomingEidCountdown,
  parseYouTubeEmbedUrl,
  resolveIqamahDetail,
  resolveSafeMediaUrl,
  timeToSeconds,
  type MediaAnnouncementItem,
  type NextPrayer,
  type PhaseSettings,
  type RawIqamahValue,
  type SavedTaraweeh,
} from "@/lib/display-utils";
import { taraweehTonight } from "@/lib/taraweeh";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { getWeatherLottieIcon } from "@/lib/lottie-icons";
import { playSanctuaryChime, useSavedMosques } from "@/lib/sanctuary-chime";
import { useLiveWidget } from "@/lib/use-live-widget";
import {
  comingFriday,
  formatDayKey,
  iqamahNotices,
} from "@/lib/schedule-utils";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

interface MonthScheduleRow {
  day: number;
  fajr: string;
  shuruq: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

interface PrayerDay {
  fajr: string;
  shuruq: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

interface MobileEvent {
  id: string;
  title: string;
  description?: string | null;
  category?: string | null;
  startsAt: string;
  endsAt?: string | null;
  location?: string | null;
  imageUrl?: string | null;
}

interface MobileMosque {
  id: string;
  slug: string;
  name: string;
  address?: string | null;
  zipcode?: string | null;
  city?: string | null;
  countryCode?: string | null;
  latitude: number;
  longitude: number;
  timezone?: string;
  status?: string;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  logoUrl?: string | null;
  paymentUrl?: string | null;
  associationName?: string | null;
  capacityMen?: number | null;
  capacityWomen?: number | null;
  facilities?: Record<string, boolean> | null;
}

interface MobileWidget {
  mosque: MobileMosque & {
    config?: {
      regional?: { timeFormat?: string; tempUnit?: string; hijriAdjust?: number };
      offsets?: Record<string, number | undefined>;
      iqama?: Record<string, RawIqamahValue | string | number | boolean | undefined> & {
        enabled?: boolean;
        displaySecs?: number;
      };
      jumua?: { time1?: string; time2?: string; time3?: string; times?: string[]; enabled?: boolean };
      eid?: {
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
      } & SavedTaraweeh;
      athan?: PhaseSettings["athan"];
      durations?: PhaseSettings["durations"];
    };
  };
  today: PrayerDay | null;
  tomorrow: PrayerDay | null;
  announcements?: MediaAnnouncementItem[];
  mobileAnnouncements?: MediaAnnouncementItem[];
  upcomingEvents?: MobileEvent[];
  flashMessages?: { content: string }[];
}

interface Props {
  mosque: MobileMosque;
  widget: MobileWidget | null;
}

const API = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";

const PRAYER_META = [
  { key: "fajr", label: "Fajr", arabic: "الفجر", isNight: true },
  { key: "shuruq", label: "Shuruq", arabic: "الشروق", isNight: false, isSunrise: true },
  { key: "dhuhr", label: "Dhuhr", arabic: "الظهر", isNight: false },
  { key: "asr", label: "Asr", arabic: "العصر", isNight: false },
  { key: "maghrib", label: "Maghrib", arabic: "المغرب", isNight: false },
  { key: "isha", label: "Isha", arabic: "العشاء", isNight: true },
] as const;

function subscribeSecond(cb: () => void) {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
}
const getClientSec = () => Math.floor(Date.now() / 1000);
const getServerSec = () => 0;

function fmtTime(time: string | undefined, is24h: boolean): string {
  if (!time?.includes(":")) return "--:--";
  const [h, m] = time.split(":").map(Number);
  if (isNaN(h) || isNaN(m)) return "--:--";
  if (is24h) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

export function WorshipperMobileClient({ mosque, widget: initial }: Props) {
  const [weather, setWeather] = useState<{ temp: number | null; code: number | null; isDay: boolean }>({
    temp: null,
    code: null,
    isDay: true,
  });
  const [scheduleView, setScheduleView] = useState<"today" | "month">("today");
  const [ramadanImsakiyah, setRamadanImsakiyah] = useState(false);
  const [pickedMonth, setPickedMonth] = useState<string | null>(null);
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const firedAlertsRef = useRef<Set<string>>(new Set());
  const { accessToken } = useAuthStore();
  const queryClient = useQueryClient();
  const { isSaved, toggleSaved } = useSavedMosques();

  const { data: serverFavorites } = useQuery({
    queryKey: ["user-favorites"],
    queryFn: async () => {
      const res = await api.get("/favorites");
      return res.data.data as Array<{ mosqueId: string }>;
    },
    enabled: !!accessToken,
    staleTime: 60_000,
  });

  const serverPinned = Boolean(serverFavorites?.some((f) => f.mosqueId === mosque.id));
  const pinned = accessToken ? serverPinned || isSaved(mosque.slug) : isSaved(mosque.slug);

  const favSyncMutation = useMutation({
    mutationFn: async (shouldSave: boolean) => {
      if (shouldSave) {
        await api.post(`/mosques/${mosque.id}/subscribe`);
      } else {
        await api.delete(`/favorites/${mosque.id}`);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-favorites"] });
      queryClient.invalidateQueries({ queryKey: ["user-notifications"] });
    },
  });

  const handleToggleSave = () => {
    const nextState = !pinned;
    if (isSaved(mosque.slug) !== nextState) {
      toggleSaved(mosque.slug);
    }
    if (accessToken) {
      favSyncMutation.mutate(nextState);
    }
  };

  const handleToggleAlerts = async () => {
    if (alertsEnabled) {
      setAlertsEnabled(false);
      return;
    }
    if (typeof window !== "undefined" && "Notification" in window) {
      if (Notification.permission === "default") {
        try {
          await Notification.requestPermission();
        } catch {
          // ignore
        }
      }
    }
    setAlertsEnabled(true);
    playSanctuaryChime("Gentle Chime");
  };

  const epochSec = useSyncExternalStore(subscribeSecond, getClientSec, getServerSec);
  const { widget, now, dateKey, timezone: tz, offline, refresh } = useLiveWidget(mosque, initial, epochSec);

  const cfg = widget?.mosque.config;
  const tempUnit = cfg?.regional?.tempUnit === "F" ? "F" : "C";
  const is24h = cfg?.regional?.timeFormat === "24";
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
    const source = new EventSource(`${API}/mosques/${mosque.id}/stream`);
    source.onmessage = (e) => {
      try {
        const payload = JSON.parse(e.data) as { type?: string };
        if (payload.type === "config-updated" || payload.type === "refresh") refresh();
      } catch {
        // ignore
      }
    };
    return () => source.close();
  }, [mosque.id, refresh]);

  const offsets = cfg?.offsets ?? {};

  // This month and the eleven after it, so next year is reachable in December.
  const monthOptions = Array.from({ length: 12 }, (_, i) => {
    const base = now ?? new Date();
    const d = new Date(base.getFullYear(), base.getMonth() + i, 1);
    return { value: `${d.getFullYear()}-${d.getMonth() + 1}`, year: d.getFullYear(), month: d.getMonth() + 1 };
  });
  const { year: selectedYear, month: selectedMonth, value: monthValue } =
    monthOptions.find((o) => o.value === pickedMonth) ?? monthOptions[0];

  const { data: monthSchedule, isLoading: loadingMonth } = useQuery({
    queryKey: ["public-month-schedule", mosque.id, selectedYear, selectedMonth],
    queryFn: async () => {
      const r = await fetch(
        `${API}/mosques/${mosque.id}/prayer-times/${selectedYear}/${selectedMonth}?estimate=1`
      );
      if (!r.ok) return { days: [] as MonthScheduleRow[], estimated: false };
      const j = await r.json();
      return {
        days: (j.data?.days ?? []) as MonthScheduleRow[],
        estimated: Boolean(j.data?.estimated),
      };
    },
    enabled: scheduleView === "month",
  });
  const monthDays = monthSchedule?.days;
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

  const prayerRows = today
    ? PRAYER_META.map((pm) => {
        const adhan = today[pm.key];
        const isSunrise = "isSunrise" in pm && pm.isSunrise;
        const iq = isSunrise
          ? { iqamaTime: "", iqamaTag: "", hasIqamah: false }
          : resolveIqamahDetail(adhan, iqamaEnabled, iqamaCfg[pm.key] as RawIqamahValue);
        return { ...pm, adhan, ...iq };
      })
    : [];

  const fardRows = prayerRows.filter((p) => !("isSunrise" in p && p.isSunrise));
  const nextPray: NextPrayer | null =
    today && now
      ? getNextPrayer(
          fardRows.map((p) => ({ key: p.key, label: p.label, adhan: p.adhan })),
          now,
          tomorrowFajr ? { fajr: tomorrowFajr } : null
        )
      : null;
  const shownRows = rollFajrToTomorrow(
    prayerRows,
    nextPray,
    tomorrowFajr,
    iqamaEnabled,
    widget?.tomorrowFajrRule
  );
  const shownFardRows = shownRows.filter((p) => !("isSunrise" in p && p.isSunrise));
  const nextRow = shownFardRows.find((p) => p.key === nextPray?.key);
  const countdown = nextPray ? formatCountdown(nextPray.secondsUntil) : "00:00:00";
  const nowSec = now ? now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() : -1;

  // Browser Web Notification + Chime 10m before Adhan & when Adhan enters
  useEffect(() => {
    if (!alertsEnabled || !nextPray || !now) return;
    const dayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}-${nextPray.key}`;
    const secsLeft = nextPray.secondsUntil;

    const sendNotice = (title: string, body: string, chime: string) => {
      playSanctuaryChime(chime);
      if (
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        try {
          new Notification(title, { body });
        } catch {
          // ignore mobile service-worker-only browsers
        }
      }
    };

    if (secsLeft <= 600 && secsLeft >= 594 && !firedAlertsRef.current.has(`${dayKey}:10m`)) {
      firedAlertsRef.current.add(`${dayKey}:10m`);
      sendNotice(
        `10 Minutes Until ${nextPray.label} Adhan`,
        `${mosque.name} · Prepare for congregational prayer.`,
        "Gentle Chime"
      );
    } else if (secsLeft <= 3 && secsLeft >= 1 && !firedAlertsRef.current.has(`${dayKey}:now`)) {
      firedAlertsRef.current.add(`${dayKey}:now`);
      sendNotice(
        `${nextPray.label} Adhan Has Entered`,
        `${mosque.name}${nextRow?.hasIqamah ? ` · Iqamah at ${fmtTime(nextRow.iqamaTime, is24h)}` : ""}`,
        "Takbir"
      );
    }
  }, [alertsEnabled, nextPray, nextRow, now, mosque.name, is24h]);

  const sacred = today
    ? computeSacredTimes(today, tomorrowFajr, cfg?.eid?.imsak ?? 10)
    : null;

  const qiblaDeg = calculateQiblaBearing(lat, lng);
  const qiblaDir = formatCompassDirection(qiblaDeg);

  let clockStr = "--:--",
    gregDate = "",
    hijriEn = "",
    hijriAr = "";
  if (now) {
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    clockStr = is24h
      ? `${hh}:${mm}:${ss}`
      : `${fmtTime(`${hh}:${mm}`, false).replace(" ", `:${ss} `)}`;
    gregDate = now.toLocaleDateString("en-US", {
      weekday: "long",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const hNow = applyHijriAdjust(now, hijriAdjust);
    try {
      hijriEn = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(hNow);
      hijriAr = new Intl.DateTimeFormat("ar-u-ca-islamic-umalqura", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(hNow);
    } catch {
      // fallback
    }
  }

  const mInfo = widget?.mosque ?? mosque;
  const paymentUrl = mInfo.paymentUrl;
  const phone = mInfo.phone;
  const website = mInfo.website;
  const addressLine = [mInfo.address, mInfo.city, mInfo.countryCode].filter(Boolean).join(", ");
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

  const jumuaTimes = [
    ...(cfg?.jumua?.times ?? []),
    cfg?.jumua?.time1,
    cfg?.jumua?.time2,
    cfg?.jumua?.time3,
  ].filter((v, idx, arr): v is string => Boolean(v?.trim()) && arr.indexOf(v) === idx);

  const friday = dateKey ? comingFriday(cfg?.jumua, dateKey) : null;
  const jumuaSessions = Array.from(
    { length: Math.max(jumuaTimes.length, ...(friday?.entries.map((e) => e.session) ?? [])) },
    (_, i) => ({ time: jumuaTimes[i], speaker: friday?.entries.find((e) => e.session === i + 1) })
  ).filter((s) => s.time || s.speaker);
  const notices = dateKey ? iqamahNotices(cfg?.iqama, dateKey, (t) => fmtTime(t, is24h), hijriAdjust) : [];
  const calendarPath = `/mosques/${mosque.slug}/calendar.ics`;
  const calendarHost = epochSec > 0 ? window.location.host : "";

  const eidTimes = [cfg?.eid?.time1, cfg?.eid?.time2, cfg?.eid?.time3].filter(
    (v): v is string => Boolean(v?.trim())
  );
  const taraweehTime = now && taraweehTonight(now, fardRows, cfg);
  const upcomingEid = now ? getUpcomingEidCountdown(now, hijriAdjust) : null;

  const mobileNotices = widget?.mobileAnnouncements ?? widget?.announcements ?? [];
  const upcomingEvents = widget?.upcomingEvents ?? [];
  const fac = mInfo.facilities ?? {};
  const amenities = [
    (fac.wudu || fac.wuduFacilities) && { label: "Wudu Area", icon: Droplets },
    (fac.womenSpace || fac.womenSection) && { label: "Sisters Space", icon: Users },
    fac.parking && { label: "Parking", icon: Car },
    (fac.handicap || fac.wheelchairAccess) && { label: "Wheelchair Access", icon: Accessibility },
  ].filter(Boolean) as Array<{ label: string; icon: React.ElementType }>;

  return (
    <div className="relative min-h-screen overflow-hidden pb-16">
      <div
        className="absolute inset-0 geometric-pattern-subtle opacity-45 pointer-events-none"
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto max-w-3xl px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        {/* Top Navigation Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/mosques"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All Mosques
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleAlerts}
              title="Enable browser & audio notifications 10m before Adhan and at Adhan time"
              className={cn(
                "inline-flex items-center gap-1 rounded-xl border px-2.5 h-8 text-xs font-bold transition-colors cursor-pointer",
                alertsEnabled
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  : "border-border bg-surface text-muted-foreground hover:text-foreground"
              )}
            >
              {alertsEnabled ? (
                <BellRing className="h-3.5 w-3.5" />
              ) : (
                <Bell className="h-3.5 w-3.5" />
              )}
              {alertsEnabled ? "Alerts On" : "Adhan Alerts"}
            </button>
            <button
              type="button"
              onClick={handleToggleSave}
              disabled={favSyncMutation.isPending}
              title={
                accessToken
                  ? pinned
                    ? "Synced to your account favorites — click to remove"
                    : "Save to your account favorites & subscribe to sanctuary updates"
                  : "Save mosque on this device"
              }
              className={cn(
                "inline-flex items-center gap-1 rounded-xl border px-2.5 h-8 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60",
                pinned
                  ? "border-amber-500/40 bg-amber-500/15 text-[var(--islamic-gold)]"
                  : "border-border bg-surface text-muted-foreground hover:text-foreground"
              )}
            >
              <Star className={cn("h-3.5 w-3.5", pinned && "fill-current")} />
              {pinned ? (accessToken && serverPinned ? "Saved · Synced" : "Saved") : "Save"}
            </button>
            <Link
              href={`/mosques/${mosque.slug}/messages`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1 text-xs h-8")}
            >
              <Megaphone className="h-3 w-3 text-primary" /> Notices
            </Link>
            <Link
              href={`/mosques/${mosque.slug}/eid`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1 text-xs h-8")}
            >
              <Sparkles className="h-3 w-3 text-[var(--islamic-gold)]" /> Eid Board
            </Link>
            <Link
              href={`/mosques/${mosque.slug}`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1 text-xs h-8")}
            >
              <Tv className="h-3 w-3" /> 4K TV View <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        </div>

        {/* 1. Hero Mosque & Live Next Prayer Countdown Card */}
        <section className="sanctuary-card rounded-3xl p-5 sm:p-7 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {mInfo.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={mInfo.logoUrl}
                  alt={mInfo.name}
                  className="h-14 w-14 rounded-2xl object-contain bg-surface p-1.5 border border-border shrink-0"
                />
              ) : (
                <Lottie3DIcon name="mosque" size={56} />
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {offline && (
                    <span role="status" className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-[13px] font-semibold text-amber-800 dark:text-amber-300">
                      <WifiOff className="h-3.5 w-3.5" aria-hidden="true" /> Offline, showing saved times
                    </span>
                  )}
                  {tz && <span className="text-[11px] font-mono text-muted-foreground">{tz}</span>}
                </div>
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground mt-0.5">
                  {mInfo.name}
                </h1>
                {addressLine && (
                  <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                    <MapPin className="h-3 w-3 text-[var(--islamic-gold)] shrink-0" />
                    <span className="truncate">{addressLine}</span>
                  </p>
                )}
              </div>
            </div>

            {weather.temp !== null && (
              <div className="flex items-center gap-1.5 rounded-2xl border border-border bg-surface px-3 py-1.5 shrink-0">
                <Lottie3DIcon
                  name={getWeatherLottieIcon(weather.code, weather.isDay)}
                  size={34}
                  pedestal={false}
                />
                <span className="text-sm font-black text-foreground">
                  {weather.temp}°{tempUnit}
                </span>
              </div>
            )}
          </div>

          {/* Next Congregation Highlight Banner */}
          <div className="rounded-2xl bg-gradient-to-br from-[#06241a] via-[#093325] to-[#041710] text-[#f7f4ec] p-5 border border-amber-400/30 shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-400/40 px-3 py-0.5 text-[10px] font-black uppercase tracking-[0.2em] text-amber-300">
                  <Sparkles className="h-3 w-3" /> Next Congregation
                </span>
                <div className="flex items-baseline gap-3 mt-1.5">
                  <h2 className="text-3xl sm:text-4xl font-black tracking-wide uppercase">
                    {nextPray ? nextPray.label : "Schedule"}
                  </h2>
                  {nextRow?.arabic && (
                    <span className="font-arabic text-2xl sm:text-3xl font-bold text-amber-300">
                      {nextRow.arabic}
                    </span>
                  )}
                </div>
              </div>
              <Lottie3DIcon name={nextRow?.isNight ? "crescent" : "sun"} size={54} pedestal={false} />
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl bg-white/8 border border-white/12 p-2.5">
                <div className="text-[10px] font-black tracking-widest text-amber-300 uppercase">
                  Countdown
                </div>
                <div className="text-lg sm:text-2xl font-mono font-black text-rose-300 tabular-nums mt-0.5">
                  {countdown}
                </div>
              </div>
              <div className="rounded-xl bg-white/8 border border-white/12 p-2.5">
                <div className="text-[10px] font-black tracking-widest text-amber-300 uppercase">
                  Adhan
                </div>
                <div className="text-lg sm:text-2xl font-mono font-black text-white tabular-nums mt-0.5">
                  {fmtTime(nextRow?.adhan, is24h)}
                </div>
              </div>
              <div className="rounded-xl bg-white/8 border border-white/12 p-2.5">
                <div className="text-[10px] font-black tracking-widest text-emerald-300 uppercase">
                  Iqamah
                </div>
                <div className="text-lg sm:text-2xl font-mono font-black text-emerald-300 tabular-nums mt-0.5">
                  {nextRow?.hasIqamah ? fmtTime(nextRow.iqamaTime, is24h) : "—"}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/12 text-xs text-white/75">
              <span className="font-mono font-bold text-emerald-300">{clockStr}</span>
              <span>
                {gregDate}
                {hijriEn ? ` · ${hijriEn}` : ""}
                {hijriAr ? ` (${hijriAr})` : ""}
              </span>
            </div>
          </div>

          {notices.map((notice) => (
            <p
              key={notice}
              role="note"
              className="flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm text-foreground"
            >
              <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-[var(--islamic-gold)]" aria-hidden="true" />
              {notice}
            </p>
          ))}

          {/* 1-Tap Worshipper Action Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface py-2.5 px-3 text-xs font-bold text-foreground hover:border-primary/40 transition-colors"
            >
              <Navigation className="h-3.5 w-3.5 text-primary" /> Directions
            </a>
            {paymentUrl && (
              <a
                href={paymentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/12 py-2.5 px-3 text-xs font-bold text-[var(--islamic-gold)] hover:bg-amber-500/20 transition-colors"
              >
                <HeartHandshake className="h-3.5 w-3.5" /> Donate / Sadaqah
              </a>
            )}
            {phone && (
              <a
                href={`tel:${phone}`}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface py-2.5 px-3 text-xs font-bold text-foreground hover:border-primary/40 transition-colors"
              >
                <Phone className="h-3.5 w-3.5 text-primary" /> Call Mosque
              </a>
            )}
            {website && (
              <a
                href={website}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface py-2.5 px-3 text-xs font-bold text-foreground hover:border-primary/40 transition-colors"
              >
                <Globe className="h-3.5 w-3.5 text-primary" /> Website
              </a>
            )}
          </div>
        </section>

        <section className="sanctuary-card flex flex-wrap items-center gap-4 rounded-3xl p-5 print:hidden sm:p-6">
          <Lottie3DIcon name="calendar" play="hover" size={52} />
          <div className="min-w-0 flex-1 basis-56">
            <h2 className="text-base font-semibold text-foreground">Prayer times in your calendar</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Adds each adhan and iqamah, Jumu&apos;ah and mosque events. Changes arrive on their own.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={calendarHost ? `webcal://${calendarHost}${calendarPath}` : calendarPath}
              className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4 text-sm")}
            >
              iPhone or Outlook
            </a>
            <a
              href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(`webcal://${calendarHost}${calendarPath}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4 text-sm")}
            >
              Google Calendar
            </a>
          </div>
        </section>

        {/* 2. Today's & Monthly Full Adhan / Iqamah Timetable */}
        <section className="sanctuary-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-black text-foreground">Prayer Timetable</h2>
            <div className="inline-flex rounded-xl bg-surface p-1 border border-border print:hidden">
              <button
                type="button"
                onClick={() => setScheduleView("today")}
                className={cn(
                  "px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer",
                  scheduleView === "today"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setScheduleView("month")}
                className={cn(
                  "px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer",
                  scheduleView === "month"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Monthly Calendar
              </button>
            </div>
          </div>

          {scheduleView === "month" ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                <select
                  value={monthValue}
                  onChange={(e) => setPickedMonth(e.target.value)}
                  aria-label="Select month"
                  className="h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm font-semibold text-foreground"
                >
                  {monthOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {MONTH_NAMES[o.month - 1]} {o.year}
                    </option>
                  ))}
                </select>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRamadanImsakiyah((v) => !v)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-xl border px-3 h-9 text-xs font-bold transition-colors cursor-pointer",
                      ramadanImsakiyah
                        ? "border-amber-500/40 bg-amber-500/15 text-[var(--islamic-gold)]"
                        : "border-border bg-surface text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Moon className="h-3.5 w-3.5" />
                    {ramadanImsakiyah ? "Imsakiyah: On" : "Ramadan Imsakiyah"}
                  </button>
                  {!monthSchedule?.estimated && (
                    <a
                      href={`${API}/mosques/${mosque.id}/prayer-times/${selectedYear}/export?month=${selectedMonth}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-3 h-9 text-xs font-bold text-foreground hover:border-primary/40"
                    >
                      <Download className="h-3.5 w-3.5 text-primary" /> CSV
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-3 h-9 text-xs font-bold text-foreground hover:border-primary/40 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5 text-primary" /> Print
                  </button>
                </div>
              </div>

              {monthSchedule?.estimated && (
                <p role="note" className="rounded-xl bg-amber-500/12 px-4 py-3 text-sm text-foreground">
                  These are last year&apos;s times for the same dates. The mosque has not published its{" "}
                  {selectedYear} timetable yet, so they may move by a minute or two.
                </p>
              )}
              {loadingMonth ? (
                <p className="text-xs text-muted-foreground py-6 text-center">
                  Loading {MONTH_NAMES[selectedMonth - 1]} timetable…
                </p>
              ) : !monthDays?.length ? (
                <p className="text-xs text-muted-foreground py-6 text-center">
                  No timetable published for {MONTH_NAMES[selectedMonth - 1]} {selectedYear}.
                </p>
              ) : (
                <div className="rounded-2xl border border-border overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-surface text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 text-left">Day</th>
                        {ramadanImsakiyah && (
                          <th className="px-2.5 py-2 text-right text-[var(--islamic-gold)]">
                            Imsak
                          </th>
                        )}
                        <th className="px-2.5 py-2 text-right">Fajr</th>
                        <th className="px-2.5 py-2 text-right">Shuruq</th>
                        <th className="px-2.5 py-2 text-right">Dhuhr</th>
                        <th className="px-2.5 py-2 text-right">Asr</th>
                        <th
                          className={cn(
                            "px-2.5 py-2 text-right",
                            ramadanImsakiyah && "text-emerald-600 dark:text-emerald-400"
                          )}
                        >
                          {ramadanImsakiyah ? "Iftar" : "Maghrib"}
                        </th>
                        <th className="px-2.5 py-2 text-right">Isha</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border font-mono">
                      {monthDays.map((d) => {
                        const rowDate = new Date(selectedYear, selectedMonth - 1, d.day);
                        const isTodayRow =
                          now?.getFullYear() === selectedYear &&
                          now?.getMonth() + 1 === selectedMonth &&
                          now?.getDate() === d.day;
                        const isFri = rowDate.getDay() === 5;
                        const wd = rowDate.toLocaleDateString("en-US", { weekday: "short" });
                        const fajrAdj = applyAdhanOffset(d.fajr, offsets.fajr);
                        const imsakMins = cfg?.eid?.imsak ?? 10;
                        const imsakRow = applyAdhanOffset(fajrAdj, -imsakMins);
                        return (
                          <tr
                            key={d.day}
                            className={cn(
                              isTodayRow
                                ? "bg-primary/14 font-black text-foreground"
                                : isFri
                                  ? "bg-emerald-500/6"
                                  : "bg-card"
                            )}
                          >
                            <td className="px-3 py-2 font-sans font-bold whitespace-nowrap">
                              {String(d.day).padStart(2, "0")} {wd}
                              {isTodayRow && (
                                <span className="ml-1.5 rounded bg-primary px-1.5 py-0.5 text-[9px] font-black uppercase text-primary-foreground">
                                  Today
                                </span>
                              )}
                            </td>
                            {ramadanImsakiyah && (
                              <td className="px-2.5 py-2 text-right font-bold text-[var(--islamic-gold)]">
                                {fmtTime(imsakRow, is24h)}
                              </td>
                            )}
                            <td className="px-2.5 py-2 text-right">
                              {fmtTime(fajrAdj, is24h)}
                            </td>
                            <td className="px-2.5 py-2 text-right text-muted-foreground">
                              {fmtTime(applyAdhanOffset(d.shuruq, offsets.shuruq), is24h)}
                            </td>
                            <td className="px-2.5 py-2 text-right">
                              {fmtTime(applyAdhanOffset(d.dhuhr, offsets.dhuhr), is24h)}
                            </td>
                            <td className="px-2.5 py-2 text-right">
                              {fmtTime(applyAdhanOffset(d.asr, offsets.asr), is24h)}
                            </td>
                            <td
                              className={cn(
                                "px-2.5 py-2 text-right",
                                ramadanImsakiyah &&
                                  "font-bold text-emerald-600 dark:text-emerald-400"
                              )}
                            >
                              {fmtTime(applyAdhanOffset(d.maghrib, offsets.maghrib), is24h)}
                            </td>
                            <td className="px-2.5 py-2 text-right">
                              {fmtTime(applyAdhanOffset(d.isha, offsets.isha), is24h)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : prayerRows.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No prayer schedule published for today yet.
            </p>
          ) : (
            <div className="divide-y divide-border rounded-2xl border border-border overflow-hidden">
              <div className="grid grid-cols-12 bg-surface px-4 py-2 text-[11px] font-black uppercase tracking-wider text-muted-foreground">
                <span className="col-span-5">Prayer</span>
                <span className="col-span-4 text-right">Adhan</span>
                <span className="col-span-3 text-right">Iqamah</span>
              </div>
              {shownRows.map((row) => {
                const isNext = nextPray?.key === row.key;
                const pSec = timeToSeconds(row.adhan);
                const passed = nowSec >= 0 && pSec >= 0 && pSec < nowSec && !isNext;
                const isSunrise = "isSunrise" in row && row.isSunrise;
                return (
                  <div
                    key={row.key}
                    className={cn(
                      "grid grid-cols-12 items-center px-4 py-3 text-sm transition-colors",
                      isNext ? "bg-primary/10 font-bold" : "bg-card",
                      passed && "opacity-65"
                    )}
                  >
                    <div className="col-span-5 flex items-center gap-2">
                      {isSunrise ? (
                        <Sunrise className="h-4 w-4 text-amber-500 shrink-0" />
                      ) : row.isNight ? (
                        <Moon className="h-4 w-4 text-indigo-400 shrink-0" />
                      ) : (
                        <Sun className="h-4 w-4 text-amber-500 shrink-0" />
                      )}
                      <span>{row.label}</span>
                      <span className="font-arabic text-xs text-muted-foreground">{row.arabic}</span>
                      {isNext && (
                        <span className="rounded-full bg-primary px-2 py-0.5 text-[9px] font-black uppercase text-primary-foreground">
                          Next
                        </span>
                      )}
                      {passed && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />}
                    </div>
                    <div className="col-span-4 text-right font-mono font-bold text-foreground">
                      {fmtTime(row.adhan, is24h)}
                    </div>
                    <div className="col-span-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {row.hasIqamah ? fmtTime(row.iqamaTime, is24h) : "—"}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Sacred Devotional Times + Jumu'ah / Tharaweeh / Eid Banners */}
          {sacred && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {[
                { label: "Imsak", val: fmtTime(sacred.imsak, is24h) },
                { label: "Duha / Ishraq", val: fmtTime(sacred.ishraq, is24h) },
                { label: "Midnight", val: fmtTime(sacred.islamicMidnight, is24h) },
                taraweehTime
                  ? { label: "Tharaweeh", val: fmtTime(taraweehTime, is24h) }
                  : { label: "Tahajjud", val: fmtTime(sacred.lastThirdNight, is24h) },
              ].map((s) => (
                <div
                  key={s.label}
                  className="rounded-xl border border-border bg-surface/70 px-3 py-2 text-center"
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {s.label}
                  </p>
                  <p className="text-xs font-mono font-black text-foreground mt-0.5">{s.val}</p>
                </div>
              ))}
            </div>
          )}

          {(jumuaTimes.length > 0 || friday) && cfg?.jumua?.enabled !== false && (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/8 px-4 py-3.5">
              <h3 className="text-sm font-semibold text-foreground">
                Jumu&apos;ah
                {friday && (
                  <span className="font-normal text-muted-foreground">
                    , {friday.date === dateKey ? "today" : formatDayKey(friday.date)}
                  </span>
                )}
              </h3>
              <ul className="mt-2 space-y-2">
                {jumuaSessions.map(({ time, speaker }, idx) => (
                  <li key={idx} className="flex items-baseline gap-3">
                    <span className="shrink-0 text-base font-semibold tabular-nums text-foreground">
                      {time ? fmtTime(time, is24h) : "Jumu'ah"}
                    </span>
                    {speaker && (
                      <span className="min-w-0 text-sm text-foreground">
                        {speaker.khateeb}
                        {speaker.topic && (
                          <span className="block text-muted-foreground">{speaker.topic}</span>
                        )}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(eidTimes.length > 0 || upcomingEid) && (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-[var(--islamic-gold)]">
                    ✦ {upcomingEid ? `${upcomingEid.label} in ${upcomingEid.daysUntil} day${upcomingEid.daysUntil === 1 ? "" : "s"}` : "Special Eid Salah Schedule"}
                  </span>
                  {eidTimes.length > 0 && (
                    <span className="text-[11px] font-mono font-bold text-foreground">
                      {eidTimes.map((t) => fmtTime(t, is24h)).join(" · ")}
                    </span>
                  )}
                </div>
                {cfg?.eid?.fitranaAmount && (
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Fitrana: {cfg.eid.fitranaAmount}
                  </p>
                )}
              </div>
              <Link
                href={`/mosques/${mosque.slug}/eid`}
                className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
              >
                Open Eid Guide <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </section>

        {/* 3. Qibla Compass & Mosque Facilities */}
        <section className="sanctuary-card rounded-3xl p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-5 items-center">
          <div className="flex items-center gap-4">
            <Lottie3DIcon name="compass" size={58} />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[var(--islamic-gold)]">
                Qibla Direction
              </p>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-black text-foreground">{qiblaDeg}°</span>
                <span className="text-sm font-bold text-primary">{qiblaDir}</span>
              </div>
              <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                <Compass
                  className="h-3.5 w-3.5 text-[var(--islamic-gold)]"
                  style={{ transform: `rotate(${qiblaDeg}deg)` }}
                />
                Great-circle bearing toward Makkah
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Sanctuary Facilities
            </p>
            <div className="flex flex-wrap gap-1.5">
              {amenities.length > 0 ? (
                amenities.map(({ label, icon: Icon }) => (
                  <span
                    key={label}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-foreground"
                  >
                    <Icon className="h-3.5 w-3.5 text-primary" /> {label}
                  </span>
                ))
              ) : (
                <span className="text-xs text-muted-foreground">Open daily for all 5 prayers</span>
              )}
              {((mInfo.capacityMen ?? 0) > 0 || (mInfo.capacityWomen ?? 0) > 0) && (
                <span className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                  Capacity {(mInfo.capacityMen ?? 0) + (mInfo.capacityWomen ?? 0)}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* 4. Mobile Photo, Video & Text Announcements Feed (onMobile: true) */}
        {mobileNotices.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center gap-2 px-1">
              <Megaphone className="h-4 w-4 text-primary" />
              <h2 className="text-base font-black text-foreground">Sanctuary Announcements</h2>
            </div>

            <div className="space-y-4">
              {mobileNotices.map((ann) => {
                const imgUrl = resolveSafeMediaUrl(ann.imageUrl);
                const vidUrl = resolveSafeMediaUrl(ann.videoUrl);
                const ytUrl =
                  ann.type === "VIDEO"
                    ? parseYouTubeEmbedUrl(vidUrl, { muted: false, loop: false })
                    : null;
                const d = ann.details ?? {};
                const actionLink = resolveSafeMediaUrl(d.qrUrl);

                return (
                  <article
                    key={ann.id}
                    className="sanctuary-card rounded-3xl overflow-hidden border border-border"
                  >
                    {ann.type === "VIDEO" && vidUrl && (
                      <div className="aspect-video w-full bg-black relative">
                        {ytUrl ? (
                          <iframe
                            src={ytUrl.replace("autoplay=1", "autoplay=0").replace("controls=0", "controls=1")}
                            title={ann.title}
                            allow="encrypted-media; picture-in-picture"
                            allowFullScreen
                            className="w-full h-full border-0"
                          />
                        ) : (
                          <video
                            src={vidUrl}
                            poster={imgUrl || undefined}
                            controls
                            playsInline
                            className="w-full h-full object-contain"
                          />
                        )}
                      </div>
                    )}

                    {ann.type === "IMAGE" && imgUrl && (
                      <div className="w-full max-h-80 bg-surface overflow-hidden flex items-center justify-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imgUrl}
                          alt={ann.title}
                          className="w-full max-h-80 object-contain"
                        />
                      </div>
                    )}

                    <div className="p-5 space-y-2.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-primary">
                          {ann.type === "VIDEO" && <Film className="h-3 w-3" />}
                          {d.category || ann.type}
                        </span>
                      </div>

                      <h3 className="text-lg font-black text-foreground leading-snug">
                        {ann.title}
                      </h3>
                      {ann.subtitle && (
                        <p className="text-xs font-bold text-[var(--islamic-gold)]">
                          {ann.subtitle}
                        </p>
                      )}
                      {ann.content && (
                        <p className="text-sm text-muted-foreground whitespace-pre-line leading-relaxed">
                          {ann.content}
                        </p>
                      )}

                      {(d.dateLabel || d.location || d.speakerOrContact) && (
                        <div className="flex flex-wrap gap-2 pt-1 text-xs">
                          {d.dateLabel && (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 font-semibold text-foreground">
                              <Calendar className="h-3 w-3 text-primary" /> {d.dateLabel}
                            </span>
                          )}
                          {d.location && (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 font-semibold text-foreground">
                              <MapPin className="h-3 w-3 text-[var(--islamic-gold)]" /> {d.location}
                            </span>
                          )}
                          {d.speakerOrContact && (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 font-semibold text-foreground">
                              <User className="h-3 w-3 text-primary" /> {d.speakerOrContact}
                            </span>
                          )}
                        </div>
                      )}

                      {actionLink && (
                        <div className="pt-1">
                          <a
                            href={actionLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
                          >
                            Open Details Link <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* 5. Upcoming Community Events */}
        {upcomingEvents.length > 0 && (
          <section className="sanctuary-card rounded-3xl p-5 sm:p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[var(--islamic-gold)]" />
              <h2 className="text-base font-black text-foreground">Upcoming Community Programs</h2>
            </div>

            <div className="space-y-2.5">
              {upcomingEvents.map((ev) => {
                const d = new Date(ev.startsAt);
                return (
                  <div
                    key={ev.id}
                    className="rounded-2xl border border-border bg-surface/70 p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-black uppercase text-[var(--islamic-gold)]">
                          {d.toLocaleDateString("en-US", {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                        {ev.category && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                            {ev.category}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-foreground">{ev.title}</h3>
                      {ev.description && (
                        <p className="text-xs text-muted-foreground line-clamp-2">
                          {ev.description}
                        </p>
                      )}
                    </div>
                    {ev.location && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground shrink-0">
                        <MapPin className="h-3 w-3 text-[var(--islamic-gold)]" /> {ev.location}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
