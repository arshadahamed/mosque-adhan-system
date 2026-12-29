"use client";

import { Fragment, useState, type CSSProperties } from "react";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { adhanScene } from "@/lib/adhan-scene";
import {
  iqamahDigits,
  timeToSeconds,
  type JumuahMoment,
  type KioskPhaseResult,
  type PrayerPhaseInput,
} from "@/lib/display-utils";
import { fitSize } from "@/lib/jumuah";
import { cn } from "@/lib/utils";
import { GOLD, GREEN, INK, Screen, UrgentBar, type MomentProps } from "./kiosk-notice";
import { Digits, MihrabArch, TimeText } from "./kiosk-primitives";
import { COLON_WIDTH, DIGIT_WIDTH, fmtTime, POST_PRAYER_ADHKAR, u, ut, type PrayerEntry } from "./kiosk-theme";
import { TaraweehOverlay } from "./taraweeh-overlay";

const NICHE = { gold: GOLD, isLight: false, cardBg: "rgba(4, 16, 11, 0.55)" };

type MomentPrayer = Omit<PrayerEntry, "iqamaTag"> & Pick<PrayerPhaseInput, "prayedHere">;

/** The full-screen moment for a phase, or null while the layout's own board shows. */
export function phaseScreen(state: KioskPhaseResult<MomentPrayer>, props: MomentProps) {
  const { mode, prayer, jumuah, taraweeh } = state;
  if (jumuah) return <JumuaOverlay jumuah={jumuah} {...props} />;
  if (taraweeh) return <TaraweehOverlay moment={taraweeh} {...props} />;
  if (!prayer) return null;
  switch (mode) {
    case "ADHAN_CALLING":
      return <AdhanCallingOverlay prayer={prayer} {...props} />;
    case "IQAMAH_COUNTDOWN":
      return <IqamahOverlay state={state} {...props} />;
    case "SILENCE":
      return <SilenceOverlay prayer={prayer} />;
    case "PRAYER_DARK":
      return <PrayerDarkOverlay prayer={prayer} />;
    case "POST_PRAYER_DHIKR":
      return <PostPrayerDhikrOverlay prayer={prayer} />;
    default:
      return null;
  }
}

export function AdhanCallingOverlay({
  prayer,
  is24h,
  alert,
  simulated,
}: MomentProps & { prayer: MomentPrayer }) {
  const { film, still, ground } = adhanScene(prayer.key);
  return (
    <Screen
      className="adhan-screen"
      style={{ "--ground": ground, background: "var(--ground)", padding: 0 } as CSSProperties}
      pattern={false}
      simulated={simulated && "Adhan"}
    >
      <AdhanScene key={film} film={film} still={still} />
      {/* The place of the scene is fixed, so the words keep to its left on Arabic pages too. */}
      <div dir="ltr" className="adhan-words text-start">
        <h1 className="adhan-name font-semibold leading-none" style={{ fontSize: u(7.6) }}>
          {prayer.label}
          <span className="font-arabic font-bold" style={{ color: GOLD, fontSize: "1.18em", lineHeight: 1.1 }}>
            {prayer.arabic}
          </span>
        </h1>
        {/* Set in a little, because larger letters carry more space on their left */}
        <p style={{ fontSize: ut(2.9), lineHeight: 1.3, marginLeft: u(0.36), color: "rgba(247,243,234,0.86)" }}>
          The adhan is being called
        </p>
        <div className="adhan-times font-semibold" style={{ fontSize: u(15.8), marginTop: u(3.6) }}>
          <AdhanTime label="Adhan" color={GOLD} time={prayer.adhan} is24h={is24h} />
          {prayer.hasIqamah && prayer.prayedHere !== false && (
            <AdhanTime label="Iqamah" color={GREEN} time={prayer.iqamaTime} is24h={is24h} />
          )}
        </div>
      </div>
      {alert && (
        <UrgentBar className="relative self-stretch" style={{ fontSize: ut(alert.length > 120 ? 2.3 : 3) }}>
          {alert}
        </UrgentBar>
      )}
    </Screen>
  );
}

