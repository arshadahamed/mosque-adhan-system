"use client";

import type { CSSProperties, ReactNode } from "react";
import { formatCountdown, type TaraweehMoment } from "@/lib/display-utils";
import { RAMADAN_PICTURES } from "@/lib/ramadan-scene";
import { hijriDate, ringPlace } from "@/lib/taraweeh";
import { cn } from "@/lib/utils";
import { GOLD, GREEN, INK, Screen, UrgentBar, type MomentProps } from "./kiosk-notice";
import { Digits, TimeText } from "./kiosk-primitives";
import { u, ut } from "./kiosk-theme";

/** For so long the countdown fades away when the prayer begins, while its ring closes. */
const FADE_SECS = 3;
const SOFT_INK = "rgba(247,243,234,0.82)";

/**
 * Tharaweeh on the nights of Ramadan: a countdown from the end of Isha, then a dark and still
 * screen during the prayer. Both share the ring, which closes when the prayer begins.
 */
export function TaraweehOverlay({
  moment,
  is24h,
  alert,
  simulated,
}: MomentProps & { moment: TaraweehMoment }) {
  const { total, secondsLeft } = moment;
  const waiting = moment.phase === "before";
  const leaving = !waiting && total - secondsLeft < FADE_SECS;
  const left = waiting ? secondsLeft : 0;
  return (
    <Screen
      background="#010202"
      pattern={false}
      style={{ padding: 0, animationDuration: "1.8s" }}
      simulated={simulated && (waiting ? "Tharaweeh countdown" : "During Tharaweeh")}
    >
      <div
        dir="ltr"
        className={cn("taraweeh-scene", waiting && "taraweeh-waiting", leaving && "taraweeh-leaving")}
      >
        {(waiting || leaving) && <Sky />}
        <Ring progress={1 - left / total} step={1 / total} />
        {(waiting || leaving) && <Countdown moment={moment} left={left} is24h={is24h} />}
        {!waiting && <InProgress />}
      </div>
      {waiting && alert && (
        <UrgentBar className="relative self-stretch" style={{ fontSize: ut(alert.length > 120 ? 2.3 : 3) }}>
          {alert}
        </UrgentBar>
      )}
    </Screen>
  );
}

function Countdown({ moment, left, is24h }: { moment: TaraweehMoment; left: number; is24h: boolean }) {
  const date = hijriDate(moment.night);
  return (
    <div className="taraweeh-words">
      <div className="taraweeh-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={RAMADAN_PICTURES.crescent} alt="" style={{ width: u(6.6), height: u(6.6) }} />
        <p style={{ fontSize: ut(2.5), lineHeight: 1.3, color: SOFT_INK }}>Upcoming prayer</p>
        <h1 className="flex items-center font-semibold" style={{ gap: u(1.5), fontSize: ut(4.2), lineHeight: 1.2 }}>
          Tharaweeh
          <span lang="ar" className="font-arabic font-bold" style={{ color: GOLD }}>
            التراويح
          </span>
        </h1>
      </div>
      <p role="timer" className="taraweeh-digits font-semibold" style={{ color: left < 60 ? GOLD : INK }}>
        <Digits>{formatCountdown(left)}</Digits>
      </p>
      <Fact className="taraweeh-start" label="Begins at">
        <TimeText time={moment.time} is24h={is24h} className="font-semibold" style={{ fontSize: u(7.4), color: GREEN }} />
      </Fact>
      <Fact className="taraweeh-now" label="Time now">
        <TimeText time={moment.clock} is24h={is24h} className="font-semibold" style={{ fontSize: u(8) }} />
      </Fact>
      <Fact className="taraweeh-date" label="Night of">
        <span className="font-semibold" style={{ fontSize: ut(3.1), lineHeight: 1.35 }}>
          {date.en}
        </span>
        <span lang="ar" className="font-arabic font-bold" style={{ fontSize: ut(3.1), lineHeight: 1.35, color: GOLD }}>
          {date.ar}
        </span>
      </Fact>
    </div>
  );
}

function Fact({ className, label, children }: { className: string; label: string; children: ReactNode }) {
  return (
    <p className={cn("flex flex-col whitespace-nowrap", className)}>
      <span style={{ fontSize: ut(2.5), lineHeight: 1.3, color: SOFT_INK }}>{label}</span>
      {children}
    </p>
  );
}

function InProgress() {
  return (
    <div className="taraweeh-prayer">
      <p lang="ar" className="font-arabic font-bold" style={{ fontSize: u(7.8), lineHeight: 1.45, color: "rgba(232,198,119,0.62)" }}>
        صلاة التراويح
      </p>
      <h1 className="font-semibold" style={{ fontSize: u(5.4), lineHeight: 1.2, color: "rgba(247,243,234,0.62)" }}>
        Tharaweeh
      </h1>
      <p style={{ fontSize: ut(3.1), lineHeight: 1.4, color: "rgba(247,243,234,0.55)" }}>Prayer in progress</p>
    </div>
  );
}

// ── The ring of light, measured in units of its own: its radius is 24 ─────────

/** One lamp at the top, then one for every twelfth of the way from the middle of an arc to its end. */
const LAMPS = [
  ...Array.from({ length: 13 }, (_, i) => ({ arc: 0, reach: i / 12 })),
  ...Array.from({ length: 25 }, (_, i) => ({ arc: 1, reach: i / 12 - 1 })),
  ...Array.from({ length: 12 }, (_, i) => ({ arc: 2, reach: i / 12 - 1 })),
];

