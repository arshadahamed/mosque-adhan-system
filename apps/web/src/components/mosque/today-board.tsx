"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { timeLabel } from "@/components/display/kiosk-theme";
import { useMosqueNow } from "@/components/mosque/mosque-now";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { boardDay, boardMoment, dayFilled, waitText, type BoardWidget } from "@/lib/day-board";
import { formatDayKey } from "@/lib/schedule-utils";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth";

/** Where a prayer stands on the dome, in shares of its width and height. */
const spot = (index: number, count: number) => {
  const x = (index + 0.5) / count;
  return { x, height: 4 * x * (1 - x) };
};
const DOME = "M0,100 Q50,-100 100,100";

const footerLink = "inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline";

/** Today at one mosque: the five prayers on the dome of the logo, and what comes next. */
export function TodayBoard({ mosqueId, heading }: { mosqueId: string; heading: ReactNode }) {
  const accessToken = useAuthStore((s) => s.accessToken);
  const { data: widget, isLoading } = useQuery({
    queryKey: ["mosque-widget-hub", mosqueId],
    queryFn: async () => (await api.get(`/mosques/${mosqueId}/widget`)).data.data as BoardWidget,
    enabled: !!accessToken,
    refetchInterval: 5 * 60_000,
  });
  const now = useMosqueNow(widget?.mosque?.timezone);
  const settings = `/dashboard/mosques/${mosqueId}`;

  if (!widget) return isLoading ? <Skeleton className="h-96 rounded-3xl" /> : null;

  const is24h = widget.mosque?.config?.regional?.timeFormat === "24";
  const clock = (time: string) => timeLabel(time, is24h);
  const day = boardDay(widget, now);
  const next = day && boardMoment(day.prayers, now.time, day.tomorrowFajr);
  const filled = day ? dayFilled(day.prayers, now.time) : 0;
  const nextIndex = next && !next.tomorrow ? day.prayers.findIndex((p) => p.key === next.key) : -1;

  return (
    <section aria-label="Today's prayer times" className="blue-panel overflow-hidden rounded-3xl">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 pt-5 sm:px-7">
        {heading}
        <p className="text-[15px] text-muted-foreground">{formatDayKey(now.date, { year: "numeric" })}</p>
      </div>

      {!day ? (
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 pb-7 pt-6 sm:px-7">
          <div>
            <p className="text-2xl font-semibold">No prayer times for today</p>
            <p className="mt-1 text-[15px] text-muted-foreground">
              Make a timetable for the whole year from the mosque&apos;s location.
            </p>
          </div>
          <Link href={`${settings}/prayer-times`} className={buttonVariants()}>
            Make the timetable
          </Link>
        </div>
      ) : (
        <>
          <div className="px-5 pt-4 sm:px-7 sm:pl-[6.75rem]">
            <div className="day-arch">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <clipPath id={`passed-${mosqueId}`}>
                  <rect x="-5" y="-20" height="140" width={5 + filled * 100} />
                </clipPath>
                <path d={DOME} opacity="0.35" />
                <path d={DOME} clipPath={`url(#passed-${mosqueId})`} />
              </svg>
              {day.prayers.map(({ key }, i) => {
                const { x, height } = spot(i, day.prayers.length);
                return (
                  <span
                    key={key}
                    aria-hidden="true"
                    className="day-arch-dot"
                    data-state={i === nextIndex ? "next" : filled >= x - 0.001 ? "past" : "later"}
                    style={{ left: `${x * 100}%`, bottom: `calc(var(--dome) * ${height})` }}
                  />
                );
              })}
              {next && (
                <div className="day-arch-text">
                  <p className="text-balance text-3xl font-semibold leading-tight xl:text-4xl">
                    {next.label} {next.waitingFor === "iqamah" && "iqamah "}
                    {waitText(next.minutes)}
                  </p>
                  <p className="mt-1.5 text-[15px] text-muted-foreground">
                    {next.tomorrow && day.tomorrowFajr && `Tomorrow at ${clock(day.tomorrowFajr)}. `}
                    It is {clock(now.time)} at the mosque.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div
            role="table"
            aria-label="Adhan and iqamah today"
            className="grid grid-cols-[1fr_auto_auto] px-5 pt-5 sm:grid-flow-col sm:grid-cols-[5rem_repeat(5,1fr)] sm:grid-rows-[repeat(3,auto)] sm:px-7 sm:pt-3 sm:text-center"
          >
            <div role="row" className="contents text-[15px] text-muted-foreground [&>*]:flex [&>*]:items-center [&>*]:pb-1 sm:[&>*]:pb-0">
              <span role="columnheader"><span className="sr-only">Prayer</span></span>
              <span role="columnheader" className="justify-end pr-3 sm:justify-start sm:pr-0">Adhan</span>
              <span role="columnheader" className="justify-end pr-3 sm:justify-start sm:pr-0">Iqamah</span>
            </div>
            {day.prayers.map((p, i) => {
              const isNext = i === nextIndex;
              const cell = cn("whitespace-nowrap py-2 sm:py-1.5", isNext && "bg-primary text-primary-foreground");
              const time = "px-3 text-right text-lg font-semibold tabular-nums sm:px-0 sm:text-center lg:text-xl xl:text-[1.7rem]";
              return (
                <div key={p.key} role="row" aria-current={isNext || undefined} className="contents">
                  <span role="rowheader" className={cn(cell, "pl-3 text-[17px] font-medium max-sm:rounded-l-xl sm:rounded-t-2xl sm:pl-0 sm:pt-3")}>
                    {p.label}
                  </span>
                  <span role="cell" className={cn(cell, time)}>{clock(p.adhan)}</span>
                  <span role="cell" className={cn(cell, time, "max-sm:rounded-r-xl sm:rounded-b-2xl sm:pb-3")}>
                    {p.iqamah ? clock(p.iqamah) : <><span aria-hidden="true">–</span><span className="sr-only">No iqamah</span></>}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-8 gap-y-1 border-t border-border px-5 py-2 text-[15px] sm:px-7">
            <p className="py-1.5">
              <span className="text-muted-foreground">Sunrise</span>{" "}
              <span className="font-semibold">{clock(day.sunrise)}</span>
              {day.jumuah.length > 0 && (
                <span className="ml-5 inline-block">
                  <span className="text-muted-foreground">Jumu&apos;ah</span>{" "}
                  <span className="font-semibold">{day.jumuah.map(clock).join(", ")}</span>
                </span>
              )}
            </p>
            <p className="flex flex-wrap gap-x-6">
              <Link href={`${settings}/config`} className={footerLink}>Change iqamah times</Link>
              <Link href={`${settings}/prayer-times`} className={footerLink}>See the timetable</Link>
            </p>
          </div>
        </>
      )}
    </section>
  );
}
