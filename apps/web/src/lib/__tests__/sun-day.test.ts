import { describe, expect, it } from "vitest";
import { DAY_END, DAY_START, inDay, introStart, partOfDay, sunAt } from "@/lib/sun-day";

const at = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

describe("sunAt", () => {
  it("rises after Fajr, stands highest at Dhuhr and sets at Maghrib", () => {
    expect(sunAt(at("05:10")).up).toBeLessThan(-0.25);
    expect(Math.abs(sunAt(at("06:28")).up)).toBeLessThan(0.02);
    expect(sunAt(at("12:15")).up).toBeGreaterThan(0.95);
    expect(Math.abs(sunAt(at("18:20")).up)).toBeLessThan(0.02);
    expect(sunAt(at("19:40")).up).toBeLessThan(-0.25);
  });

  it("goes from left to right during the day", () => {
    const across = ["06:28", "09:00", "12:15", "15:35", "18:20"].map((t) => sunAt(at(t)).across);
    expect(across).toEqual([...across].sort((a, b) => a - b));
    expect(across[0]).toBeCloseTo(-1, 1);
    expect(across[4]).toBeCloseTo(1, 1);
  });

  it("moves without jumps, also through midnight", () => {
    for (let m = DAY_START; m < DAY_END; m++) {
      expect(Math.abs(sunAt(m + 1).up - sunAt(m).up)).toBeLessThan(0.01);
      expect(Math.abs(sunAt(m + 1).across - sunAt(m).across)).toBeLessThan(0.01);
    }
  });
});

describe("partOfDay", () => {
  it.each([
    ["04:30", null],
    ["05:10", "fajr"],
    ["07:00", "sunrise"],
    ["12:15", "dhuhr"],
    ["15:35", "asr"],
    ["18:20", "maghrib"],
    ["19:40", "isha"],
    ["23:00", "isha"],
  ])("at %s it is %s", (time, key) => {
    expect(partOfDay(at(time)).key).toBe(key);
  });

  it("says something about the sky at every minute", () => {
    for (let m = DAY_START; m <= DAY_END; m++) expect(partOfDay(m).text.length).toBeGreaterThan(5);
  });
});

describe("inDay", () => {
  it("puts the hours after midnight at the end of the slider", () => {
    expect(inDay(at("01:26"))).toBe(1440 + at("01:26"));
    expect(inDay(at("03:00"))).toBe(at("03:00"));
    expect(inDay(at("14:00"))).toBe(at("14:00"));
  });
});

describe("introStart", () => {
  it("lets the sun travel to the present time without ever going back", () => {
    for (let m = DAY_START; m <= DAY_END; m++) {
      expect(introStart(m)).toBeLessThanOrEqual(m);
      expect(introStart(m)).toBeGreaterThanOrEqual(DAY_START);
    }
    expect(introStart(at("14:00"))).toBe(at("05:10"));
  });
});
