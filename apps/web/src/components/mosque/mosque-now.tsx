"use client";

import { useSyncExternalStore } from "react";
import { timeLabel } from "@/components/display/kiosk-theme";
import { formatDayKey, mosqueNow } from "@/lib/schedule-utils";
import { cn } from "@/lib/utils";

const MINUTE = 60_000;

function subscribe(onChange: () => void) {
  const id = setInterval(onChange, 1000);
  return () => clearInterval(id);
}

/** The date and time at the mosque. It changes with the clock while the page stays open. */
export function useMosqueNow(timezone?: string) {
  const minute = useSyncExternalStore(subscribe, () => Math.floor(Date.now() / MINUTE), () => 0);
  return mosqueNow(new Date(minute * MINUTE), timezone);
}

/** "Today is Tuesday 29 December 2026, 08:15 PM (Sri Lanka Time)" */
export function TodayAtMosque({ timezone, is24h, className }: { timezone?: string; is24h: boolean; className?: string }) {
  const { date, time, zone } = useMosqueNow(timezone);
  return (
    <p className={cn("text-[15px] text-muted-foreground", className)}>
      Today is{" "}
      <time dateTime={`${date}T${time}`} className="font-semibold tabular-nums text-foreground">
        {formatDayKey(date, { year: "numeric" })}, {timeLabel(time, is24h)}
      </time>{" "}
      {zone && <span className="whitespace-nowrap">({zone})</span>}
    </p>
  );
}
