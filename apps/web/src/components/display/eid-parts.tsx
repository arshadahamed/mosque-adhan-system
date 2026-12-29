import type { CSSProperties, ReactNode } from "react";
import { countdownParts, type EidPrayer } from "@/lib/eid";
import type { EidType } from "@/lib/display-utils";
import { fitSize, type TextBox } from "@/lib/jumuah";
import { RAMADAN_PICTURES } from "@/lib/ramadan-scene";
import { Digits, MihrabArch, TimeText } from "./kiosk-primitives";
import { u, type PrayerEntry } from "./kiosk-theme";

export interface EidPalette {
  isLight: boolean;
  bg: string;
  text: string;
  textSecondary: string;
  gold: string;
  /** Text on a gold ground. */
  onGold: string;
  accent: string;
  cardBg: string;
  border: string;
  footerBg: string;
}

/** Emerald for Eid al-Fitr and burgundy for Eid al-Adha, or ivory for both. Iqamah times are always green. */
export function eidPalette(type: EidType, isLight: boolean): EidPalette {
  if (isLight)
    return {
      isLight,
      bg: "radial-gradient(ellipse at 50% 0%, #fffdf7 0%, #f7f0e0 55%, #e8dcc2 100%)",
      text: "#15211b",
      textSecondary: "#4c5a53",
      gold: "#8a5d0c",
      onGold: "#ffffff",
      accent: "#0b6e4f",
      cardBg: "rgba(255, 253, 248, 0.88)",
      border: "rgba(138, 93, 12, 0.32)",
      footerBg: "rgba(250, 244, 231, 0.96)",
    };
  const dark = { isLight, textSecondary: "rgba(253, 249, 240, 0.8)", onGold: "#17130a", accent: "#34d399" };
  if (type === "adha")
    return {
      ...dark,
      bg: "radial-gradient(ellipse at 50% 8%, #471923 0%, #1d090f 56%, #0a0406 100%)",
      text: "#fdf8ee",
      gold: "#f4ce72",
      cardBg: "rgba(32, 11, 17, 0.8)",
      border: "rgba(244, 206, 114, 0.3)",
      footerBg: "rgba(18, 6, 9, 0.94)",
    };
  return {
    ...dark,
    bg: "radial-gradient(ellipse at 50% 8%, #0d4b35 0%, #051f16 56%, #020c08 100%)",
    text: "#fdf9f0",
    gold: "#f2cc6c",
    cardBg: "rgba(6, 28, 20, 0.8)",
    border: "rgba(242, 204, 108, 0.3)",
    footerBg: "rgba(3, 15, 10, 0.94)",
  };
}

/** The size of a text on a wide and on a tall screen. It goes with the class `fitted-text`. */
export const sized = (wide: number, tall: number) => ({ "--wide": wide, "--tall": tall }) as CSSProperties;

/** For a prayer that is over. Its AM or PM would be too pale if it were dimmed once more. */
const dimmed = (opacity: number) => ({ opacity, "--ampm-opacity": 1 }) as CSSProperties;

/** The niche, for whatever the mosque waits for. Its lamp hangs in the middle, or two at its sides when it is low. */
export function EidNiche({ palette, label, children }: { palette: EidPalette; label: string; children: ReactNode }) {
  return (
    <MihrabArch palette={palette} className="eid-niche">
      {["eid-lamp", "eid-lamp eid-lamp-left", "eid-lamp eid-lamp-right"].map((name) => (
        <span key={name} className={name} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={RAMADAN_PICTURES.lantern} alt="" />
        </span>
      ))}
      <section aria-label={label} className="eid-wait">
        {children}
      </section>
    </MihrabArch>
  );
}

/** Hours, minutes and seconds with their names below, as large as the niche allows. */
export function EidCountdown({ seconds, color }: { seconds: number; color: string }) {
  const parts = countdownParts(seconds);
  return (
    <p role="timer" className="eid-digits font-semibold" style={{ "--parts": parts.length, color } as CSSProperties}>
      {parts.map(({ digits, unit }) => (
        <EidNumber key={unit} digits={digits} unit={unit} />
      ))}
    </p>
  );
}

export function EidNumber({ digits, unit }: { digits: string; unit: string }) {
  return (
    <span className="flex flex-col items-center">
      <Digits>{digits}</Digits>
      <span className="font-medium" style={{ fontSize: u(1.9), lineHeight: 1.2, marginTop: u(0.7), opacity: 0.8 }}>
        {unit}
      </span>
    </span>
  );
}

/** For one, two or three prayers: room for the words of each, in units, and the size of its time. */
const ROWS = [
  {
    className: "eid-times-one",
    wide: { width: 55, height: 8.6, max: 3.7 },
    tall: { width: 45, height: 8, max: 3.2 },
    time: { 12: sized(13.6, 11.6), 24: sized(14.8, 14) },
  },
  {
    className: "",
    wide: { width: 28, height: 6.8, max: 2.6 },
    tall: { width: 25, height: 6.6, max: 2.2 },
    time: { 12: sized(8.2, 6.6), 24: sized(9.8, 8) },
  },
  {
    className: "eid-times-three",
    wide: { width: 28, height: 6.6, max: 2.5 },
    tall: { width: 23.4, height: 6.4, max: 2 },
    time: { 12: sized(6.5, 5.6), 24: sized(7.4, 6.8) },
  },
];
const LINE = 1.2;

