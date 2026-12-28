"use client";

import type { ReactNode } from "react";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { timeToSeconds, type KioskPhaseResult } from "@/lib/display-utils";
import { Digits, MihrabArch, TimeText } from "./kiosk-primitives";
import { POST_PRAYER_ADHKAR, u, ut, type PrayerEntry } from "./kiosk-theme";

// The moments around prayer always use the night palette: the hall is dimmed and still.
const INK = "#f7f3ea";
const GOLD = "#e8c677";
const GREEN = "#5fd6a4";
const NIGHT = "radial-gradient(ellipse at 50% 0%, #10402f 0%, #07170f 55%, #030806 100%)";
const NICHE = { gold: GOLD, isLight: false, cardBg: "rgba(4, 16, 11, 0.55)" };

function Screen({
  children,
  background = NIGHT,
  pattern = true,
  simulated,
}: {
  children: ReactNode;
  background?: string;
  pattern?: boolean;
  /** Name of the screen, shown only when an admin is previewing it. */
  simulated?: string | false;
}) {
  return (
    <div
      className="kiosk-root kiosk-notice kiosk-enter fixed inset-0 z-[200] flex flex-col items-center justify-center overflow-hidden text-center"
      style={{ background, color: INK, padding: `${u(2)} ${u(4)}` }}
    >
      {pattern && (
        <div className="geometric-pattern-dark pointer-events-none absolute inset-0 opacity-60" />
      )}
      {simulated && (
        <div className="absolute left-1/2 top-5 z-[210] -translate-x-1/2 rounded-full bg-amber-300 px-5 py-2 text-sm font-semibold text-black">
          Preview: {simulated}
        </div>
      )}
      {children}
    </div>
  );
}

function PrayerName({ prayer, size }: { prayer: PrayerEntry; size: number }) {
  return (
    <>
      <div
        className="font-arabic font-bold"
        style={{ color: GOLD, fontSize: u(size), lineHeight: 1.35 }}
      >
        {prayer.arabic}
      </div>
      <div className="font-semibold leading-none" style={{ fontSize: u(size * 0.62) }}>
        {prayer.label}
      </div>
    </>
  );
}

export function AdhanCallingOverlay({
  prayer,
  is24h,
  iqama24h,
  simulated,
}: {
  prayer: PrayerEntry;
  is24h: boolean;
  iqama24h: boolean;
  simulated?: boolean;
}) {
  return (
    <Screen simulated={simulated && "Adhan"}>
      <MihrabArch
        palette={NICHE}
        className="z-10"
        style={{ width: `min(92vw, ${u(54)})`, height: `min(94vh, ${u(52)})` }}
      >
        <div
          className="flex h-full flex-col items-center justify-center"
          style={{ paddingTop: u(7), gap: u(1.4) }}
        >
          <Lottie3DIcon name="adhan" size={u(10)} />
          <PrayerName prayer={prayer} size={6.4} />
          <p style={{ fontSize: ut(2), color: "rgba(247,243,234,0.82)" }}>The adhan is being called</p>
          <div className="flex items-start justify-center" style={{ gap: u(5), marginTop: u(0.6) }}>
            <LabelledTime label="Adhan" color={GOLD} time={prayer.adhan} is24h={is24h} />
            {prayer.hasIqamah && (
              <LabelledTime label="Iqamah" color={GREEN} time={prayer.iqamaTime} is24h={iqama24h} />
            )}
          </div>
        </div>
      </MihrabArch>
    </Screen>
  );
}

function LabelledTime({
  label,
  color,
  time,
  is24h,
}: {
  label: string;
  color: string;
  time: string;
  is24h: boolean;
}) {
  return (
    <div className="flex flex-col items-center" style={{ gap: u(0.7) }}>
      <span className="font-medium" style={{ color, fontSize: ut(1.5) }}>
        {label}
      </span>
      <TimeText time={time} is24h={is24h} className="font-semibold" style={{ fontSize: u(4.6) }} />
    </div>
  );
}

