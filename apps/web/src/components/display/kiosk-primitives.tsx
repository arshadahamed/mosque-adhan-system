import type { CSSProperties, ReactNode } from "react";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { fitSize } from "@/lib/jumuah";
import { COLON_WIDTH, DIGIT_WIDTH, fmtTime, u, ut, type ThemePalette } from "./kiosk-theme";

/** Digits on a fixed pitch, so a ticking clock never shifts sideways. */
export function Digits({ children }: { children: string }) {
  return (
    <span className="whitespace-nowrap">
      <span className="sr-only">{children}</span>
      <span aria-hidden="true">
        {[...children].map((ch, i) => (
          <span
            key={i}
            className="inline-block text-center"
            style={{ width: /\d/.test(ch) ? `${DIGIT_WIDTH}em` : ch === ":" ? `${COLON_WIDTH}em` : undefined }}
          >
            {ch}
          </span>
        ))}
      </span>
    </span>
  );
}

/** A time of day with a small AM/PM. Size comes from the parent's font size. */
export function TimeText({
  time,
  is24h,
  style,
  className,
}: {
  time: string | undefined;
  is24h: boolean;
  style?: CSSProperties;
  className?: string;
}) {
  const { hm, ampm } = fmtTime(time, is24h);
  return (
    <span className={`whitespace-nowrap leading-none ${className ?? ""}`} style={style}>
      <Digits>{hm}</Digits>
      {ampm && (
        <span
          className="font-medium"
          style={{
            fontSize: "max(0.36em, 11px, calc(var(--u) * 0.85))",
            marginLeft: "0.3em",
            opacity: "var(--ampm-opacity, 0.7)",
          }}
        >
          {ampm}
        </span>
      )}
    </span>
  );
}

/** The room a wide board has for the mosque's name, between the logo and the dates. */
const NAME_ROOM = { width: 48, height: 3.4, max: 2.3, lineHeight: 1.25 };

/** The mosque's name. A long one gets smaller, so that it takes no room from the times below it. */
export function BoardName({ children }: { children: string }) {
  return (
    <h1
      className="board-name font-semibold"
      style={{ "--fit": fitSize(children, NAME_ROOM), lineHeight: NAME_ROOM.lineHeight } as CSSProperties}
    >
      {children}
    </h1>
  );
}

/** Takes the line under the mosque's name when something about the whole screen must be said. */
export function ScreenLabel({ children }: { children: ReactNode }) {
  return (
    <p
      className="w-fit whitespace-nowrap rounded-full bg-amber-300 font-semibold text-black"
      style={{ fontSize: ut(1.4), padding: `${u(0.1)} ${u(1)}` }}
    >
      {children}
    </p>
  );
}

/** The mosque's own TV opens before the approval, and says so. */
export const PendingLabel = () => <ScreenLabel>Waiting for approval</ScreenLabel>;

export const ARCH = "M1 100 V38 C1 20 28 15 50 0.8 C72 15 99 20 99 38 V100 Z";
export const ARCH_INNER = "M4 98.4 V39 C4 22.6 30 17.6 50 4.6 C70 17.6 96 22.6 96 39 V98.4 Z";

/** The mihrab: the pointed niche that frames whatever the congregation is waiting for. */
export function MihrabArch({
  palette,
  children,
  className,
  style,
}: {
  palette: Pick<ThemePalette, "gold" | "isLight" | "cardBg">;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const id = `mihrab-${palette.gold.slice(1)}-${palette.isLight ? "l" : "d"}`;
  return (
    <div className={`relative ${className ?? ""}`} style={style}>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={palette.gold} stopOpacity={palette.isLight ? 0.2 : 0.26} />
            <stop offset="0.55" stopColor={palette.gold} stopOpacity={0.05} />
            <stop offset="1" stopColor={palette.gold} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <path d={ARCH} fill={palette.cardBg} />
        <path d={ARCH} fill={`url(#${id})`} />
        <path d={ARCH} fill="none" stroke={palette.gold} strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <path
          d={ARCH_INNER}
          fill="none"
          stroke={palette.gold}
          strokeOpacity="0.32"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="relative h-full w-full">{children}</div>
    </div>
  );
}

/** Where the sun or moon stands between its rising and setting. It flattens when room is short. */
export function SkyArc({
  isDaytime,
  progress,
  start,
  end,
  palette,
}: {
  isDaytime: boolean;
  progress: number;
  start: ReactNode;
  end: ReactNode;
  palette: ThemePalette;
}) {
  const t = Math.max(0.03, Math.min(0.97, progress));
  const x = 2 * (1 - t) * t * 50 + t * t * 100;
  const y = (1 - t) * (1 - t) * 100 + 2 * (1 - t) * t * -60 + t * t * 100;
  const d = "M0 100 Q50 -60 100 100";
  return (
    <div className="flex w-full flex-col" style={{ minHeight: u(4) }}>
      <div className="relative w-full" style={{ flex: `0 1 ${u(4.2)}` }}>
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute inset-0 h-full w-full overflow-visible"
        >
          <defs>
            <clipPath id="sky-elapsed">
              <rect x="-2" y="-20" width={x + 2} height="140" />
            </clipPath>
          </defs>
          <path d={d} fill="none" stroke={palette.textPrimary} strokeOpacity="0.2" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          <path d={d} fill="none" stroke={palette.gold} strokeWidth="3" vectorEffect="non-scaling-stroke" clipPath="url(#sky-elapsed)" />
        </svg>
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${x}%`, top: `${y}%` }}
        >
          <Lottie3DIcon name={isDaytime ? "sun" : "crescent"} size={u(4)} />
        </div>
      </div>
      <div
        className="flex items-center justify-between font-medium"
        style={{ fontSize: ut(1.15), lineHeight: 1.4, marginTop: u(0.3), color: palette.textSecondary }}
      >
        <span>{start}</span>
        <span>{end}</span>
      </div>
    </div>
  );
}
