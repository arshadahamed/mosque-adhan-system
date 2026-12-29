"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { findIqamahClashes } from "@/lib/iqamah-check";
import { formatDayKey, IQAMAH_PRAYERS, type ScheduleDay } from "@/lib/schedule-utils";
import { useAuthStore } from "@/store/auth";
import { Button, buttonVariants } from "@/components/ui/button";
import { IqamahClashes } from "@/components/mosque/iqamah-clashes";
import { cn } from "@/lib/utils";

type Issue =
  | { kind: "odd-time"; date: string; prayer: string; value: string; expected: string }
  | { kind: "wrong-order"; date: string; prayer: string; value: string }
  | { kind: "missing-days"; from: string; to: string; count: number }
  | { kind: "no-summer-time"; date: string };

export interface TimetableCheck {
  year: number;
  hasCurrentYear: boolean;
  hasNextYear: boolean;
  issues: Issue[];
  /** The coming year of adhan times. */
  days?: ScheduleDay[];
}

const SHOWN = 6;
/** Next year's timetable starts to matter in November. */
const REMIND_FROM_MONTH = 10;

const prayerName = (key: string) =>
  key === "shuruq" ? "Sunrise" : (IQAMAH_PRAYERS.find((p) => p.key === key)?.label ?? key);

const fullDate = (key: string) => formatDayKey(key, { year: "numeric" });

function describe(issue: Issue): string {
  switch (issue.kind) {
    case "odd-time":
      return `${fullDate(issue.date)}: ${prayerName(issue.prayer)} is ${issue.value}, but the days around it suggest about ${issue.expected}.`;
    case "wrong-order":
      return `${fullDate(issue.date)}: ${prayerName(issue.prayer)} at ${issue.value} comes before the prayer that should precede it.`;
    case "missing-days":
      return issue.count === 1
        ? `${fullDate(issue.from)} has no times.`
        : `${issue.count} days have no times, from ${fullDate(issue.from)} to ${fullDate(issue.to)}.`;
    case "no-summer-time":
      return `Times do not change with the clocks on ${fullDate(issue.date)}. If your area uses summer time, they will be an hour out from then.`;
  }
}

export function useTimetableCheck(mosqueId: string) {
  const { accessToken } = useAuthStore();
  return useQuery({
    queryKey: ["timetable-check", mosqueId],
    queryFn: async () =>
      (await api.get(`/mosques/${mosqueId}/prayer-times/check`)).data.data as TimetableCheck,
    enabled: !!accessToken,
  });
}

/** What an admin should fix in the timetable, on the mosque home and timetable pages. */
export function TimetableNotices({ mosqueId, linkToTimetable }: { mosqueId: string; linkToTimetable?: boolean }) {
  const { accessToken } = useAuthStore();
  const queryClient = useQueryClient();

  const { data } = useTimetableCheck(mosqueId);
  const { data: config } = useQuery({
    queryKey: ["mosque-config", mosqueId],
    queryFn: async () => (await api.get(`/mosques/${mosqueId}/config`)).data.data ?? {},
    enabled: !!accessToken,
  });

  const nextYear = (data?.year ?? 0) + 1;
  const rollover = useMutation({
    mutationFn: async () => {
      await api.post(`/mosques/${mosqueId}/prayer-times/rollover`, { year: nextYear });
    },
    onSuccess: () => {
      for (const key of ["timetable-check", "prayer-times", "prayer-years", "mosque-widget-hub"]) {
        queryClient.invalidateQueries({ queryKey: [key, mosqueId] });
      }
      queryClient.invalidateQueries({ queryKey: ["dashboard-overview-stats"] });
    },
  });

  if (!data) return null;
  const needsNextYear =
    data.hasCurrentYear && !data.hasNextYear && new Date().getMonth() >= REMIND_FROM_MONTH;
  const { issues } = data;

  return (
    <>
      {rollover.isSuccess && (
        <p role="status" className="rounded-2xl bg-primary/12 px-5 py-4 text-[15px] font-medium text-foreground">
          The {nextYear} timetable is ready. Ramadan falls on different dates each
          year, so check those weeks if your times change then.
        </p>
      )}

      {needsNextYear && !rollover.isSuccess && (
        <section
          aria-label={`${nextYear} timetable`}
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--gold-ink)]/40 bg-accent/12 p-5"
        >
          <div className="min-w-0 flex-1 basis-80">
            <h2 className="text-base font-semibold text-foreground">There is no {nextYear} timetable yet</h2>
            <p className="mt-1 max-w-[65ch] text-[15px] text-muted-foreground">
              From 1 January the screens will repeat {data.year}&apos;s times for the same dates, which are right to
              within a minute or two. Create the timetable to review or edit it.
            </p>
            {rollover.isError && (
              <p role="alert" className="mt-2 text-[15px] font-medium text-red-700 dark:text-red-300">
                {apiErrorMessage(rollover.error, "The timetable could not be created. Try again.")}
              </p>
            )}
          </div>
          <Button type="button" disabled={rollover.isPending} onClick={() => rollover.mutate()}>
            {rollover.isPending ? "Creating…" : `Create ${nextYear} timetable`}
          </Button>
        </section>
      )}

      {issues.length > 0 && (
        <section aria-label="Times to check" className="rounded-2xl border border-red-500/35 bg-red-500/8 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2.5 text-base font-semibold text-foreground">
              <TriangleAlert size={19} className="shrink-0 text-red-700 dark:text-red-300" aria-hidden="true" />
              {issues.length === 1 ? "One time to check" : `${issues.length} times to check`}
            </h2>
            {linkToTimetable && (
              <Link
                href={`/dashboard/mosques/${mosqueId}/prayer-times`}
                className={cn(buttonVariants({ variant: "outline" }))}
              >
                Open timetable
              </Link>
            )}
          </div>
          <ul className="mt-2 space-y-1.5 text-[15px] text-foreground">
            {issues.slice(0, SHOWN).map((issue) => (
              <li key={JSON.stringify(issue)}>{describe(issue)}</li>
            ))}
            {issues.length > SHOWN && (
              <li className="text-muted-foreground">And {issues.length - SHOWN} more.</li>
            )}
          </ul>
        </section>
      )}

      {config && <IqamahClashes mosqueId={mosqueId} clashes={findIqamahClashes(data.days ?? [], config)} />}
    </>
  );
}
