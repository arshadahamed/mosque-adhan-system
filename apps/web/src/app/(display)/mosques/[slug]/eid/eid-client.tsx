"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { Maximize2, Minimize2, Palette, Repeat, Tv } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import {
  DayTimes,
  EidCountdown,
  EidNiche,
  EidNumber,
  eidPalette,
  EidTimes,
  sized,
} from "@/components/display/eid-parts";
import { BrandSign, KioskControls, KioskTicker, tickerSeconds } from "@/components/display/kiosk-chrome";
import { phaseScreen } from "@/components/display/kiosk-overlays";
import { Digits, PendingLabel, ScreenLabel, TimeText } from "@/components/display/kiosk-primitives";
import { KioskShortcutsModal } from "@/components/display/kiosk-shortcuts-modal";
import { fmtTime, PRAYER_CFG, timeLabel, u, ut } from "@/components/display/kiosk-theme";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import {
  applyAdhanOffset,
  applyHijriAdjust,
  getNextPrayer,
  resolveIqamahDetail,
  rollFajrToTomorrow,
  timeToSeconds,
  type EidType,
  type PhaseSettings,
  type RawIqamahValue,
  type SavedTaraweeh,
} from "@/lib/display-utils";
import {
  daysToEids,
  eidMorning,
  eidNotes,
  eidPrayers,
  eidToCome,
  nextOnEid,
  takbirNow,
  turnOf,
  type EidSettings,
} from "@/lib/eid";
import { fitSize, jumuahTimes, screenPhase } from "@/lib/jumuah";
import { useMosqueStream } from "@/lib/live-stream";
import { getWeatherLottieIcon } from "@/lib/lottie-icons";
import { restartWhenFree, useScreenState } from "@/lib/offline";
import { noonOf, wallDateKey, wallTime } from "@/lib/schedule-utils";
import { hijriDate, secondsOnClock } from "@/lib/taraweeh";
import { useKioskHardwareControls } from "@/lib/use-kiosk-hardware";
import { useLiveWidget } from "@/lib/use-live-widget";
import { useWeather } from "@/lib/use-weather";
import { cn } from "@/lib/utils";

