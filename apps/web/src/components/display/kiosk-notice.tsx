import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { u, ut } from "./kiosk-theme";

// The moments around prayer always use the night palette: the hall is dimmed and still.
export const INK = "#f7f3ea";
export const GOLD = "#e8c677";
export const GREEN = "#5fd6a4";
const NIGHT = "radial-gradient(ellipse at 50% 0%, #10402f 0%, #07170f 55%, #030806 100%)";

export interface MomentProps {
  is24h: boolean;
  mosqueName?: string;
  /** An urgent message from the admin panel, shown along the bottom. */
  alert?: string | null;
  simulated?: boolean;
}

/** The frame of every full-screen moment. */
export function Screen({
  children,
  background = NIGHT,
  pattern = true,
  alert,
  simulated,
  className,
  style,
}: {
  children: ReactNode;
  background?: string;
  pattern?: boolean;
  className?: string;
  style?: CSSProperties;
  alert?: string | null;
  /** Name of the screen, shown only when an admin is previewing it. */
  simulated?: string | false;
}) {
  return (
    <div
      className={cn(
        "kiosk-root kiosk-notice kiosk-enter fixed inset-0 z-[200] flex flex-col items-center justify-center overflow-hidden text-center",
        className
      )}
      style={{ background, color: INK, padding: `${u(2)} ${u(4)}`, ...style }}
    >
      {pattern && (
        <div className="geometric-pattern-dark pointer-events-none absolute inset-0 opacity-60" />
      )}
      {simulated && (
        <div
          className="kiosk-preview-label absolute z-[210] whitespace-nowrap rounded-full bg-amber-300 font-semibold text-black"
          style={{ right: u(0.8), top: u(0.6), padding: `${u(0.5)} ${u(1.4)}`, fontSize: ut(1.4) }}
        >
          Preview: {simulated}
        </div>
      )}
      {children}
      {alert && <UrgentBar className="absolute inset-x-0 bottom-0">{alert}</UrgentBar>}
    </div>
  );
}

export function UrgentBar({ children, className, style }: { children: string; className: string; style?: CSSProperties }) {
  return (
    <p
      role="alert"
      className={cn("kiosk-slide-fade z-20 text-balance font-semibold text-[#17130a]", className)}
      style={{ background: "#f6c24b", padding: `${u(1.6)} ${u(4)}`, fontSize: ut(3), lineHeight: 1.25, ...style }}
    >
      {children}
    </p>
  );
}
