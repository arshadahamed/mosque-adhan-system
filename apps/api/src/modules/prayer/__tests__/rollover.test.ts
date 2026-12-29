import { describe, it, expect } from "vitest";
import { addCalendarDays, isDateKey } from "../../../lib/local-date.js";
import { buildCarriedYear, resolveDay, resolveDays, type StoredDay, type StoredYear } from "../rollover.js";

function yearOf(year: number, dhuhr = "12:12"): StoredYear {
  const days: StoredDay[] = [];
  let d = { year, month: 1, day: 1 };
  while (d.year === year) {
    days.push({ month: d.month, day: d.day, fajr: "04:57", shuruq: "06:20", dhuhr, asr: "15:33", maghrib: "18:03", isha: "19:17" });
    d = addCalendarDays(d, 1);
  }
  return { year, source: "CALENDAR", method: null, days };
}

describe("timetable rollover", () => {
  it("prefers the saved timetable and does not mark it as an estimate", () => {
    const day = resolveDay({ year: 2027, month: 1, day: 1 }, [yearOf(2026), yearOf(2027, "12:15")], "Asia/Colombo");
    expect(day?.dhuhr).toBe("12:15");
    expect(day?.estimatedFromYear).toBeUndefined();
  });

  it("keeps times running across New Year when next year is missing", () => {
    const days = resolveDays({ year: 2026, month: 12, day: 30 }, 4, [yearOf(2026)], "Asia/Colombo");
    expect(days.map((d) => `${d.year}-${d.month}-${d.day}`)).toEqual(["2026-12-30", "2026-12-31", "2027-1-1", "2027-1-2"]);
    expect(days.map((d) => d.estimatedFromYear)).toEqual([undefined, undefined, 2026, 2026]);
  });

  it("corrects the days between the two years' clock-change dates", () => {
    // Paris springs forward on 29 March 2026 but 28 March 2027.
    const source = yearOf(2026, "12:50");
    for (const d of source.days) if (d.month === 3 && d.day >= 29) d.dhuhr = "13:50";
    const days = resolveDays({ year: 2027, month: 3, day: 27 }, 3, [source], "Europe/Paris");
    expect(days.map((d) => d.dhuhr)).toEqual(["12:50", "13:50", "13:50"]);
  });

  it("leaves timetables alone that ignore summer time", () => {
    const days = resolveDays({ year: 2027, month: 3, day: 27 }, 3, [yearOf(2026)], "Europe/Paris");
    expect(days.map((d) => d.dhuhr)).toEqual(["12:12", "12:12", "12:12"]);
  });

  it("uses 28 February for a leap day and skips it in ordinary years", () => {
    expect(resolveDay({ year: 2028, month: 2, day: 29 }, [yearOf(2027)], "UTC")?.fajr).toBe("04:57");
    expect(buildCarriedYear(yearOf(2027), 2028, "UTC")).toHaveLength(366);
    expect(buildCarriedYear(yearOf(2028), 2029, "UTC")).toHaveLength(365);
  });

  it("falls back to the newest earlier year and never to a later one", () => {
    const day = resolveDay({ year: 2027, month: 5, day: 5 }, [yearOf(2024, "12:01"), yearOf(2026, "12:03")], "UTC");
    expect(day?.estimatedFromYear).toBe(2026);
    expect(resolveDay({ year: 2025, month: 5, day: 5 }, [yearOf(2026)], "UTC")).toBeNull();
  });

  it("rejects dates that do not exist", () => {
    expect(isDateKey("2027-02-29")).toBe(false);
    expect(isDateKey("2028-02-29")).toBe(true);
  });
});