export interface EidConfigShape extends SavedTaraweeh, EidSettings {
  screenMode?: "auto" | "force_fitr" | "force_adha" | "off";
  imsak?: number;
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

interface PrayerDay {
  fajr: string;
  shuruq: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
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
      athan?: PhaseSettings["athan"];
      iqama?: Record<string, RawIqamahValue | string | number | boolean | undefined> & {
        enabled?: boolean;
        countdown?: boolean;
        displaySecs?: number;
      };
      jumua?: PhaseSettings["jumua"];
      durations?: PhaseSettings["durations"];
      display?: {
        blackScreen?: boolean;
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
  today: PrayerDay | null;
  tomorrow?: PrayerDay | null;
  flashMessages?: { content: string }[];
}

interface Props {
  mosque: EidDisplayMosque;
  widget: EidDisplayWidget | null;
  /** Set by the main display on the day itself, and by a preview. */
  initialEidType?: EidType;
  simulated?: boolean;
}

const EIDS = {
  fitr: {
    name: "Eid al-Fitr",
    arabic: "عيد الفطر",
    icon: "crescent",
    before: ["Perform ghusl and wear your best clothes", "Eat an odd number of dates before you leave", "Say the takbir aloud on the way"],
    after: ["Return home by a different route"],
  },
  adha: {
    name: "Eid al-Adha",
    arabic: "عيد الأضحى",
    icon: "kaaba",
    before: ["Perform ghusl and wear your best clothes", "Eat only after the Eid prayer", "Say the takbir aloud on the way"],
    after: ["Say the takbir after every fard prayer", "Share the meat with those in need"],
  },
} as const;

const TAKBIR =
  "اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، لَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، وَلِلَّهِ الْحَمْدُ";

/** For a preview before a mosque has set its times. */
const SAMPLE_TIMES: EidSettings = {
  time1: "06:45",
  location1: "Main prayer hall",
  time2: "08:00",
  location2: "Main hall and courtyard",
};

/** Letters that fit on the bottom line. A longer text moves along it. */
const LINE_LETTERS = 68;
const LINE_SECS = 14;
const TAKBIR_SECS = 28;

const subscribeSecond = (cb: () => void) => {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
};
const getClientSec = () => Math.floor(Date.now() / 1000);
const getServerSec = () => 0;

export function EidDisplayClient({ mosque, widget: initial, ...props }: Props) {
  const epochSec = useSyncExternalStore(subscribeSecond, getClientSec, getServerSec);
  const live = useLiveWidget(mosque, initial, epochSec, { kiosk: true });
  const { refresh } = live;

  useMosqueStream(mosque.id, {
    onReconnect: refresh,
    onMessage: ({ type }) => {
      if (type === "refresh") restartWhenFree();
      if (type !== "connected") void refresh();
    },
  });

  // Until the time is known, nobody can say which Eid this is, nor what comes next.
  if (!live.now) return <div className="h-screen bg-[#030806]" />;
  return (
    <EidScreen
      {...props}
      mosque={mosque}
      widget={live.widget}
      now={live.now}
      offlineNote={live.offlineNote}
      pending={live.pending}
      epochSec={epochSec}
    />
  );
}

function EidScreen({
  mosque,
  widget,
  now,
  offlineNote,
  pending,
  epochSec,
  initialEidType,
  simulated,
}: Props & { now: Date; offlineNote: string | null; pending: boolean; epochSec: number }) {
  const config = widget?.mosque.config;
  const { screenMode, ...eid } = config?.eid ?? {};
  const hijriAdjust = config?.regional?.hijriAdjust ?? 0;
  const is24h = config?.regional?.timeFormat === "24";
  const tempUnit = config?.regional?.tempUnit === "F" ? "F" : "C";
  const display = config?.display;

  const [otherEid, setOtherEid] = useState<EidType | null>(null);
  const [lightOverride, setLightOverride] = useState<boolean | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const isLight = lightOverride ?? display?.theme === "light";

  // ── Which Eid, and whether it is today ─────────────────────────────────────
  // A mosque that opens this screen by hand may follow a moon seen later than the calendar expects.
  const late = screenMode === "off" ? 2 : 0;
  const dateKey = wallDateKey(now);
  const days = useMemo(() => daysToEids(noonOf(dateKey), hijriAdjust, late), [dateKey, hijriAdjust, late]);
  const nearest: EidType = days.adha < days.fitr ? "adha" : "fitr";
  const forced = screenMode === "force_fitr" ? "fitr" : screenMode === "force_adha" ? "adha" : undefined;
  const given = initialEidType ?? forced;
  const type = otherEid ?? given ?? nearest;
  // A device without the Hijri calendar cannot tell, and shows the day itself.
  const until = Number.isFinite(days[type]) ? days[type] : 0;
  const isEid = Boolean(given) || days[nearest] === 0 || until === 0;

  // ── What happens on this day ───────────────────────────────────────────────
  const unset = eidPrayers(eid, null).length === 0;
  const settings = simulated && unset ? { ...eid, ...SAMPLE_TIMES } : eid;
  const shown = simulated ? eidMorning(now, eidPrayers(settings, null), until) : now;
  const eidNow = isEid ? shown : null;
  const prayers = eidPrayers(settings, eidNow);
  const praying = prayers.find((p) => p.state === "now");
  const toCome = eidToCome(prayers, eidNow);
  const over = prayers.every((p) => p.state === "finished");

  const offsets = config?.offsets ?? {};
  const iqama = config?.iqama ?? {};
  const iqamaEnabled = iqama.enabled !== false;
  const today = widget?.today;
  const daily = today
    ? PRAYER_CFG.map((p) => {
        const adhan = applyAdhanOffset(today[p.key], offsets[p.key]);
        return { ...p, adhan, ...resolveIqamahDetail(adhan, iqamaEnabled, iqama[p.key] as RawIqamahValue) };
      })
    : [];
  const tomorrowFajr = widget?.tomorrow?.fajr ? applyAdhanOffset(widget.tomorrow.fajr, offsets.fajr) : null;
  const nextDaily = getNextPrayer(daily, shown, tomorrowFajr ? { fajr: tomorrowFajr } : null);
  const shownDaily = rollFajrToTomorrow(
    daily,
    nextDaily,
    tomorrowFajr,
    iqamaEnabled,
    (widget as { tomorrowFajrRule?: RawIqamahValue } | null)?.tomorrowFajrRule
  );
  const waiting = nextOnEid(prayers, nextDaily, shown);

  // Like the other boards, without the dhikr screen. A preview keeps showing the greeting.
  const phase =
    daily.length && !simulated
      ? screenPhase(now, daily, { ...config, content: undefined })
      : { mode: "NORMAL" as const };
  useScreenState({
    busy: phase.mode !== "NORMAL" || Boolean(praying) || Boolean(waiting?.eid && waiting.secondsUntil < 600),
  });

  const weather = useWeather(
    { latitude: widget?.mosque.latitude ?? mosque.latitude, longitude: widget?.mosque.longitude ?? mosque.longitude },
    tempUnit,
    epochSec
  );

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
      // Some TV browsers do not allow it.
    }
  };
  const { cursorHidden, showShortcutsHelp, setShowShortcutsHelp } = useKioskHardwareControls({
    onToggleFullscreen: toggleFullscreen,
    onCycleTheme: () => setLightOverride(!isLight),
  });

