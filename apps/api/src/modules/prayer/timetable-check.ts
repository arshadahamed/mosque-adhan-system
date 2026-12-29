import { addCalendarDays, toDateKey, type LocalDate } from "../../lib/local-date.js";
import {
  PRAYER_FIELDS,
  shiftHHMM,
  toMinutes,
  utcOffsetMinutes,
  type PrayerField,
  type StoredDay,
  type StoredYear,
} from "./rollover.js";

/** Sun times move by a few minutes a day at most, so a bigger one-day jump is a typing mistake. */
const SPIKE_MINUTES = 15;

export type TimetableIssue =
  | { kind: "odd-time"; date: string; prayer: PrayerField; value: string; expected: string }
  | { kind: "wrong-order"; date: string; prayer: PrayerField; value: string }
  | { kind: "missing-days"; from: string; to: string; count: number }
  | { kind: "no-summer-time"; date: string };

const key = (d: { month: number; day: number }) => `${d.month}-${d.day}`;

export function checkTimetable(schedule: StoredYear, timezone: string): TimetableIssue[] {
  const byDay = new Map(schedule.days.map((d) => [key(d), d]));
  const dates: LocalDate[] = [];
  for (
    let d: LocalDate = { year: schedule.year, month: 1, day: 1 };
    d.year === schedule.year;
    d = addCalendarDays(d, 1)
  ) {
    dates.push(d);
  }

  const issues: TimetableIssue[] = [];
  let gap: LocalDate[] = [];
  const closeGap = () => {
    if (gap.length === 0) return;
    issues.push({
      kind: "missing-days",
      from: toDateKey(gap[0]),
      to: toDateKey(gap[gap.length - 1]),
      count: gap.length,
    });
    gap = [];
  };

  dates.forEach((date, i) => {
    const day = byDay.get(key(date));
    if (!day) {
      gap.push(date);
      return;
    }
    closeGap();

    // The year wraps: 1 January is a good neighbour for 31 December.
    const prev = byDay.get(key(dates[(i + dates.length - 1) % dates.length]));
    const next = byDay.get(key(dates[(i + 1) % dates.length]));
    const odd = new Set<PrayerField>();
    for (const prayer of PRAYER_FIELDS) {
      if (!prev || !next) break;
      const before = wrap(toMinutes(day[prayer]) - toMinutes(prev[prayer]));
      const after = wrap(toMinutes(day[prayer]) - toMinutes(next[prayer]));
      if (before * after > 0 && Math.min(Math.abs(before), Math.abs(after)) > SPIKE_MINUTES) {
        odd.add(prayer);
        issues.push({
          kind: "odd-time",
          date: toDateKey(date),
          prayer,
          value: day[prayer],
          expected: shiftHHMM(prev[prayer], Math.round(wrap(toMinutes(next[prayer]) - toMinutes(prev[prayer])) / 2)),
        });
      }
    }
    const outOfOrder = firstOutOfOrder(day);
    if (outOfOrder && odd.size === 0) {
      issues.push({ kind: "wrong-order", date: toDateKey(date), prayer: outOfOrder, value: day[outOfOrder] });
    }
  });
  closeGap();

  const ignored = findIgnoredClockChange(dates, byDay, timezone);
  if (ignored) issues.push({ kind: "no-summer-time", date: toDateKey(ignored) });
  return issues;
}

/** Shortest signed distance on a 24-hour clock, so 23:59 and 00:01 are two minutes apart. */
function wrap(minutes: number): number {
  return ((((minutes + 720) % 1440) + 1440) % 1440) - 720;
}

function firstOutOfOrder(day: StoredDay): PrayerField | null {
  for (let i = 1; i < PRAYER_FIELDS.length; i++) {
    const current = PRAYER_FIELDS[i];
    let minutes = toMinutes(day[current]);
    // In high-latitude summers Isha can fall after midnight.
    if (current === "isha" && minutes < 180) minutes += 1440;
    if (minutes <= toMinutes(day[PRAYER_FIELDS[i - 1]])) return current;
  }
  return null;
}

function findIgnoredClockChange(dates: LocalDate[], byDay: Map<string, StoredDay>, timezone: string) {
  for (let i = 1; i < dates.length; i++) {
    const delta = utcOffsetMinutes(timezone, dates[i]) - utcOffsetMinutes(timezone, dates[i - 1]);
    if (delta === 0) continue;
    const before = byDay.get(key(dates[i - 1]));
    const after = byDay.get(key(dates[i]));
    if (!before || !after) continue;
    if (Math.abs(toMinutes(after.dhuhr) - toMinutes(before.dhuhr) - delta) > 20) return dates[i];
  }
  return null;
}
