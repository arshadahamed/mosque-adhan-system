import { describe, expect, it } from "vitest";
import { adhanDurations, countdownPlan, durationText } from "../adhan-duration";

describe("adhanDurations", () => {
  it("offers no adhan screen, then 1 to 10 minutes in half-minute steps", () => {
    const durations = adhanDurations(3);
    expect(durations.slice(0, 5)).toEqual([0, 1, 1.5, 2, 2.5]);
    expect(durations.at(-1)).toBe(10);
  });

  it("keeps an unusual duration that was saved before", () => {
    expect(adhanDurations(3.25).slice(4, 8)).toEqual([2.5, 3, 3.25, 3.5]);
    expect(adhanDurations(12).at(-1)).toBe(12);
  });
});

describe("durationText", () => {
  it("says minutes and seconds in words", () => {
    expect(durationText(4)).toBe("4 min");
    expect(durationText(4.5)).toBe("4 min 30 sec");
    expect(durationText(0.5)).toBe("30 sec");
  });
});

describe("countdownPlan", () => {
  const prayers = [
    { key: "dhuhr", label: "Dhuhr", adhan: "12:15", iqamaTime: "12:30", hasIqamah: true },
    { key: "maghrib", label: "Maghrib", adhan: "18:03", iqamaTime: "18:08", hasIqamah: true },
    { key: "isha", label: "Isha", adhan: "19:17", iqamaTime: "19:17", hasIqamah: false },
  ];
  const tuesday = new Date(2026, 11, 29, 9);
  const friday = new Date(2027, 0, 1, 9);
  const countdowns = (day: Date, settings: Parameters<typeof countdownPlan>[2]) =>
    countdownPlan(day, prayers, settings).map((p) => p.countdown);

  it("says when each countdown starts and how long it runs", () => {
    expect(countdowns(tuesday, { athan: { duration: 4 } })).toEqual([
      { from: "12:19", mins: 11 },
      { from: "18:07", mins: 1 },
      "no-iqamah",
    ]);
    expect(countdowns(tuesday, { athan: { duration: 2.5 } })[0]).toEqual({ from: "12:17:30", mins: 12.5 });
  });

  it("points out a prayer whose adhan screen lasts until the iqamah", () => {
    expect(countdowns(tuesday, { athan: { duration: 5 } })[1]).toBe("no-time");
  });

  it("starts at the adhan for a prayer without an adhan screen", () => {
    const settings = { athan: { duration: 5, maghribEnabled: false } };
    expect(countdowns(tuesday, settings)[1]).toEqual({ from: "18:03", mins: 5 });
  });

  it("knows that Jumu'ah replaces Dhuhr on Fridays", () => {
    expect(countdowns(friday, { athan: { duration: 4 } })[0]).toBe("jumuah");
    expect(countdowns(friday, { athan: { duration: 4 }, jumua: { enabled: false } })[0]).toEqual({
      from: "12:19",
      mins: 11,
    });
  });
});