/** The turn from the top of the ring to a place on it. --half is how far each arc reaches. */
const turnTo = ({ arc, reach }: { arc: number; reach: number }) =>
  `rotate(calc(${arc * 180}deg + var(--half) * ${reach.toFixed(5)}deg))`;

function Ring({ progress, step }: { progress: number; step: number }) {
  const place = ringPlace(progress);
  // Where the digits stand in the way the light goes in one leap, instead of sweeping past them
  const leaps = place.arc !== ringPlace(progress - step).arc;
  const lit = [
    { from: 0, to: place.arc > 0 ? 1 : place.reach },
    { from: -1, to: place.arc > 1 ? 1 : place.reach },
    { from: -1, to: place.reach },
  ].slice(0, place.arc + 1);
  return (
    <div className="taraweeh-ring" aria-hidden="true">
      <svg viewBox="-25 -25 50 50">
        <circle className="taraweeh-track" r="24" pathLength="360" />
        {lit.map(({ from, to }, arc) => (
          <circle
            key={arc}
            className="taraweeh-lit"
            r="24"
            pathLength="360"
            style={{
              strokeDasharray: `calc(var(--half) * ${(to - from).toFixed(5)}px) 400px`,
              strokeDashoffset: `calc(var(--half) * ${-from}px - ${arc * 180}px)`,
            }}
          />
        ))}
        {LAMPS.map((lamp) => (
          <path
            key={`${lamp.arc} ${lamp.reach}`}
            d={LAMP}
            className={cn("taraweeh-lamp", lamp.arc / 2 + lamp.reach / 4 <= progress && "taraweeh-lamp-lit")}
            style={{ transform: `${turnTo(lamp)} translateY(-24px)` }}
          />
        ))}
      </svg>
      <span
        className="taraweeh-light"
        style={{
          transform: `${turnTo(place)} translateY(calc(var(--s) * -24))`,
          transition: leaps ? "none" : undefined,
        }}
      />
    </div>
  );
}

const at = (radius: number, turn: number) =>
  `${(radius * Math.sin(2 * Math.PI * turn)).toFixed(3)} ${(-radius * Math.cos(2 * Math.PI * turn)).toFixed(3)}`;

/** The outline of two squares laid across each other. */
const star = (radius: number) => {
  const inner = (radius * Math.cos(Math.PI / 4)) / Math.cos(Math.PI / 8);
  return `M${Array.from({ length: 16 }, (_, i) => at(i % 2 ? inner : radius, i / 16)).join("L")}Z`;
};
const LAMP = star(0.62);

// ── The sky behind it ─────────────────────────────────────────────────────────

/** Pointed arches standing around a circle. Each one is `wide` places wide, and starts `shift` further on. */
const arches = (count: number, wide: number, foot: number, tip: number, shift = 0) => {
  const bow = foot + (tip - foot) * 0.8;
  return Array.from({ length: count }, (_, i) => {
    const [left, middle, right] = [i - wide / 2, i, i + wide / 2].map((n) => (n + shift) / count);
    return `M${at(foot, left)}Q${at(bow, left)} ${at(tip, middle)}Q${at(bow, right)} ${at(foot, right)}`;
  }).join("");
};

/** Small leaves pointing outwards. */
const leaves = (count: number, from: number, to: number) =>
  Array.from({ length: count }, (_, i) => {
    const [half, turn] = [(from + to) / 2, i / count];
    return `M${at(from, turn)}Q${at(half, turn - 0.0022)} ${at(to, turn)}Q${at(half, turn + 0.0022)} ${at(from, turn)}Z`;
  }).join("");

/** A crown of arches that pass through each other, as around the medallions in old Qur'ans. */
const CROWN = arches(64, 2, 25.9, 28.6) + arches(64, 1, 25.9, 27.3, 0.5);
const CROWN_LEAVES = leaves(64, 28.6, 29.8);

/** Spread without a pattern that the eye could find. High up only: beside a word, a star looks like a dot. */
const STARS = Array.from({ length: 70 }, (_, i) => ({
  x: ((i * 0.7548776662) % 1) * 160,
  y: ((i * 0.569840291) % 1) ** 1.2 * 36,
  r: [0.09, 0.14, 0.1, 0.2, 0.12][i % 5],
}));

function Stars({ of, className }: { of: typeof STARS; className?: string }) {
  return (
    <svg className={cn("taraweeh-stars", className)} viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice">
      {of.map(({ x, y, r }) => (
        <circle key={x} cx={x} cy={y} r={r} />
      ))}
    </svg>
  );
}

const LANTERNS = [
  { place: "near", side: -1, seconds: 7 },
  { place: "near", side: 1, seconds: 8 },
  { place: "far", side: -1, seconds: 6 },
  { place: "far", side: 1, seconds: 6.6 },
];

function Sky() {
  return (
    <div className="taraweeh-sky" aria-hidden="true">
      <Stars of={STARS.filter((_, i) => i % 3)} />
      <Stars of={STARS.filter((_, i) => i % 3 === 0)} className="taraweeh-twinkle" />
      <svg className="taraweeh-crown" viewBox="-32 -32 64 64">
        <circle r="25.4" className="taraweeh-face" />
        <circle r="25.9" />
        <path d={CROWN} />
        <path d={CROWN_LEAVES} className="taraweeh-leaves" />
      </svg>
      {LANTERNS.map(({ place, side, seconds }) => (
        <span
          key={place + side}
          className={`taraweeh-lantern taraweeh-lantern-${place}`}
          style={{ "--side": side, animationDuration: `${seconds}s` } as CSSProperties}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={RAMADAN_PICTURES.lantern} alt="" />
        </span>
      ))}
    </div>
  );
}
