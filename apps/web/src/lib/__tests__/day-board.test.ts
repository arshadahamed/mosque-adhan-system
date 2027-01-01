import { describe, expect, it } from "vitest";
import { boardDay, boardMoment, dayFilled, waitText, type BoardWidget } from "../day-board";

const PRAYERS = [
  { key: "fajr", label: "Fajr", adhan: "05:00", iqamah: "05:25" },
  { key: "dhuhr", label: "Dhuhr", adhan: "12:00", iqamah: "12:15" },
  { key: "asr", label: "Asr", adhan: "15:30", iqamah: "15:45" },
  { key: "maghrib", label: "Maghrib", adhan: "18:00", iqamah: null },
  { key: "isha", label: "Isha", adhan: "19:10", iqamah: "19:30" },
];

describe("boardMoment", () => {
  it("waits for the next adhan", () => {
    expect(boardMoment(PRAYERS, "13:16")).toEqual({ key: "asr", label: "Asr", waitingFor: "adhan", minutes: 134, tomorrow: false });
  });

  it("waits for the iqamah from the minute of the adhan until the iqamah", () => {
    expect(boardMoment(PRAYERS, "15:30")).toMatchObject({ key: "asr", waitingFor: "iqamah", minutes: 15 });
    expect(boardMoment(PRAYERS, "15:44")).toMatchObject({ key: "asr", waitingFor: "iqamah", minutes: 1 });
    expect(boardMoment(PRAYERS, "15:45")).toMatchObject({ key: "maghrib", waitingFor: "adhan" });
  });

  it("goes straight to the next prayer when one has no iqamah", () => {
    expect(boardMoment(PRAYERS, "18:01")).toMatchObject({ key: "isha", waitingFor: "adhan", minutes: 69 });
  });

  it("counts to tomorrow's Fajr after Isha", () => {
    expect(boardMoment(PRAYERS, "23:00", "05:01")).toEqual({ key: "fajr", label: "Fajr", waitingFor: "adhan", minutes: 361, tomorrow: true });
  });

  it("has nothing to say after Isha without a timetable for tomorrow", () => {
    expect(boardMoment(PRAYERS, "23:00")).toBeNull();
  });
});

describe("dayFilled", () => {
  // Five evenly spaced markers stand at 10, 30, 50, 70 and 90 percent.
  it("reaches a marker at its adhan and moves evenly in between", () => {
    expect(dayFilled(PRAYERS, "05:00")).toBeCloseTo(0.1);
    expect(dayFilled(PRAYERS, "08:30")).toBeCloseTo(0.2);
    expect(dayFilled(PRAYERS, "12:00")).toBeCloseTo(0.3);
    expect(dayFilled(PRAYERS, "19:10")).toBeCloseTo(0.9);
  });

  it("is empty before Fajr and stops at Isha", () => {
    expect(dayFilled(PRAYERS, "03:00")).toBe(0);
    expect(dayFilled(PRAYERS, "23:59")).toBeCloseTo(0.9);
  });
});

describe("waitText", () => {
  it.each([
    [0, "now"],
    [1, "in 1 min"],
    [59, "in 59 min"],
    [60, "in 1 h"],
    [134, "in 2 h 14 min"],
  ])("%i minutes is %s", (minutes, text) => expect(waitText(minutes)).toBe(text));
});

describe("boardDay", () => {
  const times = { fajr: "05:00", shuruq: "06:20", dhuhr: "12:00", asr: "15:30", maghrib: "18:00", isha: "19:10" };
  const day = (month: number, d: number, more = {}) => ({ year: 2026, month, day: d, ...times, ...more });
  const widget = (config = {}): BoardWidget => ({
    mosque: { timezone: "Asia/Colombo", config: { iqama: { fajr: { mode: "delay", value: 25 }, dhuhr: { mode: "delay", value: 15 } }, jumua: { times: ["12:20"] }, ...config } },
    today: day(12, 30),
    days: [day(12, 30), day(12, 31, { fajr: "05:01" })],
  });

  it("shows adhan with the mosque's correction, and iqamah after it", () => {
    const board = boardDay(widget({ offsets: { fajr: 2 } }), { date: "2026-12-30", time: "10:00" });
    expect(board?.prayers[0]).toEqual({ key: "fajr", label: "Fajr", adhan: "05:02", iqamah: "05:27" });
    expect(board?.sunrise).toBe("06:20");
    expect(board?.tomorrowFajr).toBe("05:03");
  });

  it("has no iqamah when the mosque has switched it off", () => {
    const board = boardDay(widget({ iqama: { enabled: false } }), { date: "2026-12-30", time: "10:00" });
    expect(board?.prayers.map((p) => p.iqamah)).toEqual([null, null, null, null, null]);
  });

  it("moves to the new day when the page stays open past midnight", () => {
    expect(boardDay(widget(), { date: "2026-12-31", time: "00:01" })?.prayers[0].adhan).toBe("05:01");
  });

  it("shows Jumu'ah in place of Dhuhr on a Friday", () => {
    const friday = { ...widget(), today: day(1, 1), days: [{ ...day(1, 1), year: 2027 }] };
    expect(boardDay(friday, { date: "2027-01-01", time: "09:00" })?.prayers[1]).toEqual({
      key: "dhuhr", label: "Jumu'ah", adhan: "12:20", iqamah: null,
    });
  });

  it("keeps Dhuhr on a Friday when the mosque has no Jumu'ah", () => {
    const friday = { ...widget({ jumua: { enabled: false } }), days: [{ ...day(1, 1), year: 2027 }] };
    expect(boardDay(friday, { date: "2027-01-01", time: "09:00" })?.prayers[1].label).toBe("Dhuhr");
  });

  it("is empty without a timetable", () => {
    expect(boardDay({ mosque: {}, today: null }, { date: "2026-12-30", time: "10:00" })).toBeNull();
  });
});