export function IqamahOverlay({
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
  const total = Math.max(60, timeToSeconds(p.iqamaTime) - timeToSeconds(p.adhan));
  const remaining = Math.max(0, Math.min(1, secs / total));
  const mm = String(Math.floor(secs / 60)).padStart(2, "0");
  const ss = String(secs % 60).padStart(2, "0");
  const soon = secs <= 30;

  return (
    <Screen simulated={simulated && "Iqamah countdown"}>
      <div className="relative z-10 flex w-full flex-col items-center" style={{ gap: u(1.6) }}>
        <div className="flex items-center" style={{ gap: u(2) }}>
          <Lottie3DIcon name="hourglass" size={u(8)} />
          <div className="text-left">
            <div className="font-semibold leading-tight" style={{ fontSize: u(3.6) }}>
              {p.label}{" "}
              <span className="font-arabic font-bold" style={{ color: GOLD }}>
                {p.arabic}
              </span>
            </div>
            <div style={{ fontSize: ut(2), color: soon ? GOLD : "rgba(247,243,234,0.8)" }}>
              {soon ? "Iqamah is about to begin" : "Iqamah in"}
            </div>
          </div>
        </div>
        <div
          className="font-semibold"
          style={{ fontSize: u(24), lineHeight: 1, color: soon ? GOLD : INK }}
        >
          <Digits>{`${mm}:${ss}`}</Digits>
        </div>
        <div
          className="w-full overflow-hidden rounded-full"
          style={{ maxWidth: u(62), height: u(0.7), background: "rgba(247,243,234,0.14)" }}
        >
          <div
            className="h-full w-full origin-left rounded-full transition-transform duration-1000 ease-linear"
            style={{ background: soon ? GOLD : GREEN, transform: `scaleX(${remaining})` }}
          />
        </div>
        <div className="flex" style={{ gap: u(4), fontSize: ut(1.9) }}>
          <span style={{ color: "rgba(247,243,234,0.8)" }}>
            Adhan <TimeText time={p.adhan} is24h={is24h} className="font-semibold" />
          </span>
          <span style={{ color: GREEN }}>
            Iqamah <TimeText time={p.iqamaTime} is24h={iqama24h} className="font-semibold" />
          </span>
        </div>
        <p style={{ fontSize: ut(1.7), color: "rgba(247,243,234,0.72)" }}>
          Straighten your rows and stand shoulder to shoulder
        </p>
      </div>
    </Screen>
  );
}

export function SilenceOverlay({
  prayer,
  simulated,
}: {
  prayer?: Pick<PrayerEntry, "label" | "arabic">;
  simulated?: boolean;
}) {
  return (
    <Screen background="#030605" pattern={false} simulated={simulated && "Silence phones"}>
      <Lottie3DIcon name="silence-phone" size={u(18)} />
      <h1 className="font-semibold" style={{ fontSize: u(6), lineHeight: 1.1, marginTop: u(2) }}>
        Please silence your phone
      </h1>
      {prayer && (
        <p style={{ fontSize: ut(2.4), color: GOLD, marginTop: u(1.2) }}>
          {prayer.label} prayer is beginning
        </p>
      )}
      <p
        className="font-arabic"
        style={{ fontSize: u(2.8), color: "rgba(247,243,234,0.75)", marginTop: u(1.6) }}
      >
        أَقِيمُوا الصُّفُوفَ وَسُدُّوا الْخَلَلَ
      </p>
    </Screen>
  );
}

/** Nearly black and motionless, so nothing draws the eye during prayer. */
export function PrayerDarkOverlay({
  prayer,
  simulated,
}: {
  prayer?: Pick<PrayerEntry, "label" | "arabic">;
  simulated?: boolean;
}) {
  return (
    <Screen background="#010202" pattern={false} simulated={simulated && "Dark during prayer"}>
      {prayer && (
        <div
          className="font-arabic font-bold"
          style={{ fontSize: u(6), lineHeight: 1.4, color: "rgba(232,198,119,0.3)" }}
        >
          {prayer.arabic}
        </div>
      )}
      <p style={{ fontSize: ut(1.7), color: "rgba(247,243,234,0.3)" }}>
        {prayer ? `${prayer.label} prayer in progress` : "Prayer in progress"}
      </p>
    </Screen>
  );
}

export function PostPrayerDhikrOverlay({
  prayer,
  simulated,
}: {
  prayer?: PrayerEntry;
  simulated?: boolean;
}) {
  return (
    <Screen simulated={simulated && "Dhikr after prayer"}>
      <div className="relative z-10 flex flex-col items-center" style={{ gap: u(1) }}>
        <Lottie3DIcon name="tasbih" size={u(8)} />
        <h1 className="font-medium" style={{ fontSize: ut(1.9), color: GREEN }}>
          Remembrance after {prayer?.label ?? "prayer"}
        </h1>
        <div style={{ maxWidth: u(76) }}>
          {POST_PRAYER_ADHKAR.map((d, i) => (
            <div
              key={d.arabic}
              style={{
                padding: `${u(1.5)} 0`,
                borderTop: i ? "1px solid rgba(232,198,119,0.24)" : undefined,
              }}
            >
              <p className="font-arabic font-bold" style={{ fontSize: u(2.9), lineHeight: 1.7, color: GOLD }}>
                {d.arabic}
              </p>
              <p style={{ fontSize: ut(1.45), color: "rgba(247,243,234,0.82)" }}>{d.english}</p>
            </div>
          ))}
        </div>
      </div>
    </Screen>
  );
}

export function JumuaOverlay({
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
  if (!isPre) {
    return (
      <Screen background="#020403" pattern={false} simulated={simulated && "During Jumu'ah"}>
        <p className="font-arabic font-bold" style={{ fontSize: u(7), lineHeight: 1.4, color: GOLD }}>
          الجمعة
        </p>
        <p style={{ fontSize: ut(2.6) }}>The khutbah and Friday prayer are in progress</p>
        <p style={{ fontSize: ut(1.6), color: "rgba(247,243,234,0.65)", marginTop: u(1) }}>
          Please listen quietly
        </p>
      </Screen>
    );
  }
  return (
    <Screen simulated={simulated && "Before Jumu'ah"}>
      <MihrabArch
        palette={NICHE}
        className="z-10"
        style={{ width: `min(92vw, ${u(58)})`, height: `min(94vh, ${u(52)})` }}
      >
        <div
          className="flex h-full flex-col items-center justify-center"
          style={{ padding: `${u(7)} ${u(5)} 0`, gap: u(1.2) }}
        >
          <Lottie3DIcon name="mosque" size={u(10)} />
          <p style={{ fontSize: ut(1.7), color: "rgba(247,243,234,0.8)" }}>{mosqueName}</p>
          <h1 className="font-semibold leading-none" style={{ fontSize: u(5) }}>
            Jumu&apos;ah{" "}
            <span className="font-arabic font-bold" style={{ color: GOLD }}>
              الجمعة
            </span>
          </h1>
          {jumuaTime && (
            <TimeText time={jumuaTime} is24h={is24h} className="font-semibold" style={{ fontSize: u(9), color: GREEN }} />
          )}
          <p style={{ fontSize: ut(1.5), lineHeight: 1.5, color: "rgba(247,243,234,0.8)" }}>
            “When the call is proclaimed for prayer on Friday, hasten to the remembrance of Allah.”
            <br />
            Al-Jumu&apos;ah 62:9
          </p>
        </div>
      </MihrabArch>
    </Screen>
  );
}

export function FlashBroadcastOverlay({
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
    <Screen simulated={simulated && "Flash message"}>
      <div className="relative z-10 flex flex-col items-center" style={{ gap: u(2), maxWidth: u(80) }}>
        <Lottie3DIcon name="megaphone" size={u(12)} />
        <p
          key={message}
          className="kiosk-slide-fade text-balance font-semibold"
          style={{ fontSize: message.length > 140 ? u(3.4) : u(5), lineHeight: 1.25 }}
        >
          {message}
        </p>
        {total > 1 && (
          <p style={{ fontSize: ut(1.5), color: GOLD }}>
            {current} of {total}
          </p>
        )}
      </div>
    </Screen>
  );
}
