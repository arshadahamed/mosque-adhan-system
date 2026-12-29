import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addCalendarDays } from "../../../lib/local-date.js";
import type { StoredDay } from "../rollover.js";

const stored = vi.hoisted(() => new Map<number, unknown>());

vi.mock("../../../config/db.js", () => ({
  prisma: {
    mosque: { findUnique: vi.fn(() => Promise.resolve({ id: "m1", timezone: "Asia/Colombo" })) },
    prayerSchedule: {
      findUnique: vi.fn(({ where }: any) =>
        Promise.resolve(stored.get(where.mosqueId_year.year) ?? null)
      ),
    },
  },
}));

const { checkSchedule } = await import("../prayer.service.js");

function year(y: number) {
  const days: (StoredDay & { id: string })[] = [];
  for (let d = { year: y, month: 1, day: 1 }; d.year === y; d = addCalendarDays(d, 1)) {
    days.push({ id: "x", month: d.month, day: d.day, fajr: "04:57", shuruq: "06:20", dhuhr: "12:12", asr: "15:33", maghrib: "18:03", isha: "19:17" });
  }
  return { id: "s", mosqueId: "m1", year: y, source: "CALENDAR", method: null, days };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-29T06:00:00Z") });
  stored.clear();
});
afterEach(() => vi.useRealTimers());

describe("timetable check", () => {
  it("returns a year of times from today, repeating this year's when next year is not saved", async () => {
    stored.set(2026, year(2026));
    const { days } = await checkSchedule("m1", "admin", "SUPER_ADMIN");
    expect(days).toHaveLength(365);
    expect(days[0]).toEqual({
      year: 2026, month: 12, day: 29,
      fajr: "04:57", shuruq: "06:20", dhuhr: "12:12", asr: "15:33", maghrib: "18:03", isha: "19:17",
    });
    expect(days[364]).toMatchObject({ year: 2027, month: 12, day: 28, estimatedFromYear: 2026 });
  });

  it("repeats last year's times in January, before the new timetable is created", async () => {
    stored.set(2025, year(2025));
    const { days, hasCurrentYear } = await checkSchedule("m1", "admin", "SUPER_ADMIN");
    expect(hasCurrentYear).toBe(false);
    expect(days).toHaveLength(365);
    expect(days[0]).toMatchObject({ year: 2026, month: 12, day: 29, estimatedFromYear: 2025 });
  });

  it("returns no days when there is no timetable", async () => {
    expect((await checkSchedule("m1", "admin", "SUPER_ADMIN")).days).toEqual([]);
  });
});
