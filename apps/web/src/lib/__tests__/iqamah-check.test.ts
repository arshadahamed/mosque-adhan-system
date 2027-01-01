import { describe, expect, it } from "vitest";
import { describeClash, findIqamahClashes } from "../iqamah-check";
import type { ScheduleDay } from "../schedule-utils";

/** January 2027 with a Dhuhr adhan that moves one minute later every day, from 12:46. */
const january: ScheduleDay[] = Array.from({ length: 31 }, (_, i) => ({
  year: 2027, month: 1, day: i + 1,
  fajr: "05:00", shuruq: "06:20", asr: "15:30", maghrib: "18:00", isha: "19:15",
  dhuhr: i < 14 ? `12:${46 + i}` : `13:${String(i - 14).padStart(2, "0")}`,
}));
const fixed = (value: string) => ({ mode: "fixed", value });

describe("findIqamahClashes", () => {
  it("finds the first day a fixed iqamah falls before the adhan", () => {
    // The adhan reaches 13:00 on 15 January and passes it on the 16th
    expect(findIqamahClashes(january, { iqama: { dhuhr: fixed("13:00") } })).toEqual([
      { prayer: "dhuhr", iqamah: "13:00", kind: "before", from: "2027-01-16", adhan: "13:01", days: 16 },
    ]);
  });

  it("finds an iqamah less than 5 minutes after the adhan", () => {
    const days = january.slice(0, 13); // adhan up to 12:58
    expect(findIqamahClashes(days, { iqama: { dhuhr: fixed("13:00") } })).toEqual([
      { prayer: "dhuhr", iqamah: "13:00", kind: "close", from: "2027-01-11", adhan: "12:56", days: 3 },
    ]);
  });

  it("uses the adhan as shown on the screens, with the mosque's adjustment", () => {
    const days = january.slice(0, 1);
    const iqama = { asr: fixed("15:40") };
    expect(findIqamahClashes(days, { iqama })).toEqual([]);
    expect(findIqamahClashes(days, { iqama, offsets: { asr: 12 } })).toMatchObject([
      { prayer: "asr", kind: "before", adhan: "15:42" },
    ]);
  });

  it("checks planned, weekday and Ramadan times on the days they apply", () => {
    const iqama = {
      asr: fixed("15:45"),
      isha: fixed("19:30"),
      changes: [{ from: "2027-01-20", prayer: "asr", mode: "fixed", value: "15:00" }],
      weekdays: [{ prayer: "isha", days: [6], mode: "fixed", value: "19:00" }],
    };
    expect(findIqamahClashes(january, { iqama })).toEqual([
      { prayer: "isha", iqamah: "19:00", kind: "before", from: "2027-01-02", adhan: "19:15", days: 5 },
      { prayer: "asr", iqamah: "15:00", kind: "before", from: "2027-01-20", adhan: "15:30", days: 12 },
    ]);
    const february = [{ ...january[0], month: 2, day: 8 }];
    const ramadan = { asr: fixed("15:45"), ramadan: { enabled: true, asr: fixed("15:20") } };
    expect(findIqamahClashes(february, { iqama: ramadan })).toMatchObject([{ iqamah: "15:20", kind: "before" }]);
  });

  it("accepts an Isha iqamah just after midnight", () => {
    const summer = [{ ...january[0], isha: "23:50" }];
    expect(findIqamahClashes(summer, { iqama: { isha: fixed("00:10") } })).toEqual([]);
  });

  it("stays quiet for waits after the adhan, and when iqamah times are off", () => {
    expect(findIqamahClashes(january, { iqama: { dhuhr: { mode: "delay", value: 0 } } })).toEqual([]);
    expect(findIqamahClashes(january, { iqama: { enabled: false, dhuhr: fixed("13:00") } })).toEqual([]);
    expect(findIqamahClashes(january, {})).toEqual([]);
  });
});

describe("describeClash", () => {
  const clash = { prayer: "fajr", iqamah: "05:30", from: "2027-06-12", adhan: "05:31", days: 45 } as const;

  it("says when it starts and how often it happens", () => {
    expect(describeClash({ ...clash, kind: "before" })).toBe(
      "Fajr iqamah at 05:30 comes before the adhan on 45 days, starting 12 June 2027, when the adhan is at 05:31."
    );
    expect(describeClash({ ...clash, kind: "close", adhan: "05:27", days: 1 })).toBe(
      "Fajr iqamah at 05:30 is less than 5 minutes after the adhan on 12 June 2027, when the adhan is at 05:27."
    );
  });
});
