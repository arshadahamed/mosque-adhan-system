"use client";

import { useSyncExternalStore } from "react";
import { ArrowUpRight, HeartHandshake, Moon, Sun, Sunrise } from "lucide-react";
import {
  applyAdhanOffset,
  applyHijriAdjust,
  formatCountdown,
  getNextPrayer,
  getZonedWallDate,
  resolveIqamahDetail,
  rollFajrToTomorrow,
  timeToSeconds,
  type NextPrayer,
  type RawIqamahValue,
} from "@/lib/display-utils";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";

interface PrayerDay {
  fajr: string;
  shuruq: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

interface EmbedMosque {
  id: string;
  slug: string;
  name: string;
  city?: string | null;
  timezone?: string;
  logoUrl?: string | null;
  paymentUrl?: string | null;
}

interface EmbedWidget {
  mosque: EmbedMosque & {
    config?: {
      regional?: { timeFormat?: string; hijriAdjust?: number };
      offsets?: Record<string, number | undefined>;
      iqama?: Record<string, RawIqamahValue | string | number | boolean | undefined> & {
        enabled?: boolean;
        always24h?: boolean;
      };
      jumua?: { time1?: string; time2?: string; times?: string[]; enabled?: boolean };
    };
  };
  today: PrayerDay | null;
  tomorrow: PrayerDay | null;
}

interface Props {
  mosque: EmbedMosque;
  widget: EmbedWidget | null;
  themeParam?: string;
  showIqama?: boolean;
  showHijri?: boolean;
  showJumua?: boolean;
  showDonate?: boolean;
}

const EMBED_THEMES: Record<
  string,
  {
    isLight: boolean;
    bg: string;
    rowBg: string;
    activeBg: string;
    border: string;
    gold: string;
    accent: string;
    text: string;
    muted: string;
  }
> = {
  emerald: {
    isLight: false,
    bg: "linear-gradient(155deg, #062219 0%, #04130e 100%)",
    rowBg: "rgba(255, 255, 255, 0.04)",
    activeBg: "rgba(16, 185, 129, 0.18)",
    border: "rgba(232, 196, 104, 0.25)",
    gold: "#e8c468",
    accent: "#34d399",
    text: "#f7f4ec",
    muted: "rgba(247, 244, 236, 0.62)",
  },
  gold: {
    isLight: false,
    bg: "linear-gradient(155deg, #2d1d07 0%, #120b03 100%)",
    rowBg: "rgba(255, 238, 196, 0.05)",
    activeBg: "rgba(242, 201, 107, 0.18)",
    border: "rgba(242, 201, 107, 0.30)",
    gold: "#f2c96b",
    accent: "#34d399",
    text: "#fbf6eb",
    muted: "rgba(251, 246, 235, 0.62)",
  },
  blue: {
    isLight: false,
    bg: "linear-gradient(155deg, #0d274d 0%, #051021 100%)",
    rowBg: "rgba(255, 255, 255, 0.05)",
    activeBg: "rgba(56, 189, 248, 0.18)",
    border: "rgba(96, 165, 250, 0.26)",
    gold: "#eab95e",
    accent: "#38bdf8",
    text: "#f4f7fb",
    muted: "rgba(244, 247, 251, 0.62)",
  },
  dark: {
    isLight: false,
    bg: "linear-gradient(155deg, #141918 0%, #070909 100%)",
    rowBg: "rgba(255, 255, 255, 0.045)",
    activeBg: "rgba(16, 185, 129, 0.16)",
    border: "rgba(255, 255, 255, 0.14)",
    gold: "#dbb35c",
    accent: "#10b981",
    text: "#f5f5f4",
    muted: "rgba(245, 245, 244, 0.58)",
  },
  light: {
    isLight: true,
    bg: "linear-gradient(155deg, #fffdf9 0%, #f3ecdd 100%)",
    rowBg: "rgba(11, 93, 67, 0.05)",
    activeBg: "rgba(11, 110, 79, 0.13)",
    border: "rgba(168, 121, 32, 0.26)",
    gold: "#a67618",
    accent: "#0b6e4f",
    text: "#10211a",
    muted: "#5b6e65",
  },
};

const PRAYER_SLOTS = [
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

export function EmbedWidgetClient({
  mosque,
  widget,
  themeParam = "emerald",
  showIqama = true,
  showHijri = true,
  showJumua = true,
  showDonate = true,
}: Props) {
  const epochSec = useSyncExternalStore(subscribeSecond, getClientSec, getServerSec);
  const rawNow = epochSec > 0 ? new Date(epochSec * 1000) : null;
  const tz = widget?.mosque.timezone ?? mosque.timezone;
  const now = rawNow ? getZonedWallDate(rawNow, tz) : null;

  const theme = EMBED_THEMES[themeParam] ?? EMBED_THEMES.emerald;
  const cfg = widget?.mosque.config;
  const is24h = cfg?.regional?.timeFormat === "24";
  const iqama24h = Boolean(cfg?.iqama?.always24h) || is24h;
  const hijriAdjust = cfg?.regional?.hijriAdjust ?? 0;
  const offsets = cfg?.offsets ?? {};
  const iqamaCfg = cfg?.iqama ?? {};
  const iqamaEnabled = showIqama && iqamaCfg.enabled !== false;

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

  const rows = today
    ? PRAYER_SLOTS.map((s) => {
        const adhan = today[s.key];
        const isSunrise = "isSunrise" in s && s.isSunrise;
        const iq = isSunrise
          ? { iqamaTime: "", hasIqamah: false }
          : resolveIqamahDetail(adhan, iqamaEnabled, iqamaCfg[s.key] as RawIqamahValue);
        return { ...s, adhan, ...iq };
      })
    : [];

  const fardRows = rows.filter((r) => !("isSunrise" in r && r.isSunrise));
  const nextPray: NextPrayer | null =
    today && now
      ? getNextPrayer(
          fardRows.map((r) => ({ key: r.key, label: r.label, adhan: r.adhan })),
          now,
          tomorrowFajr ? { fajr: tomorrowFajr } : null
        )
      : null;
  const shownRows = rollFajrToTomorrow(
    rows,
    nextPray,
    tomorrowFajr,
    iqamaEnabled,
    iqamaCfg.fajr as RawIqamahValue
  );
  const countdown = nextPray ? formatCountdown(nextPray.secondsUntil) : "--:--:--";

  let hijriStr = "";
  let gregStr = "";
  if (now) {
    gregStr = now.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
    if (showHijri) {
      try {
        hijriStr = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }).format(applyHijriAdjust(now, hijriAdjust));
      } catch {
        // fallback
      }
    }
  }

