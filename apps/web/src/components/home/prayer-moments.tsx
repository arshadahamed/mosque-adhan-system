"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import {
  AdhanCallingOverlay,
  IqamahOverlay,
  PrayerDarkOverlay,
  SilenceOverlay,
} from "@/components/display/kiosk-overlays";
import { AdhkarOverlay } from "@/components/display/adhkar-overlay";
import { Digits, MihrabArch, TimeText } from "@/components/display/kiosk-primitives";
import { fmtTime, THEME_PALETTES, u, ut } from "@/components/display/kiosk-theme";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { formatCountdown } from "@/lib/display-utils";
import { cn } from "@/lib/utils";
import { EXAMPLE_PRAYERS, useEpochSecond } from "./example-day";

const palette = THEME_PALETTES.default;
const hairline = `1px solid ${palette.border}`;
const maghrib = EXAMPLE_PRAYERS[3];

const MOMENTS: Array<{
  id: string;
  time: string;
  title: string;
  text: string;
  screen: (elapsed: number) => ReactNode;
}> = [
  {
    id: "before",
    time: "18:10",
    title: "Before the adhan",
    text: "The next prayer fills the arch and counts down.",
    screen: (s) => <Board secondsLeft={Math.max(0, 600 - s)} />,
  },
  {
    id: "adhan",
    time: "18:20",
    title: "The adhan",
    text: "The screen says which prayer is being called.",
    screen: () => <AdhanCallingOverlay prayer={maghrib} is24h={false} />,
  },
  {
    id: "iqamah",
    time: "18:23",
    title: "Waiting for iqamah",
    text: "A countdown you can read from the back row.",
    screen: (s) => (
      <IqamahOverlay
        state={{ mode: "IQAMAH_COUNTDOWN", prayer: maghrib, secondsUntilIqamah: Math.max(0, 120 - s) }}
        is24h={false}
      />
    ),
  },
  {
    id: "silence",
    time: "18:25",
    title: "Phones away",
    text: "A short reminder as the rows form.",
    screen: () => <SilenceOverlay prayer={maghrib} />,
  },
  {
    id: "dark",
    time: "18:26",
    title: "During prayer",
    text: "Dark and still, so nothing draws the eye.",
    screen: () => <PrayerDarkOverlay prayer={maghrib} />,
  },
  {
    id: "dhikr",
    time: "18:36",
    title: "After prayer",
    text: "The adhkar in Arabic, one after the other.",
    screen: (elapsed) => (
      <AdhkarOverlay
        prayer={maghrib}
        moment={{ elapsed: elapsed % 120, total: 120, clock: "18:36", meaning: true }}
        is24h={false}
      />
    ),
  },
];