  const prayerScreen = phaseScreen(phase, { is24h, mosqueName: mosque.name });
  if (prayerScreen) return prayerScreen;

  // ── Words ──────────────────────────────────────────────────────────────────
  const palette = eidPalette(type, isLight);
  const { name, arabic, icon, before, after } = EIDS[type];
  const slug = mosque.slug ?? widget?.mosque.slug;
  const logoUrl = widget?.mosque.logoUrl ?? mosque.logoUrl;
  const city = widget?.mosque.city ?? mosque.city;
  const paymentUrl = (widget?.mosque.paymentUrl ?? mosque.paymentUrl)?.trim();
  const sunrise = today && applyAdhanOffset(today.shuruq, offsets.shuruq);
  const dayText = (day: Date, options?: Intl.DateTimeFormatOptions) =>
    day.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", ...options });
  const hijri = hijriDate(applyHijriAdjust(shown, hijriAdjust));
  const quiet = { color: palette.textSecondary };
  const showsHijri = display?.hijriDate !== false;
  const showsWeather = display?.temperature !== false && weather.temp !== null;
  // What the logo, the clock, the dates and the weather leave for the mosque's name on a wide screen.
  const nameRoom = 50 - (showsHijri ? 13.5 : 0) - (showsWeather ? 11 : 0);

  const jumuah = shown.getDay() === 5 ? jumuahTimes(config?.jumua, daily.find((p) => p.key === "dhuhr")?.adhan) : [];
  const showFooter = display?.footer !== false;
  const notes = eidNotes(type, settings, prayers, eidNow);
  const lines: string[] = showFooter
    ? [
        ...(isEid && takbirNow(type, prayers, eidNow) ? [TAKBIR] : []),
        ...notes,
        ...(jumuah.length ? [`Jumu'ah today at ${jumuah.map((t) => timeLabel(t, is24h)).join(" and ")}`] : []),
        ...(!isEid ? before : toCome || praying ? [] : after),
        ...(widget?.flashMessages ?? []).map((m) => m.content),
      ]
    : notes;
  const stays = lines.map((l) => (l === TAKBIR ? TAKBIR_SECS : l.length < LINE_LETTERS ? LINE_SECS : tickerSeconds(l)));
  const line = lines[turnOf(stays, epochSec)];

  const clock = fmtTime(wallTime(shown), is24h);

  let waitLabel = "Next prayer";
  let wait: ReactNode = <NicheName>{name}</NicheName>;
  if (!isEid) {
    waitLabel = name;
    const eidDay = dayText(new Date(now.getFullYear(), now.getMonth(), now.getDate() + until));
    wait = (
      <>
        <p className="font-semibold" style={{ fontSize: u(fitSize(eidDay, NICHE_LINE)), lineHeight: 1.2 }}>
          {eidDay}
        </p>
        {until === 1 ? (
          <p className="font-semibold" style={{ fontSize: u(5), lineHeight: 1.4, color: palette.gold }}>
            Tomorrow
          </p>
        ) : (
          <p className="eid-digits font-semibold" style={{ "--parts": 1, color: palette.gold } as CSSProperties}>
            <EidNumber digits={String(until)} unit="days to go" />
          </p>
        )}
      </>
    );
  } else if (praying) {
    waitLabel = "Prayer now";
    wait = (
      <>
        <NicheName>{praying.order ? `${praying.order} Eid prayer` : "Eid prayer"}</NicheName>
        <p className="font-semibold" style={{ fontSize: u(4.4), lineHeight: 1.2, color: palette.accent }}>
          Praying now
        </p>
        <NicheText>Please silence your phone</NicheText>
      </>
    );
  } else if (waiting) {
    const { eid: eidPrayer, daily: prayer, secondsUntil } = waiting;
    wait = (
      <>
        <NicheName>
          {prayer?.label ?? (eidPrayer?.order ? `${eidPrayer.order} Eid prayer` : "Eid prayer")}
          {prayer && (
            <span lang="ar" className="font-arabic font-bold" style={{ marginLeft: "0.4em", color: palette.gold }}>
              {shownDaily.find((p) => p.key === prayer.key)?.arabic}
            </span>
          )}
        </NicheName>
        <NicheText>{eidPrayer ? "begins in" : prayer?.isTomorrow ? "tomorrow, adhan in" : "adhan in"}</NicheText>
        <EidCountdown seconds={secondsUntil} color={palette.gold} />
      </>
    );
  }

