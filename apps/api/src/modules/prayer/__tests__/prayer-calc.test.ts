import { describe, it, expect } from "vitest";
import {
  calculateDayPrayerTimes,
  generateYearPrayerSchedule,
  CALCULATION_METHODS,
} from "../prayer-calc.js";

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

describe("prayer-calc astronomical engine", () => {
  it("computes chronologically ordered HH:MM times for Colombo (MWL / Shafi)", () => {
    const day = calculateDayPrayerTimes({
      year: 2026,
      month: 6,
      day: 15,
      latitude: 6.9271,
      longitude: 79.8612,
      timezone: "Asia/Colombo",
      method: "MWL",
      juristic: "SHAFI",
    });

    const hhmmRe = /^([01]\d|2[0-3]):[0-5]\d$/;
    for (const key of ["fajr", "shuruq", "dhuhr", "asr", "maghrib", "isha"] as const) {
      expect(day[key]).toMatch(hhmmRe);
    }

    expect(toMinutes(day.fajr)).toBeLessThan(toMinutes(day.shuruq));
    expect(toMinutes(day.shuruq)).toBeLessThan(toMinutes(day.dhuhr));
    expect(toMinutes(day.dhuhr)).toBeLessThan(toMinutes(day.asr));
    expect(toMinutes(day.asr)).toBeLessThan(toMinutes(day.maghrib));
    expect(toMinutes(day.maghrib)).toBeLessThan(toMinutes(day.isha));
  });

  it("places Hanafi Asr later than Shafi Asr on the same date", () => {
    const base = {
      year: 2026,
      month: 3,
      day: 21,
      latitude: 48.8566,
      longitude: 2.3522,
      timezone: "Europe/Paris",
      method: "UOIF" as const,
    };
    const shafi = calculateDayPrayerTimes({ ...base, juristic: "SHAFI" });
    const hanafi = calculateDayPrayerTimes({ ...base, juristic: "HANAFI" });

    expect(toMinutes(hanafi.asr)).toBeGreaterThan(toMinutes(shafi.asr));
    expect(hanafi.dhuhr).toBe(shafi.dhuhr);
  });

  it("applies +90m Isha after Maghrib for MAKKAH method", () => {
    const day = calculateDayPrayerTimes({
      year: 2026,
      month: 4,
      day: 10,
      latitude: 21.4225,
      longitude: 39.8262,
      timezone: "Asia/Riyadh",
      method: "MAKKAH",
      juristic: "SHAFI",
    });
    expect(toMinutes(day.isha) - toMinutes(day.maghrib)).toBe(90);
  });

  it("handles DST shift cleanly between winter and summer in Europe/Paris", () => {
    const winter = calculateDayPrayerTimes({
      year: 2026,
      month: 1,
      day: 15,
      latitude: 48.8566,
      longitude: 2.3522,
      timezone: "Europe/Paris",
      method: "UOIF",
      juristic: "SHAFI",
    });
    const summer = calculateDayPrayerTimes({
      year: 2026,
      month: 7,
      day: 15,
      latitude: 48.8566,
      longitude: 2.3522,
      timezone: "Europe/Paris",
      method: "UOIF",
      juristic: "SHAFI",
    });

    // Winter solar noon in Paris ~12:55 (UTC+1), Summer ~13:55 (UTC+2)
    expect(toMinutes(summer.dhuhr) - toMinutes(winter.dhuhr)).toBeGreaterThan(45);
  });

  it("generates 365 days for non-leap year and 366 days for leap year", () => {
    const common = generateYearPrayerSchedule({
      year: 2026,
      latitude: 6.9271,
      longitude: 79.8612,
      timezone: "Asia/Colombo",
      method: "MWL",
      juristic: "SHAFI",
    });
    const leap = generateYearPrayerSchedule({
      year: 2028,
      latitude: 6.9271,
      longitude: 79.8612,
      timezone: "Asia/Colombo",
      method: "ISNA",
      juristic: "SHAFI",
    });

    expect(common).toHaveLength(365);
    expect(leap).toHaveLength(366);
    expect(Object.keys(CALCULATION_METHODS)).toHaveLength(6);
  });
});
