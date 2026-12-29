import { addCalendarDays, type LocalDate } from "../../lib/local-date.js";

/**
 * Keeps a mosque's times running when a date has no stored timetable, by reusing the same
 * calendar date from the most recent earlier year. Sun times on a given date differ by only
 * a minute or two between years, but the date the clocks change moves, so times are
 * corrected for any difference in UTC offset.
 */

export const PRAYER_FIELDS = ["fajr", "shuruq", "dhuhr", "asr", "maghrib", "isha"] as const;
export type PrayerField = (typeof PRAYER_FIELDS)[number];
export type PrayerTimes = Record<PrayerField, string>;

export interface StoredDay extends PrayerTimes {
  month: number;
  day: number;
}

export interface StoredYear {
  year: number;
  source: string;
  method: string | null;
  days: StoredDay[];
}

export interface ResolvedDay extends PrayerTimes, LocalDate {
  /** Year the times were carried over from; absent when the timetable itself has this date. */
  estimatedFromYear?: number;
}

export function shiftHHMM(hhmm: string, deltaMinutes: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  const total = (((h * 60 + m + deltaMinutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function utcOffsetMinutes(timezone: string, date: LocalDate): number {
  const instant = Date.UTC(date.year, date.month - 1, date.day, 12);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const wall = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((wall - instant) / 60_000);
}

function findDay(days: StoredDay[], month: number, day: number): StoredDay | undefined {
  return (
    days.find((d) => d.month === month && d.day === day) ??
    (month === 2 && day === 29 ? days.find((d) => d.month === 2 && d.day === 28) : undefined)
  );
}

function pickTimes(day: PrayerTimes): PrayerTimes {
  return {
    fajr: day.fajr,
    shuruq: day.shuruq,
    dhuhr: day.dhuhr,
    asr: day.asr,
    maghrib: day.maghrib,
    isha: day.isha,
  };
}

/**
 * Some timetables are printed without summer time. Correcting those would invent a jump, so
 * check whether this one moves by about `delta` at its own clock change near the date.
 */
function followsClockChange(source: StoredYear, day: StoredDay, targetOffset: number, delta: number, timezone: string) {
  for (let step = 1; step <= 8; step++) {
    for (const sign of [1, -1]) {
      const near = addCalendarDays({ year: source.year, month: day.month, day: day.day }, sign * step);
      if (near.year !== source.year || utcOffsetMinutes(timezone, near) !== targetOffset) continue;
      const other = source.days.find((d) => d.month === near.month && d.day === near.day);
      if (other) return Math.abs(toMinutes(other.dhuhr) - toMinutes(day.dhuhr) - delta) < 20;
    }
  }
  return true;
}

function carryOver(from: StoredDay, source: StoredYear, to: LocalDate, timezone: string): PrayerTimes {
  const targetOffset = utcOffsetMinutes(timezone, to);
  const delta =
    targetOffset -
    utcOffsetMinutes(timezone, { year: source.year, month: from.month, day: from.day });
  const times = pickTimes(from);
  if (delta === 0 || !followsClockChange(source, from, targetOffset, delta, timezone)) return times;
  for (const field of PRAYER_FIELDS) times[field] = shiftHHMM(times[field], delta);
  return times;
}

export function resolveDay(
  date: LocalDate,
  years: StoredYear[],
  timezone: string
): ResolvedDay | null {
  const stored = years
    .find((y) => y.year === date.year)
    ?.days.find((d) => d.month === date.month && d.day === date.day);
  if (stored) return { ...date, ...pickTimes(stored) };

  const earlier = years.filter((y) => y.year < date.year).sort((a, b) => b.year - a.year);
  for (const candidate of earlier) {
    const match = findDay(candidate.days, date.month, date.day);
    if (match) {
      return {
        ...date,
        ...carryOver(match, candidate, date, timezone),
        estimatedFromYear: candidate.year,
      };
    }
  }
  return null;
}

export function resolveDays(
  start: LocalDate,
  count: number,
  years: StoredYear[],
  timezone: string
): ResolvedDay[] {
  const out: ResolvedDay[] = [];
  for (let i = 0; i < count; i++) {
    const day = resolveDay(addCalendarDays(start, i), years, timezone);
    if (day) out.push(day);
  }
  return out;
}

/** A full timetable for `targetYear` built from an earlier one, ready to save and edit. */
export function buildCarriedYear(source: StoredYear, targetYear: number, timezone: string): StoredDay[] {
  const out: StoredDay[] = [];
  let date: LocalDate = { year: targetYear, month: 1, day: 1 };
  while (date.year === targetYear) {
    const match = findDay(source.days, date.month, date.day);
    if (match) {
      out.push({
        month: date.month,
        day: date.day,
        ...carryOver(match, source, date, timezone),
      });
    }
    date = addCalendarDays(date, 1);
  }
  return out;
}