  return (
    <div
      style={{ background: palette.bg, color: palette.text }}
      className={cn("kiosk-root eid-screen kiosk-enter select-none", cursorHidden && "cursor-none")}
    >
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none fixed inset-0 -z-10",
          isLight ? "geometric-pattern opacity-50" : "geometric-pattern-dark opacity-60"
        )}
      />
      <KioskControls
        hidden={cursorHidden}
        items={[
          {
            label: `Show ${EIDS[type === "adha" ? "fitr" : "adha"].name}`,
            icon: <Repeat />,
            onClick: () => setOtherEid(type === "adha" ? "fitr" : "adha"),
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

      <header className="eid-head">
        <div className="flex min-w-0 items-center" style={{ gridArea: "brand", gap: u(1.1) }}>
          {display?.logo !== false &&
            (logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="" className="shrink-0 rounded-xl object-contain" style={{ width: u(5), height: u(5) }} />
            ) : (
              <Lottie3DIcon name="mosque" play="still" size={u(5.4)} />
            ))}
          <div className="min-w-0">
            <h1 className="fitted-text font-semibold" style={{ ...nameSize(mosque.name, nameRoom), lineHeight: 1.15 }}>
              <bdi>{mosque.name}</bdi>
            </h1>
            {simulated ? (
              <ScreenLabel>
                Preview: {name}
                {unset && ", sample times"}
              </ScreenLabel>
            ) : pending ? (
              <PendingLabel />
            ) : (
              <p style={{ ...quiet, fontSize: ut(1.6), lineHeight: 1.35 }}>
                {display?.cityName !== false && city}
                {sunrise && `${display?.cityName !== false && city ? ", sunrise" : "Sunrise"} ${timeLabel(sunrise, is24h)}`}
              </p>
            )}
          </div>
        </div>
        {showsWeather && (
          <p
            className="flex items-center justify-self-end font-semibold"
            style={{ gridArea: "sky", gap: u(0.6), fontSize: ut(2.2) }}
          >
            <Lottie3DIcon name={getWeatherLottieIcon(weather.code, weather.isDay)} play="still" size={u(4)} />
            {weather.temp}°{tempUnit}
          </p>
        )}
        <div className="eid-date" style={{ gridArea: "date", lineHeight: 1.4 }}>
          <p className="font-medium" style={{ fontSize: ut(1.9) }}>
            {dayText(shown, { year: "numeric" })}
          </p>
          {showsHijri && (
            <p style={{ fontSize: ut(1.8), color: palette.gold }}>
              {hijri.en}{" "}
              <span lang="ar" className="font-arabic">
                {hijri.ar}
              </span>
            </p>
          )}
        </div>
        {!over && (
          <p className="fitted-text leading-none" style={{ gridArea: "clock", ...sized(5.4, 5.4) }}>
            <TimeText time={wallTime(shown)} is24h={is24h} className="font-semibold" />
          </p>
        )}
      </header>

      <div className="eid-title font-semibold">
        <Lottie3DIcon name={icon} play="still" size={u(4.6)} />
        <h2>{isEid ? `${name} Mubarak` : name}</h2>
        <p lang="ar" className="font-arabic font-bold" style={{ color: palette.gold }}>
          {isEid ? `${arabic} المبارك` : arabic}
        </p>
      </div>

      <EidNiche palette={palette} label={waitLabel}>
        {wait}
      </EidNiche>

      <main className="eid-main">
        {over ? (
          <section aria-label="Current time" className="eid-clock">
            {isEid && (
              <div className="eid-wish">
                <p lang="ar" className="font-arabic font-bold" style={{ fontSize: u(3), lineHeight: 1.5, color: palette.gold }}>
                  تَقَبَّلَ اللَّهُ مِنَّا وَمِنْكُمْ
                </p>
                <p style={{ fontSize: ut(2.1) }}>May Allah accept it from us and from you</p>
              </div>
            )}
            <div className="flex items-end font-semibold" style={{ gap: u(1) }}>
              <div className="fitted-text" style={{ ...sized(15.4, 15), lineHeight: 0.84 }}>
                <Digits>{clock.hm}</Digits>
              </div>
              <div className="flex flex-col items-start" style={{ ...quiet, gap: u(0.8) }}>
                {clock.ampm && <span className="font-medium leading-none" style={{ fontSize: u(2.6) }}>{clock.ampm}</span>}
                <span className="font-medium" style={{ fontSize: u(4), lineHeight: 0.84 }}>
                  <Digits>{String(shown.getSeconds()).padStart(2, "0")}</Digits>
                </span>
              </div>
            </div>
            {(prayers.length > 0 || toCome) && (
              <p style={{ ...quiet, fontSize: ut(2) }}>
                {prayers.length ? "The Eid prayers at this mosque have finished" : "The Eid prayer times are not set yet"}
              </p>
            )}
          </section>
        ) : (
          <EidTimes prayers={prayers} isNext={Boolean(waiting?.eid) && isEid} is24h={is24h} palette={palette} />
        )}
      </main>

      {shownDaily.length > 0 && (
        <DayTimes
          prayers={shownDaily}
          nextKey={waiting?.daily?.key}
          passed={(p) => p.key !== nextDaily?.key && timeToSeconds(p.adhan) < secondsOnClock(shown)}
          iqamaEnabled={iqamaEnabled}
          is24h={is24h}
          palette={palette}
        />
      )}

      {(showFooter || line) && (
        <footer className="eid-foot" style={{ borderColor: palette.border, background: palette.footerBg }}>
          {/* Phones cannot open the page before the approval. */}
          {showFooter && (paymentUrl || !pending) && (
            <>
              <span className="eid-qr rounded-lg bg-white">
                <QRCodeSVG
                  value={paymentUrl || `${window.location.origin}/mosques/${slug}/mobile`}
                  bgColor="#ffffff"
                  fgColor="#061611"
                  level="M"
                  className="h-auto w-full"
                />
              </span>
              <span style={{ ...quiet, gridArea: "label", fontSize: ut(1.4) }}>
                {!paymentUrl ? <BrandSign size={2.4} palette={palette} /> : type === "fitr" && toCome ? "Scan to give Fitrana" : "Scan to give Sadaqah"}
              </span>
            </>
          )}
          <div key={line} className="eid-line kiosk-slide-fade font-medium">
            {line === TAKBIR ? (
              <p
                lang="ar"
                dir="rtl"
                className="fitted-text font-arabic font-bold"
                // The vowel marks reach high above the letters.
                style={{ ...sized(offlineNote ? 1.9 : 2.4, 1.9), lineHeight: 1.6, paddingTop: "0.12em" }}
              >
                {line}
              </p>
            ) : (
              line && (
                <div dir="auto" className="fitted-text overflow-hidden" style={{ ...lineSize(line, Boolean(offlineNote)), lineHeight: 1.4 }}>
                  <KioskTicker text={line} limit={LINE_LETTERS} />
                </div>
              )
            )}
          </div>
          {offlineNote && <span style={{ ...quiet, gridArea: "note", fontSize: ut(1.4) }}>{offlineNote}</span>}
        </footer>
      )}

      <KioskShortcutsModal
        open={showShortcutsHelp}
        onClose={() => setShowShortcutsHelp(false)}
        surfaceLabel="Eid display"
      />
    </div>
  );
}

