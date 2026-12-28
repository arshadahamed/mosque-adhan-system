import { describe, it, expect } from "vitest";
import { applyFixingRulesToDay } from "../prayer-fixing.js";

const SAMPLE_DAY = {
  day: 15,
  fajr: "03:15",
  shuruq: "05:45",
  dhuhr: "13:10",
  asr: "17:15",
  maghrib: "21:20",
  isha: "23:10",
};

describe("applyFixingRulesToDay (SRS FR-3.6)", () => {
  it("clamps Fajr to a minimum floor and Isha to a maximum ceiling", () => {
    const out = applyFixingRulesToDay(SAMPLE_DAY, {
      clamps: {
        fajr: { min: "04:00" },
        isha: { max: "22:30" },
      },
    });
    expect(out.fajr).toBe("04:00");
    expect(out.isha).toBe("22:30");
    expect(out.dhuhr).toBe("13:10");
  });

  it("computes relative offsets from Shuruq, Asr, and Maghrib", () => {
    const out = applyFixingRulesToDay(SAMPLE_DAY, {
      fajrBeforeShuruqMins: 90,
      dhuhrBeforeAsrMins: 210,
      ishaAfterMaghribMins: 75,
    });
    expect(out.fajr).toBe("04:15");
    expect(out.dhuhr).toBe("13:45");
    expect(out.isha).toBe("22:35");
  });

  it("applies relative anchor first and enforces clamp bounds afterward", () => {
    const out = applyFixingRulesToDay(SAMPLE_DAY, {
      ishaAfterMaghribMins: 90, // 21:20 + 90m = 22:50
      clamps: {
        isha: { max: "22:30" },
      },
    });
    expect(out.isha).toBe("22:30");
  });
});