  const jumuaTimes = [cfg?.jumua?.times?.[0], cfg?.jumua?.time1, cfg?.jumua?.time2].filter(
    (v, idx, arr): v is string => Boolean(v?.trim()) && arr.indexOf(v) === idx
  );
  const paymentUrl = widget?.mosque.paymentUrl ?? mosque.paymentUrl;
  const logoUrl = widget?.mosque.logoUrl ?? mosque.logoUrl;
  const nowSec = now ? now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() : -1;

  return (
    <div
      style={{ background: theme.bg, color: theme.text, borderColor: theme.border }}
      className="w-full min-h-screen flex flex-col justify-between rounded-2xl border p-4 font-sans select-none overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 pb-3 border-b" style={{ borderColor: theme.border }}>
        <div className="flex items-center gap-2.5 min-w-0">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={mosque.name}
              className="h-9 w-9 rounded-xl object-contain bg-white/10 p-1 border border-white/15 shrink-0"
            />
          ) : (
            <Lottie3DIcon name="mosque" size={38} pedestal={false} />
          )}
          <div className="min-w-0">
            <h1 className="text-sm font-black leading-tight truncate">{mosque.name}</h1>
            <p className="text-[11px] font-medium truncate" style={{ color: theme.muted }}>
              {[mosque.city, gregStr, hijriStr].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>

        {nextPray && (
          <div
            className="rounded-xl border px-2.5 py-1 text-right shrink-0"
            style={{ borderColor: theme.border, background: theme.rowBg }}
          >
            <div className="text-[9px] font-black uppercase tracking-widest" style={{ color: theme.gold }}>
              Next · {nextPray.label}
            </div>
            <div className="text-xs font-mono font-black tabular-nums" style={{ color: theme.accent }}>
              {countdown}
            </div>
          </div>
        )}
      </div>

      {/* Timetable Rows */}
      <div className="flex-1 flex flex-col justify-center py-2 space-y-1">
        <div
          className="grid grid-cols-12 px-2.5 pb-1 text-[10px] font-black uppercase tracking-wider"
          style={{ color: theme.muted }}
        >
          <span className={iqamaEnabled ? "col-span-6" : "col-span-8"}>Prayer</span>
          <span className={iqamaEnabled ? "col-span-3 text-right" : "col-span-4 text-right"}>
            Adhan
          </span>
          {iqamaEnabled && <span className="col-span-3 text-right">Iqamah</span>}
        </div>

        {shownRows.map((r) => {
          const isNext = nextPray?.key === r.key;
          const isSunrise = "isSunrise" in r && r.isSunrise;
          const rSec = timeToSeconds(r.adhan);
          const passed = nowSec >= 0 && rSec >= 0 && rSec < nowSec && !isNext;
          return (
            <div
              key={r.key}
              className="grid grid-cols-12 items-center rounded-xl px-2.5 py-1.5 text-xs transition-colors"
              style={{
                opacity: passed ? 0.68 : 1,
                background: isNext ? theme.activeBg : theme.rowBg,
                border: isNext ? `1px solid ${theme.accent}66` : "1px solid transparent",
              }}
            >
              <div className={`${iqamaEnabled ? "col-span-6" : "col-span-8"} flex items-center gap-1.5`}>
                {isSunrise ? (
                  <Sunrise className="h-3.5 w-3.5 shrink-0" style={{ color: theme.gold }} />
                ) : r.isNight ? (
                  <Moon className="h-3.5 w-3.5 shrink-0" style={{ color: theme.gold }} />
                ) : (
                  <Sun className="h-3.5 w-3.5 shrink-0" style={{ color: theme.gold }} />
                )}
                <span className="font-bold">{r.label}</span>
                <span className="font-arabic text-[11px] opacity-75">{r.arabic}</span>
              </div>
              <div
                className={`${
                  iqamaEnabled ? "col-span-3" : "col-span-4"
                } text-right font-mono font-bold tabular-nums`}
              >
                {fmtTime(r.adhan, is24h)}
              </div>
              {iqamaEnabled && (
                <div
                  className="col-span-3 text-right font-mono font-bold tabular-nums"
                  style={{ color: theme.accent }}
                >
                  {r.hasIqamah ? fmtTime(r.iqamaTime, iqama24h) : "—"}
                </div>
              )}
            </div>
          );
        })}

        {showJumua && jumuaTimes.length > 0 && cfg?.jumua?.enabled !== false && (
          <div
            className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs border"
            style={{ borderColor: theme.border, background: theme.rowBg }}
          >
            <span className="font-black uppercase tracking-wider text-[10px]" style={{ color: theme.gold }}>
              Jumu&apos;ah
            </span>
            <span className="font-mono font-bold">
              {jumuaTimes.map((t) => fmtTime(t, is24h)).join(" · ")}
            </span>
          </div>
        )}
      </div>

      {/* Footer Links */}
      <div
        className="flex items-center justify-between gap-2 pt-2 border-t text-[11px] font-bold"
        style={{ borderColor: theme.border }}
      >
        <a
          href={`/mosques/${mosque.slug}/mobile`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 hover:underline"
          style={{ color: theme.gold }}
        >
          Full Schedule &amp; Qibla <ArrowUpRight className="h-3 w-3" />
        </a>

        {showDonate && paymentUrl ? (
          <a
            href={paymentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-black uppercase"
            style={{ background: `${theme.gold}24`, color: theme.gold }}
          >
            <HeartHandshake className="h-3 w-3" /> Donate
          </a>
        ) : (
          <span className="text-[10px] uppercase tracking-widest" style={{ color: theme.muted }}>
            Mawaqit Live
          </span>
        )}
      </div>
    </div>
  );
}
