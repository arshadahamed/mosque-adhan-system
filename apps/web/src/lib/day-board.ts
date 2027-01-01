import { applyAdhanOffset, resolveIqamahDetail, type RawIqamahValue } from "./display-utils";
import { jumuahTimes } from "./jumuah";
import { addDaysToKey, dayKey, effectiveIqama, IQAMAH_PRAYERS, isFridayKey, type ScheduleDay } from "./schedule-utils";

/** What the day board needs from `/mosques/:id/widget`. */
export interface BoardWidget {
  mosque?: {
    timezone?: string;
    config?: {
      offsets?: Record<string, number | undefined>;
      iqama?: Record<string, unknown>;
      jumua?: Record<string, unknown>;
      regional?: { hijriAdjust?: number; timeFormat?: string };
    } | null;
  };
  today: ScheduleDay | null;
  days?: ScheduleDay[];
}

export interface BoardPrayer {
  key: string;
  label: string;
  adhan: string;
  iqamah: string | null;
}

export interface BoardMoment {
  key: string;
  label: string;
  waitingFor: "adhan" | "iqamah";
  minutes: number;
  tomorrow: boolean;
}

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** The five prayers of the mosque's day, as its screens show them, or null without a timetable. */
export function boardDay(widget: BoardWidget, now: { date: string; time: string }) {
  const find = (key: string) => widget.days?.find((d) => dayKey(d) === key);
  const day = find(now.date) ?? widget.today;
  if (!day) return null;

  const { offsets = {}, iqama, jumua, regional } = widget.mosque?.config ?? {};
  const rules = effectiveIqama(iqama, now.date, Number(regional?.hijriAdjust) || 0);
  const adhanOf = (d: ScheduleDay, key: (typeof IQAMAH_PRAYERS)[number]["key"]) => applyAdhanOffset(d[key], offsets[key]);
  const jumuah = jumuahTimes(jumua);

  const prayers: BoardPrayer[] = IQAMAH_PRAYERS.map(({ key, label }) => {
    if (key === "dhuhr" && jumuah.length > 0 && isFridayKey(now.date)) {
      return { key, label: "Jumu'ah", adhan: jumuah[0], iqamah: null };
    }
    const adhan = adhanOf(day, key);
    const { hasIqamah, iqamaTime } = resolveIqamahDetail(adhan, rules?.enabled !== false, rules?.[key] as RawIqamahValue);
    return { key, label, adhan, iqamah: hasIqamah ? iqamaTime : null };
  });

  const tomorrow = find(addDaysToKey(now.date, 1));
  return {
    prayers,
    sunrise: applyAdhanOffset(day.shuruq, offsets.shuruq),
    jumuah,
    tomorrowFajr: tomorrow && adhanOf(tomorrow, "fajr"),
  };
}

/** What the mosque is waiting for: the iqamah of a prayer that has been called, or the next adhan. */
export function boardMoment(prayers: BoardPrayer[], now: string, tomorrowFajr?: string): BoardMoment | null {
  const minute = minutesOf(now);
  for (const { key, label, adhan, iqamah } of prayers) {
    if (minute < minutesOf(adhan)) {
      return { key, label, waitingFor: "adhan", minutes: minutesOf(adhan) - minute, tomorrow: false };
    }
    if (iqamah && minute < minutesOf(iqamah)) {
      return { key, label, waitingFor: "iqamah", minutes: minutesOf(iqamah) - minute, tomorrow: false };
    }
  }
  if (!tomorrowFajr) return null;
  const { key, label } = prayers[0];
  return { key, label, waitingFor: "adhan", minutes: 24 * 60 - minute + minutesOf(tomorrowFajr), tomorrow: true };
}

/** How much of the line through the evenly spaced prayers lies behind us, from 0 to 1. */
export function dayFilled(prayers: BoardPrayer[], now: string): number {
  const minute = minutesOf(now);
  const starts = prayers.map((p) => minutesOf(p.adhan));
  const last = starts.findLastIndex((start) => start <= minute);
  if (last === -1) return 0;
  const onTheWay = last + 1 < starts.length ? (minute - starts[last]) / (starts[last + 1] - starts[last]) : 0;
  return (last + onTheWay + 0.5) / starts.length;
}

export function waitText(minutes: number): string {
  if (minutes <= 0) return "now";
  const parts = [minutes >= 60 && `${Math.floor(minutes / 60)} h`, minutes % 60 > 0 && `${minutes % 60} min`];
  return `in ${parts.filter(Boolean).join(" ")}`;
}
