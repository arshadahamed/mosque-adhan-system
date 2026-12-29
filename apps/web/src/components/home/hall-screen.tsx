"use client";

import { memo } from "react";
import { Digits, TimeText } from "@/components/display/kiosk-primitives";
import { fmtTime, THEME_PALETTES, u, ut } from "@/components/display/kiosk-theme";
import { formatCountdown, getNextPrayer } from "@/lib/display-utils";
import { EXAMPLE_PRAYERS, useEpochSecond } from "./example-day";

const palette = THEME_PALETTES.default;
const hairline = `1px solid ${palette.border}`;
const weekdayFmt = new Intl.DateTimeFormat("en-US", { weekday: "long" });
const dateFmt = new Intl.DateTimeFormat("en-US", { day: "numeric", month: "long" });
const hijriFmt = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** Today at a minute after midnight. After 1440 it is the next night, which this board still counts as today. */
function todayAt(minute: number): Date {
  const day = new Date();
  day.setHours(Math.floor(minute / 60) % 24, minute % 60, 0, 0);
  return day;
}

/**
 * The upright prayer screen with sample prayer times. It runs on the visitor's own clock, or shows
 * the minute of the day given in `at`.
 */
export const HallScreen = memo(function HallScreen({ at }: { at?: number }) {
  const epoch = useEpochSecond();
  const now = !epoch ? null : at === undefined ? new Date(epoch * 1000) : todayAt(at);
  const next = now && getNextPrayer(EXAMPLE_PRAYERS, now, { fajr: EXAMPLE_PRAYERS[0].adhan });
  const clock = now ? fmtTime(`${now.getHours()}:${now.getMinutes()}`, false) : null;

  return (
    <div
      role="img"
      dir="ltr"
      aria-label="Example prayer screen showing the clock, today's five prayers with adhan and iqamah times, and a countdown to the next prayer"
      className="kiosk-frame h-full w-full overflow-hidden rounded-[3px]"
    >
      <div
        className="kiosk-root kiosk-portrait relative flex h-full flex-col"
        style={{ background: palette.bg, color: palette.textPrimary, padding: `${u(3.4)} ${u(3)} ${u(3)}` }}
      >
        <div className="geometric-pattern-dark pointer-events-none absolute inset-0 opacity-60" />

        <div className="relative text-center">
          <p className="font-semibold" style={{ fontSize: ut(2.9), lineHeight: 1.2 }}>
            Your mosque
          </p>
          <p
            className="font-semibold transition-opacity duration-500"
            style={{ fontSize: u(13.5), lineHeight: 1.1, opacity: clock ? 1 : 0 }}
          >
            <Digits>{clock?.hm ?? "12:00"}</Digits>
            <span className="font-medium" style={{ fontSize: "0.28em", marginLeft: "0.3em", color: palette.textSecondary }}>
              {clock?.ampm ?? "PM"}
            </span>
          </p>
          <p style={{ fontSize: ut(2.3), lineHeight: 1.45, color: palette.textSecondary }}>
            {now && <span className="hidden @min-[170px]:inline">{weekdayFmt.format(now)}, </span>}
            {now ? dateFmt.format(now) : "\u00a0"}
            <br />
            <span style={{ color: palette.gold }}>{now ? hijriFmt.format(now) : "\u00a0"}</span>
          </p>
        </div>

        <div className="relative mt-auto overflow-hidden" style={{ border: hairline, borderRadius: u(1.8), background: palette.cardBg }}>
          {EXAMPLE_PRAYERS.map((p, i) => {
            const isNext = next?.key === p.key;
            return (
              <div
                key={p.key}
                className="flex items-center justify-between transition-colors duration-500"
                style={{
                  padding: `${u(1.35)} ${u(2)}`,
                  borderTop: i ? hairline : undefined,
                  background: isNext ? palette.gold : undefined,
                  color: isNext ? "#17130a" : undefined,
                }}
              >
                <span className="font-semibold" style={{ fontSize: ut(3.1) }}>
                  {p.label}
                </span>
                <span className="text-right">
                  <TimeText time={p.adhan} is24h={false} className="block font-semibold" style={{ fontSize: ut(3.7), lineHeight: 1.1 }} />
                  <span
                    className="hidden @min-[170px]:block"
                    style={{ fontSize: "max(10px, calc(var(--u) * 2.2))", lineHeight: 1.3, color: isNext ? undefined : palette.green }}
                  >
                    Iqamah {fmtTime(p.iqamaTime, false).hm}
                  </span>
                </span>
              </div>
            );
          })}
        </div>

        <p
          className="relative flex items-baseline justify-center transition-opacity duration-500"
          style={{ marginTop: u(2.2), gap: u(1.4), opacity: next ? 1 : 0 }}
        >
          <span style={{ fontSize: ut(2.4), color: palette.textSecondary }}>{next?.label ?? "Fajr"} in</span>
          <span className="font-semibold leading-none" style={{ fontSize: u(4.6), color: palette.gold }}>
            <Digits>{formatCountdown(next?.secondsUntil ?? 0)}</Digits>
          </span>
        </p>
      </div>
    </div>
  );
});