/** The six screens a hall sees around one prayer, drawn by the kiosk's own components. */
export function PrayerMoments() {
  const epoch = useEpochSecond();
  const [active, setActive] = useState(0);
  const [since, setSince] = useState(0);
  const elapsed = since ? Math.max(0, epoch - since) : epoch % 60;
  const moment = MOMENTS[active];

  return (
    <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:gap-10">
      <ol className="order-2 grid grid-cols-2 gap-2 lg:order-1 lg:block lg:border-s-2 lg:border-border">
        {MOMENTS.map((m, i) => {
          const { hm, ampm } = fmtTime(m.time, false);
          const selected = i === active;
          return (
            <li key={m.id} className="rv" style={{ "--i": i + 2 } as CSSProperties}>
              <button
                type="button"
                aria-pressed={selected}
                aria-controls="moment-screen"
                onClick={() => {
                  setActive(i);
                  setSince(Math.floor(Date.now() / 1000));
                }}
                className={cn(
                  "block h-full w-full cursor-pointer rounded-xl border px-3 py-2.5 text-start transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-4 lg:-ms-0.5 lg:rounded-s-none lg:border-0 lg:border-s-2 lg:py-3",
                  selected ? "border-primary bg-primary/8" : "border-border hover:bg-muted/60 lg:border-transparent"
                )}
              >
                <span className="flex flex-col justify-between gap-x-3 sm:flex-row sm:items-baseline">
                  <span className={cn("text-base font-semibold", selected ? "text-primary" : "text-foreground")}>
                    {m.title}
                  </span>
                  <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                    {hm.replace(/^0/, "")} {ampm}
                  </span>
                </span>
                <span className="mt-0.5 hidden text-[15px] leading-snug text-muted-foreground lg:block">{m.text}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <figure className="order-1 min-w-0 lg:order-2">
        <div className="rv-screen rounded-2xl bg-[#14110d] p-1.5 shadow-[0_24px_48px_-20px_rgba(40,28,8,0.55)] ring-1 ring-black/40 sm:p-2.5">
          <div
            id="moment-screen"
            dir="ltr"
            className="kiosk-frame relative isolate aspect-[4/5] w-full overflow-hidden rounded-lg bg-black sm:aspect-video"
          >
            <div key={moment.id}>{moment.screen(elapsed)}</div>
          </div>
        </div>
        <figcaption className="mt-3 text-center text-sm text-muted-foreground">
          <span className="mb-1 block text-base text-foreground lg:hidden">{moment.text}</span>
          The same screens your TV shows, with example times.
        </figcaption>
      </figure>
    </div>
  );
}

/** The everyday board, cut down to what reads at this size. */
function Board({ secondsLeft }: { secondsLeft: number }) {
  const clock = 18 * 3600 + 20 * 60 - secondsLeft;
  const seconds = String(clock % 60).padStart(2, "0");
  const { hm, ampm } = fmtTime(`${Math.floor(clock / 3600)}:${Math.floor((clock % 3600) / 60)}`, false);

  return (
    <div
      className="kiosk-root kiosk-enter fixed inset-0 flex flex-col"
      style={{ background: palette.bg, color: palette.textPrimary, padding: `${u(2)} ${u(2.6)}`, gap: u(1.6) }}
    >
      <div className="geometric-pattern-dark pointer-events-none absolute inset-0 opacity-60" />

      <div className="relative flex items-center" style={{ gap: u(1.1) }}>
        <Lottie3DIcon name="mosque" play="still" size={u(4.6)} />
        <p className="font-semibold" style={{ fontSize: ut(2.3) }}>
          Your mosque
        </p>
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col-reverse items-center justify-between @min-[560px]:flex-row" style={{ gap: u(2) }}>
        <div className="flex flex-1 items-end font-semibold" style={{ gap: u(1) }}>
          <span style={{ fontSize: u(15), lineHeight: 0.84 }}>
            <Digits>{hm}</Digits>
          </span>
          <span className="flex flex-col font-medium" style={{ gap: u(0.8), color: palette.textSecondary }}>
            <span className="leading-none" style={{ fontSize: u(2.6) }}>{ampm}</span>
            <span style={{ fontSize: u(4), lineHeight: 0.84 }}>
              <Digits>{seconds}</Digits>
            </span>
          </span>
        </div>

        <MihrabArch palette={palette} style={{ width: u(35), height: u(32) }}>
          <div className="flex h-full flex-col items-center justify-center text-center" style={{ paddingTop: u(4) }}>
            <Lottie3DIcon name="adhan" size={u(5.6)} />
            <p style={{ fontSize: ut(1.5), color: palette.textSecondary }}>Adhan is approaching</p>
            <p className="flex items-center font-semibold" style={{ fontSize: u(4), lineHeight: 1.3, gap: u(1.2) }}>
              {maghrib.label}
              <span className="font-arabic font-bold" style={{ color: palette.gold }}>
                {maghrib.arabic}
              </span>
            </p>
            <TimeText time={maghrib.adhan} is24h={false} className="font-semibold" style={{ fontSize: u(4.6), lineHeight: 1.15 }} />
            <p className="flex items-baseline" style={{ gap: u(1), marginTop: u(1), color: palette.gold }}>
              <span style={{ fontSize: ut(1.4), color: palette.textSecondary }}>Adhan in</span>
              <span className="font-semibold leading-none" style={{ fontSize: u(4.2) }}>
                <Digits>{formatCountdown(secondsLeft).slice(3)}</Digits>
              </span>
            </p>
          </div>
        </MihrabArch>
      </div>

      <div className="relative grid grid-cols-5 overflow-hidden" style={{ border: hairline, borderRadius: u(1.4), background: palette.cardBg }}>
        {EXAMPLE_PRAYERS.map((p, i) => {
          const isNext = p.key === maghrib.key;
          return (
            <div
              key={p.key}
              style={{
                padding: `${u(0.9)} ${u(1.3)}`,
                borderLeft: i ? hairline : undefined,
                background: isNext ? palette.gold : undefined,
                color: isNext ? "#17130a" : undefined,
              }}
            >
              <p className="font-medium" style={{ fontSize: ut(1.6), lineHeight: 1.3 }}>{p.label}</p>
              <p className="font-semibold" style={{ fontSize: `max(14px, ${u(3)})`, lineHeight: 1.15 }}>
                <Digits>{fmtTime(p.adhan, false).hm}</Digits>
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
