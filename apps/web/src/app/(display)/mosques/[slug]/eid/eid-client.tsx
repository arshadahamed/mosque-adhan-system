"use client";

import { useState, useEffect, useCallback, useSyncExternalStore } from "react";
import { Maximize2, Minimize2, Palette, Repeat, Tv } from "lucide-react";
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
import { getWeatherLottieIcon } from "@/lib/lottie-icons";
import { KioskControls, KioskFooter } from "@/components/display/kiosk-chrome";
import { Digits, MihrabArch, TimeText } from "@/components/display/kiosk-primitives";
import { u, ut } from "@/components/display/kiosk-theme";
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

const API = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";

const TAKBIRAT_AR =
  "اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، لَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، وَلِلَّهِ الْحَمْدُ";
const TAKBIRAT_TR =
  "Allahu Akbar, Allahu Akbar, Allahu Akbar, La ilaha illallah, Wallahu Akbar, Allahu Akbar, wa lillahil hamd";

const FITR_SUNNAHS = [
  "Perform ghusl, wear your best clothes",
  "Eat an odd number of dates first",
  "Say the takbir aloud on the way",
  "Return home by a different route",
];

const ADHA_SUNNAHS = [
  "Perform ghusl, wear your best clothes",
  "Eat only after the Eid prayer",
  "Say the takbir after every fard prayer",
  "Share the meat with those in need",
];