/** Shows the still until the film plays, and for good where a film cannot or should not play. */
function AdhanScene({ film, still }: { film: string; still: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <div className="adhan-scene" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={still} alt="" />
      <video
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        tabIndex={-1}
        onPlaying={() => setPlaying(true)}
        className="transition-opacity duration-700"
        style={{ opacity: playing ? 1 : 0 }}
      >
        <source src={film} type="video/mp4" media="(prefers-reduced-motion: no-preference)" />
      </video>
    </div>
  );
}

/** A very large time. Its label stands beside it, right above AM or PM. */
function AdhanTime({ label, color, time, is24h }: { label: string; color: string; time: string; is24h: boolean }) {
  const { hm, ampm } = fmtTime(time, is24h);
  return (
    <p className="adhan-time">
      <span
        className="self-end font-medium"
        style={{ color, fontSize: ut(3.5), gridArea: ampm ? "label" : "end", marginBottom: ampm && u(1.7) }}
      >
        {label}
      </span>
      <span style={{ gridArea: "time" }}>{hm}</span>
      {ampm && (
        <span className="font-medium" style={{ fontSize: ut(3.9), gridArea: "end", opacity: 0.8 }}>
          {ampm}
        </span>
      )}
    </p>
  );
}

export function IqamahOverlay({
  state,
  is24h,
  alert,
  simulated,
}: MomentProps & { state: KioskPhaseResult<MomentPrayer> }) {
  const p = state.prayer!;
  const secs = state.secondsUntilIqamah ?? 0;
  const day = 86_400;
  const wait = (timeToSeconds(p.iqamaTime) - timeToSeconds(p.adhan) + day) % day;
  const elapsed = Math.max(0, Math.min(1, 1 - secs / Math.max(60, wait)));

  const parts = iqamahDigits(secs);
  const lastMinute = parts.length === 1;
  const accent = lastMinute ? GOLD : GREEN;
  // One digit is given the room of two, so the size holds from 59 down to 1.
  const widths = parts.map((part) => Math.max(2, part.digits.length) * DIGIT_WIDTH);
  const size = {
    "--line": widths.reduce((sum, w) => sum + w) + (parts.length - 1) * COLON_WIDTH,
    "--pair": Math.max(...widths),
    "--cap": lastMinute ? 40 : 35,
  } as CSSProperties;

  return (
    <Screen alert={alert} simulated={simulated && "Iqamah countdown"}>
      <div
        className="relative z-10 flex w-full flex-1 flex-col items-center justify-evenly"
        style={{ gap: u(1.4) }}
      >
        <div className="notice-head flex items-center justify-center" style={{ gap: u(1.8) }}>
          <Lottie3DIcon name="hourglass" size={u(7)} />
          <p className="flex items-center font-semibold leading-none" style={{ fontSize: u(5), gap: "0.3em" }}>
            {p.label}
            <span className="font-arabic font-bold" style={{ color: GOLD }}>
              {p.arabic}
            </span>
          </p>
          <p className="leading-none" style={{ fontSize: u(4.2), color: "rgba(247,243,234,0.86)" }}>
            Iqamah in
          </p>
        </div>

        <div
          key={lastMinute ? "last-minute" : "minutes"}
          role="timer"
          className="iqamah-digits kiosk-enter font-semibold"
          style={{ ...size, color: lastMinute ? GOLD : INK }}
        >
          {parts.map((part, i) => (
            <Fragment key={part.unit}>
              {i > 0 && (
                <span aria-hidden="true" className="iqamah-colon text-center" style={{ width: `${COLON_WIDTH}em` }}>
                  :
                </span>
              )}
              <span className="flex flex-col items-center">
                <Digits>{part.digits}</Digits>
                <span
                  className="font-medium"
                  style={{ fontSize: ut(2.6), lineHeight: 1.2, marginTop: u(0.8), color: "rgba(247,243,234,0.72)" }}
                >
                  {part.unit}
                </span>
              </span>
            </Fragment>
          ))}
        </div>

        <div className="iqamah-track" style={{ gap: u(2.2), maxWidth: u(92) }}>
          <span style={{ fontSize: ut(2.3), color: "rgba(247,243,234,0.8)" }}>
            Adhan <TimeText time={p.adhan} is24h={is24h} className="font-semibold" />
          </span>
          <span
            className="iqamah-bar overflow-hidden rounded-full"
            style={{ height: u(0.9), background: "rgba(247,243,234,0.16)" }}
          >
            <span
              className="block h-full w-full origin-left rounded-full transition-transform duration-1000 ease-linear"
              style={{ background: accent, transform: `scaleX(${elapsed})` }}
            />
          </span>
          <span style={{ fontSize: ut(3.2), color: accent }}>
            Iqamah <TimeText time={p.iqamaTime} is24h={is24h} className="font-semibold" />
          </span>
        </div>

        <p
          className="text-balance"
          style={{ fontSize: ut(2.3), color: lastMinute ? INK : "rgba(247,243,234,0.8)" }}
        >
          {lastMinute ? "Straighten your rows and stand shoulder to shoulder" : "Please silence your phone"}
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
  prayer?: MomentPrayer;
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

/** A topic stays a little smaller than the khateeb's name, unless the name is a very long one. */
const topicMax = (nameSize: number) => Math.min(7, Math.max(5, nameSize * 0.85));

/** Sizes for text that fills its part of the screen, so it reads from the back of the hall. */
function fill(text: string, wide: { height: number; max: number }, tall: { height: number; max: number }) {
  const lineHeight = /\p{Script=Arabic}/u.test(text) ? 1.45 : 1.15;
  return {
    wide: fitSize(text, { width: 92, lineHeight, ...wide }),
    tall: fitSize(text, { width: 48, lineHeight, ...tall }),
    lineHeight,
  };
}

function JumuahLine({ label, text, size, color }: { label: string; text: string; size: ReturnType<typeof fill>; color?: string }) {
  const arabic = /^\P{L}*\p{Script=Arabic}/u.test(text);
  return (
    <div className="w-full">
      <p style={{ fontSize: ut(2.4), color: "rgba(247,243,234,0.75)" }}>{label}</p>
      <p
        dir="auto"
        className={cn("fitted-text text-balance font-semibold", arabic && "font-arabic")}
        style={{ "--wide": size.wide, "--tall": size.tall, lineHeight: size.lineHeight, color } as CSSProperties}
      >
        {/* The word joiner keeps a name such as Al-Azhari on one line. */}
        {text.replaceAll("-", "-\u2060")}
      </p>
    </div>
  );
}

const JUMUAH_TITLE = (
  <>
    Jumu&apos;ah{" "}
    <span className="font-arabic font-bold" style={{ color: GOLD }}>
      الجمعة
    </span>
  </>
);

/** Before the khutbah, a reminder; during it, a dark and still screen with the time in large digits. */
export function JumuaOverlay({
  jumuah,
  mosqueName,
  is24h,
  alert,
  simulated,
}: MomentProps & { jumuah: JumuahMoment }) {
  const { phase, time, speaker } = jumuah;
  if (phase === "during") return <KhutbahOverlay jumuah={jumuah} is24h={is24h} simulated={simulated} />;
  const preview = simulated && "Before Jumu'ah";

  if (speaker) {
    const { khateeb, topic } = speaker;
    // Heights in `u` that leave room for the rest; an urgent message needs some of it.
    const name = alert
      ? fill(khateeb, { height: 14, max: 12 }, { height: 28, max: 12 })
      : topic
        ? fill(khateeb, { height: 20, max: 12 }, { height: 34, max: 12 })
        : fill(khateeb, { height: 33, max: 14 }, { height: 60, max: 14 });
    return (
      <Screen simulated={preview}>
        <div className="relative z-10 flex w-full flex-1 flex-col items-center justify-evenly" style={{ gap: u(0.6) }}>
          <div className="notice-head flex items-center justify-center" style={{ gap: u(2.2), minHeight: u(8) }}>
            <Lottie3DIcon name="mosque" size={u(8)} />
            <p className="font-semibold leading-none" style={{ fontSize: u(5) }}>
              {JUMUAH_TITLE}
            </p>
            <TimeText time={time} is24h={is24h} className="font-semibold" style={{ fontSize: u(8), color: GREEN }} />
          </div>
          <JumuahLine label="Khateeb" text={khateeb} size={name} />
          {topic && (
            <JumuahLine
              label="Topic"
              text={topic}
              color={GOLD}
              size={fill(
                topic,
                { height: alert ? 9 : 13, max: topicMax(name.wide) },
                { height: alert ? 18 : 24, max: topicMax(name.tall) }
              )}
            />
          )}
          {!alert && (
            <p className="text-balance" style={{ fontSize: ut(2.5), color: "rgba(247,243,234,0.75)" }}>
              The khutbah begins soon. Please silence your phone.
            </p>
          )}
        </div>
        {alert && (
          <UrgentBar className="relative self-stretch" style={{ margin: `${u(0.6)} ${u(-4)} ${u(-2)}` }}>
            {alert}
          </UrgentBar>
        )}
      </Screen>
    );
  }

  return (
    <Screen alert={alert} simulated={preview}>
      <MihrabArch
        palette={NICHE}
        className="z-10"
        style={{ width: `min(calc(var(--w) * 92), ${u(58)})`, height: u(52) }}
      >
        <div
          className="flex h-full flex-col items-center justify-center"
          style={{ padding: `${u(7)} ${u(5)} 0`, gap: u(1.2) }}
        >
          <Lottie3DIcon name="mosque" size={u(10)} />
          <p style={{ fontSize: ut(1.7), color: "rgba(247,243,234,0.8)" }}>{mosqueName}</p>
          <h1 className="font-semibold leading-none" style={{ fontSize: u(5) }}>
            {JUMUAH_TITLE}
          </h1>
          <TimeText time={time} is24h={is24h} className="font-semibold" style={{ fontSize: u(9), color: GREEN }} />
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

/** During the khutbah and prayer: the time, as large as the khateeb and topic leave room for. */
function KhutbahOverlay({
  jumuah,
  is24h,
  simulated,
}: Pick<MomentProps, "is24h" | "simulated"> & { jumuah: JumuahMoment }) {
  const { clock, speaker } = jumuah;
  const topic = speaker?.topic ?? "";
  const topicSize = (height: number) => fill(topic, { height, max: 7 }, { height: 22, max: 7 });
  // A topic that is small on one line gets a second and third, and the clock gives up some height.
  const long = topicSize(8.2).wide < 4.6;
  return (
    <Screen background="#020403" pattern={false} simulated={simulated && "During Jumu'ah"}>
      <div
        className="relative z-10 flex w-full flex-1 flex-col items-center justify-evenly"
        style={{ gap: u(0.6), opacity: 0.86 }}
      >
        <div className="notice-head flex items-center justify-center" style={{ gap: `${u(1.4)} ${u(2.6)}` }}>
          <p className="font-semibold leading-none" style={{ fontSize: u(4.4) }}>
            {JUMUAH_TITLE}
          </p>
          <p className="leading-none" style={{ fontSize: u(3.4), color: "rgba(247,243,234,0.8)" }}>
            Please listen quietly
          </p>
        </div>
        <HugeClock time={clock} is24h={is24h} max={!speaker ? 32 : !topic ? 30 : long ? 21 : 26} />
        {!speaker && (
          <p className="text-balance" style={{ fontSize: ut(3.8), lineHeight: 1.25 }}>
            The khutbah and Friday prayer are in progress
          </p>
        )}
        {speaker && (
          <JumuahLine
            label="Khateeb"
            text={speaker.khateeb}
            size={
              topic
                ? fill(speaker.khateeb, { height: 10, max: 8.6 }, { height: 28, max: 10 })
                : fill(speaker.khateeb, { height: 17, max: 12 }, { height: 46, max: 10 })
            }
          />
        )}
        {topic && <JumuahLine label="Topic" text={topic} color={GOLD} size={topicSize(long ? 13 : 8.2)} />}
      </div>
    </Screen>
  );
}

/** The time of day, as wide as the screen. It has no seconds, so it changes once a minute. */
function HugeClock({ time, is24h, max }: { time: string; is24h: boolean; max: number }) {
  const { hm, ampm } = fmtTime(time, is24h);
  const width = 4 * DIGIT_WIDTH + COLON_WIDTH + (ampm ? 0.48 : 0);
  return (
    <p
      className="whitespace-nowrap font-semibold"
      style={{ fontSize: `min(${u(max)}, calc(var(--w) * ${(92 / width).toFixed(2)}))`, lineHeight: 0.74 }}
    >
      <span className="sr-only">Time now </span>
      <Digits>{hm}</Digits>
      {ampm && (
        <span className="font-medium opacity-75" style={{ fontSize: "0.28em", marginLeft: "0.3em" }}>
          {ampm}
        </span>
      )}
    </p>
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
