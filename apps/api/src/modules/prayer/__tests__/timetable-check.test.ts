import { describe, it, expect } from "vitest";
import { addCalendarDays } from "../../../lib/local-date.js";
import { checkTimetable } from "../timetable-check.js";
import { generateYearPrayerSchedule } from "../prayer-calc.js";
import type { StoredDay, StoredYear } from "../rollover.js";

function flatYear(): StoredYear {
  const days: StoredDay[] = [];
  for (let d = { year: 2026, month: 1, day: 1 }; d.year === 2026; d = addCalendarDays(d, 1)) {
    days.push({ month: d.month, day: d.day, fajr: "04:57", shuruq: "06:20", dhuhr: "12:12", asr: "15:33", maghrib: "18:03", isha: "19:17" });
  }
  return { year: 2026, source: "CALENDAR", method: null, days };
}

describe("checkTimetable", () => {
  it("finds a mistyped time, even on the last day of the year", () => {
    const schedule = flatYear();
    schedule.days[364].fajr = "02:06";
    expect(checkTimetable(schedule, "Asia/Colombo")).toEqual([
      { kind: "odd-time", date: "2026-12-31", prayer: "fajr", value: "02:06", expected: "04:57" },
    ]);
  });

  it("reports missing days as one range", () => {
    const schedule = flatYear();
    schedule.days = schedule.days.filter((d) => d.month !== 6);
    expect(checkTimetable(schedule, "Asia/Colombo")).toEqual([
      { kind: "missing-days", from: "2026-06-01", to: "2026-06-30", count: 30 },
    ]);
  });

  it("notices times in the wrong order", () => {
    const schedule = flatYear();
    for (const d of schedule.days) if (d.month === 5) d.asr = "18:30";
    const issues = checkTimetable(schedule, "Asia/Colombo");
    expect(issues[0]).toMatchObject({ kind: "wrong-order", date: "2026-05-01", prayer: "maghrib" });
  });

  it("notices a timetable that ignores summer time", () => {
    expect(checkTimetable(flatYear(), "Europe/Paris")).toEqual([{ kind: "no-summer-time", date: "2026-03-29" }]);
  });

  it.each([
    ["Asia/Colombo", 7.96, 80.27],
    ["Europe/Paris", 48.84, 2.35],
    ["America/New_York", 40.71, -74.0],
    ["Asia/Riyadh", 21.42, 39.82],
  ])("raises no false alarms for a calculated year in %s", (timezone, latitude, longitude) => {
    const days = generateYearPrayerSchedule({ year: 2026, latitude, longitude, timezone, method: "MWL", juristic: "SHAFI" });
    expect(checkTimetable({ year: 2026, source: "CALCULATION", method: "MWL", days }, timezone)).toEqual([]);
  });
});