function subscribeSecond(cb: () => void) {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
}
const getClientSec = () => Math.floor(Date.now() / 1000);
const getServerSec = () => 0;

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

  const is24h = widget?.mosque.config?.regional?.timeFormat === "24";
  const iqama24h = Boolean(widget?.mosque.config?.iqama?.always24h) || is24h;
  const offsets = widget?.mosque.config?.offsets ?? {};
  const iqamaCfg = widget?.mosque.config?.iqama ?? {};
  const iqamaEnabled = iqamaCfg.enabled !== false;

  const rawToday = widget?.today;
  const dailySlots = rawToday
    ? ([
        { key: "fajr", label: "Fajr", adhan: applyAdhanOffset(rawToday.fajr, offsets.fajr) },
        { key: "shuruq", label: "Sunrise", adhan: applyAdhanOffset(rawToday.shuruq, offsets.shuruq) },
        { key: "dhuhr", label: "Dhuhr", adhan: applyAdhanOffset(rawToday.dhuhr, offsets.dhuhr) },
        { key: "asr", label: "Asr", adhan: applyAdhanOffset(rawToday.asr, offsets.asr) },
        { key: "maghrib", label: "Maghrib", adhan: applyAdhanOffset(rawToday.maghrib, offsets.maghrib) },
        { key: "isha", label: "Isha", adhan: applyAdhanOffset(rawToday.isha, offsets.isha) },
      ] as const)
    : [];

  let clockHM = "--:--",
    ampm = "",
    gregDate = "",
    hijriEn = "",
    hijriAr = "";

  if (now) {
    const h = now.getHours();
    const m = now.getMinutes();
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
    const hDate = applyHijriAdjust(now, hijriAdjustDays);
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

  const logoUrl = widget?.mosque.logoUrl ?? mosque.logoUrl;
  const paymentUrl = widget?.mosque.paymentUrl ?? mosque.paymentUrl;
  const cityLabel = (widget?.mosque.city ?? mosque.city) ?? "";
  const slug = mosque.slug ?? widget?.mosque.slug;
  const mobileUrl =
    epochSec > 0 && slug ? `${window.location.origin}/mosques/${slug}/mobile` : displayUrl;
  const qrTargetUrl = paymentUrl?.trim() ? paymentUrl : mobileUrl;
  const qrHeading =
    activeEid === "fitr"
      ? paymentUrl?.trim()
        ? "Scan to give Fitrana"
        : "Times on your phone"
      : paymentUrl?.trim()
        ? "Scan to give Sadaqah"
        : "Times on your phone";

  const eidTitleEn = activeEid === "adha" ? "Eid al-Adha Mubarak" : "Eid al-Fitr Mubarak";
  const eidTitleAr = activeEid === "adha" ? "عيد الأضحى المبارك" : "عيد الفطر المبارك";
  const sunnahList = activeEid === "adha" ? ADHA_SUNNAHS : FITR_SUNNAHS;
  const msgs = widget?.flashMessages ?? [];
  const marqueeText =
    msgs.length > 0
      ? `${eidTitleEn}, Taqabbalallahu minna wa minkum   ✦   ${msgs.map((m) => m.content).join("   ✦   ")}`
      : `${eidTitleEn}, Taqabbalallahu minna wa minkum   ✦   ${TAKBIRAT_TR}`;

  const palette = {
    gold: theme.gold,
    isLight,
    cardBg: theme.cardBg,
    border: theme.border,
    footerBg: theme.footerBg,
    textSecondary: theme.muted,
  };
  const hairline = `1px solid ${theme.border}`;
  const fact = { fontSize: ut(1.35), color: theme.muted };
  const showDisplay = widget?.mosque.config?.display;
  const next = sessionState.next;

  return (
    <div
      style={{ background: theme.bg, color: theme.text }}
      className={`kiosk-root relative flex h-screen min-h-full w-full select-none flex-col overflow-y-auto lg:overflow-hidden ${
        cursorHidden ? "cursor-none" : ""
      }`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          isLight ? "geometric-pattern opacity-50" : "geometric-pattern-dark opacity-60"
        }`}
      />
      {simulated && (
        <div className="fixed left-1/2 top-5 z-[260] -translate-x-1/2 rounded-full bg-amber-300 px-5 py-2 text-sm font-semibold text-black">
          Preview: {activeEid === "adha" ? "Eid al-Adha" : "Eid al-Fitr"}
        </div>
      )}
      <KioskControls
        hidden={cursorHidden}
        items={[
          {
            label: activeEid === "adha" ? "Show Eid al-Fitr" : "Show Eid al-Adha",
            icon: <Repeat />,
            onClick: () => setEidOverride(activeEid === "adha" ? "fitr" : "adha"),
          },
          { label: "Switch light or dark", icon: <Palette />, onClick: () => setLightOverride(!isLight) },
          ...(slug ? [{ label: "Main display", icon: <Tv />, href: `/mosques/${slug}` }] : []),
          {
            label: isFullscreen ? "Exit full screen" : "Full screen",
            icon: isFullscreen ? <Minimize2 /> : <Maximize2 />,
            onClick: toggleFullscreen,
          },
        ]}
      />

      <header
        className="relative z-10 flex shrink-0 flex-wrap items-center justify-between"
        style={{ padding: `${u(1.5)} ${u(2.4)} 0`, gap: `${u(1)} ${u(2)}` }}
      >
        <div className="flex min-w-0 items-center" style={{ gap: u(1.1) }}>
          {showDisplay?.logo !== false &&
            (logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="" className="shrink-0 rounded-xl object-contain" style={{ width: u(4.2), height: u(4.2) }} />
            ) : (
              <Lottie3DIcon name="mosque" play="still" size={u(5)} />
            ))}
          <div className="min-w-0">
            <h1 className="truncate font-semibold leading-tight" style={{ fontSize: ut(2.3) }}>{mosque.name}</h1>
            {showDisplay?.cityName !== false && cityLabel && <p style={fact}>{cityLabel}</p>}
          </div>
        </div>
        <div className="flex items-center" style={{ gap: u(2.4) }}>
          <div className="lg:text-right">
            <p className="font-medium leading-tight" style={{ fontSize: ut(1.6) }}>{gregDate}</p>
            {showDisplay?.hijriDate !== false && hijriEn && (
              <p style={{ ...fact, color: theme.gold }}>
                {hijriEn} <span className="font-arabic">{hijriAr}</span>
              </p>
            )}
          </div>
          {showDisplay?.temperature !== false && temp !== null && (
            <div className="flex items-center font-semibold" style={{ gap: u(0.6), fontSize: ut(1.9) }}>
              <Lottie3DIcon name={getWeatherLottieIcon(wCode, true)} play="still" size={u(4)} />
              {temp}°{tempUnit}
            </div>
          )}
          <p className="flex items-baseline font-semibold leading-none" style={{ fontSize: `max(28px, ${u(4)})`, gap: u(0.5) }}>
            <Digits>{clockHM}</Digits>
            {ampm && <span style={{ fontSize: ut(1.4), color: theme.muted }}>{ampm}</span>}
          </p>
        </div>
      </header>

      <main
        className="relative z-10 grid min-h-0 flex-1 grid-cols-1 items-stretch lg:grid-cols-[auto_1fr] lg:grid-rows-[minmax(0,1fr)]"
        style={{ padding: `${u(0.8)} ${u(2.4)} ${u(1.4)}`, gap: u(3.6) }}
      >
        <MihrabArch
          palette={palette}
          className="mx-auto"
          style={{ width: `min(100%, ${u(39)})`, minWidth: `min(100%, ${u(39)})`, minHeight: u(32) }}
        >
          <section
            aria-label="Next Eid prayer"
            className="flex h-full flex-col items-center justify-center text-center"
            style={{ padding: `${u(3.4)} ${u(2.4)} ${u(0.8)}` }}
          >
            <Lottie3DIcon name={activeEid === "adha" ? "kaaba" : "crescent"} size={u(6.4)} />
            {next ? (
              <>
                <p style={{ ...fact, fontSize: ut(1.5) }}>
                  Eid prayer{sessions.length > 1 ? `, ${next.label}` : ""}
                </p>
                <TimeText time={next.time} is24h={is24h} className="font-semibold" style={{ fontSize: u(8.6), lineHeight: 1.15 }} />
                {(next.location || next.imam) && (
                  <p className="font-medium" style={{ fontSize: ut(1.5) }}>
                    {[next.location, next.imam].filter(Boolean).join(", ")}
                  </p>
                )}
                <p className="flex items-baseline justify-center" style={{ gap: u(1), marginTop: u(1.4) }}>
                  <span style={{ ...fact, fontSize: ut(1.5) }}>Begins in</span>
                  <span className="font-semibold leading-none" style={{ fontSize: u(4.8), color: theme.gold }}>
                    <Digits>{countdown}</Digits>
                  </span>
                </p>
              </>
            ) : (
              <>
                <p className="font-semibold" style={{ fontSize: u(3.4), lineHeight: 1.25 }}>Eid prayers are complete</p>
                <p style={{ ...fact, fontSize: ut(1.6), marginTop: u(0.8) }}>
                  May Allah accept it from us and from you
                </p>
              </>
            )}
          </section>
        </MihrabArch>

        <section aria-label="Eid greeting and guidance" className="flex min-h-0 min-w-0 flex-col justify-center" style={{ gap: u(1.5) }}>
          <div className="flex flex-wrap items-center justify-between" style={{ columnGap: u(3) }}>
            <h2 className="font-semibold" style={{ fontSize: `max(28px, ${u(3.2)})`, lineHeight: 1.15 }}>{eidTitleEn}</h2>
            <p className="font-arabic font-bold" style={{ fontSize: `max(28px, ${u(2.8)})`, lineHeight: 1.5, color: theme.gold }}>{eidTitleAr}</p>
          </div>

          <div>
            <p className="font-arabic font-bold" style={{ fontSize: ut(2), lineHeight: 1.8 }}>{TAKBIRAT_AR}</p>
            <p style={{ fontSize: ut(1.2), color: theme.muted, lineHeight: 1.45 }}>{TAKBIRAT_TR}</p>
          </div>

          {sessions.length > 1 && (
            <ul className="flex flex-wrap" style={{ gap: `${u(1)} ${u(3)}`, borderTop: hairline, paddingTop: u(1.2) }}>
              {sessions.map((s) => {
                const isNext = next?.index === s.index;
                const isDone = sessionState.completedIndexes.includes(s.index);
                return (
                  <li key={s.index} aria-current={isNext ? "true" : undefined} style={{ opacity: isDone ? 0.7 : 1 }}>
                    <p style={{ ...fact, color: isNext ? theme.gold : theme.muted }}>
                      {s.label}{isDone ? ", complete" : ""}
                    </p>
                    <TimeText time={s.time} is24h={is24h} className="font-semibold" style={{ fontSize: ut(2.8), color: isNext ? theme.gold : undefined }} />
                  </li>
                );
              })}
            </ul>
          )}
          {isSampleSchedule && (
            <p className="font-medium" style={{ fontSize: ut(1.35), color: theme.gold }}>
              Sample times. Set your Eid prayers in the admin panel.
            </p>
          )}

          <div style={{ borderTop: hairline, paddingTop: u(1.2) }}>
            <p className="font-semibold" style={{ fontSize: ut(1.6), color: theme.gold }}>
              {activeEid === "fitr"
                ? eidCfg.fitranaAmount?.trim()
                  ? `Fitrana ${eidCfg.fitranaAmount}, due before the Eid prayer`
                  : "Give Fitrana for everyone at home before the Eid prayer"
                : eidCfg.qurbaniNote?.trim() || "Qurbani begins after the Eid prayer, until sunset on 13 Dhul Hijjah"}
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2" style={{ ...fact, columnGap: u(2.4), rowGap: u(0.6), marginTop: u(0.8), lineHeight: 1.4 }}>
              {sunnahList.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            {eidCfg.venueNote?.trim() && (
              <p className="font-medium" style={{ fontSize: ut(1.35), marginTop: u(1) }}>{eidCfg.venueNote}</p>
            )}
          </div>
        </section>
      </main>

      {dailySlots.length > 0 && (
        <dl
          className="relative z-10 grid shrink-0 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
          style={{ margin: `0 ${u(2.4)} ${u(1.4)}`, border: hairline, borderRadius: u(1.4), background: theme.cardBg, padding: `${u(0.9)} ${u(1.5)}`, gap: u(1.5) }}
        >
          {dailySlots.map((slot) => {
            const iq =
              slot.key === "shuruq"
                ? null
                : resolveIqamahDetail(slot.adhan, iqamaEnabled, iqamaCfg[slot.key] as RawIqamahValue);
            return (
              <div key={slot.key}>
                <dt style={fact}>{slot.label}</dt>
                <dd className="font-semibold" style={{ fontSize: ut(2.4), lineHeight: 1.2 }}>
                  <TimeText time={slot.adhan} is24h={is24h} />
                </dd>
                {iq?.hasIqamah && (
                  <dd style={{ fontSize: ut(1.25), color: theme.accent }}>
                    Iqamah <TimeText time={iq.iqamaTime} is24h={iqama24h} className="font-semibold" />
                  </dd>
                )}
              </div>
            );
          })}
        </dl>
      )}

      {showDisplay?.footer !== false && (
        <KioskFooter
          palette={palette}
          qrUrl={qrTargetUrl}
          qrLabel={qrHeading}
          text={marqueeText}
          end={sseLive ? undefined : "Offline, showing saved times"}
        />
      )}

      <KioskShortcutsModal
        open={showShortcutsHelp}
        onClose={() => setShowShortcutsHelp(false)}
        surfaceLabel="Eid display"
      />
    </div>
  );
}