/** What stands beside a time. A finished prayer needs no place any more, and one that has begun no imam. */
function wordsOf({ state, place, imam }: EidPrayer): string[] {
  if (state === "finished") return ["Finished"];
  const words = state === "now" ? ["Praying now", place] : [place, imam];
  return words.filter((w): w is string => Boolean(w));
}

/** The size of each text in its box. They are all alike, unless one is so long that it would make the rest small. */
function sizesOf(texts: string[], box: Omit<TextBox, "lineHeight">): number[] {
  const own = texts.map((t) => fitSize(t, { ...box, lineHeight: LINE, giveUp: 0.1 }));
  const smallest = Math.min(...own);
  return own.map((size) => (smallest > size * 0.75 ? smallest : size));
}

/** The Eid prayers, each with its time first, then its place and imam. */
export function EidTimes({
  prayers,
  isNext,
  is24h,
  palette,
}: {
  prayers: EidPrayer[];
  /** Whether the next Eid prayer is what the mosque waits for, and not a daily prayer before it. */
  isNext: boolean;
  is24h: boolean;
  palette: EidPalette;
}) {
  const { className, wide, tall, time: timeSize } = ROWS[Math.min(prayers.length, ROWS.length) - 1];
  // Three rows are too low for a line above the words, so there the number stands in front.
  const inFront = prayers.length > 2;
  const nameOf = ({ order }: EidPrayer) => (order && !inFront ? `${order} Eid prayer` : "Eid prayer");
  const texts = prayers.map((p) => wordsOf(p).join("\n") || nameOf(p));
  const wideSizes = sizesOf(texts, wide);
  const tallSizes = sizesOf(texts, tall);
  return (
    <ol aria-label="Eid prayers" className={`eid-times ${className}`}>
      {prayers.map((prayer, i) => {
        const { order, time, state } = prayer;
        const words = wordsOf(prayer);
        const gold = isNext && state === "next";
        const number = order && (
          <span className="eid-order font-medium">
            {order}
            <span className={inFront ? "sr-only" : undefined}> prayer</span>
          </span>
        );
        return (
          <li
            key={i}
            aria-current={gold ? "true" : undefined}
            className="eid-time"
            style={{
              color: gold ? palette.onGold : undefined,
              background: gold
                ? palette.gold
                : state === "now"
                  ? `color-mix(in srgb, ${palette.accent} 16%, ${palette.cardBg})`
                  : palette.cardBg,
              borderColor: gold ? palette.gold : state === "now" ? palette.accent : palette.border,
              ...(state === "finished" && dimmed(0.62)),
            }}
          >
            {inFront && number}
            <span className="eid-hour fitted-text font-semibold" style={timeSize[is24h ? 24 : 12]}>
              <TimeText time={time} is24h={is24h} style={{ lineHeight: "inherit" }} />
            </span>
            <span className="eid-words fitted-text" style={{ ...sized(wideSizes[i], tallSizes[i]), lineHeight: LINE }}>
              {!inFront && words.length > 0 && number}
              {(words.length ? words : [nameOf(prayer)]).map((line, n) => (
                <span
                  key={line}
                  className={`block ${n ? "" : "font-semibold"}`}
                  style={{ color: n || state !== "now" ? undefined : palette.accent }}
                >
                  {/* The word joiner keeps a name such as Al-Azhar on one line. */}
                  <bdi>{line.replaceAll("-", "-\u2060")}</bdi>
                </span>
              ))}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** The five daily prayers: columns on a wide screen, lines on a tall one. */
export function DayTimes({
  prayers,
  nextKey,
  passed,
  iqamaEnabled,
  is24h,
  palette,
}: {
  prayers: PrayerEntry[];
  /** The prayer the mosque waits for, if it is one of these. */
  nextKey?: string;
  passed: (prayer: PrayerEntry) => boolean;
  iqamaEnabled: boolean;
  is24h: boolean;
  palette: EidPalette;
}) {
  return (
    <section
      aria-label="Today's prayer times"
      className="eid-day"
      style={{ borderColor: palette.border, background: palette.cardBg }}
    >
      <div aria-hidden="true" className="font-medium">
        <p className="eid-day-name" />
        <p className="eid-day-time" style={{ color: palette.gold }}>
          <span>Adhan</span>
        </p>
        {iqamaEnabled && (
          <p className="eid-day-time" style={{ color: palette.accent }}>
            <span>Iqamah</span>
          </p>
        )}
      </div>
      {prayers.map((p) => {
        const isNext = p.key === nextKey;
        return (
          <div
            key={p.key}
            aria-current={isNext ? "true" : undefined}
            className="font-semibold"
            style={{
              borderColor: palette.border,
              background: isNext ? palette.gold : undefined,
              color: isNext ? palette.onGold : undefined,
              ...(passed(p) && dimmed(0.75)),
            }}
          >
            <p className="eid-day-name">
              {p.label}
              <span lang="ar" className="font-arabic font-bold" style={{ fontSize: "0.82em" }}>
                {p.arabic}
              </span>
            </p>
            <p className="eid-day-time">
              <span className="sr-only">Adhan </span>
              <TimeText time={p.adhan} is24h={is24h} />
            </p>
            {iqamaEnabled && (
              <p className="eid-day-time" style={{ color: isNext ? undefined : palette.accent }}>
                {p.hasIqamah && (
                  <>
                    <span className="sr-only">Iqamah </span>
                    <TimeText time={p.iqamaTime} is24h={is24h} />
                  </>
                )}
              </p>
            )}
          </div>
        );
      })}
    </section>
  );
}