const nameSize = (name: string, room: number) =>
  sized(
    fitSize(name, { width: room, height: 3.5, max: 2.7, lineHeight: 1.15 }),
    fitSize(name, { width: 30, height: 3.5, max: 2.7, lineHeight: 1.15 })
  );

function lineSize(line: string, offline: boolean) {
  if (line.length >= LINE_LETTERS) {
    const still = fitSize(line, { width: 34, height: 6.4, max: 2.2, lineHeight: 1.4, giveUp: 0.1 });
    return { ...sized(2.2, 2.2), "--still": still } as CSSProperties;
  }
  return sized(
    fitSize(line, { width: offline ? 54 : 70, height: 3.4, max: 2.3, lineHeight: 1.4 }),
    fitSize(line, { width: 34, height: 6.2, max: 2.2, lineHeight: 1.4 })
  );
}

const NICHE_LINE = { width: 26, height: 4, max: 3.1, lineHeight: 1.2 };

const NicheName = ({ children }: { children: ReactNode }) => (
  <p className="font-semibold" style={{ fontSize: u(3.1), lineHeight: 1.2 }}>
    {children}
  </p>
);

const NicheText = ({ children }: { children: ReactNode }) => (
  <p style={{ fontSize: u(2), lineHeight: 1.25, opacity: 0.85 }}>{children}</p>
);
