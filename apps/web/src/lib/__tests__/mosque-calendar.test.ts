import { describe, expect, it } from "vitest";
import { buildMosqueCalendar, wallTimeToUtc, type CalendarWidget } from "../mosque-calendar";

const widget: CalendarWidget = {
  generatedAt: "2026-12-31T08:00:00.000Z",
  mosque: {
    id: "m1",
    name: "Al-Azhar, Galgamuwa",
    timezone: "Asia/Colombo",
    config: {
      regional: { timeFormat: "12" },
      offsets: { fajr: 2 },
      iqama: {
        enabled: true,
        fajr: { mode: "delay", value: 20 },
        changes: [{ from: "2027-01-02", prayer: "fajr", mode: "fixed", value: "05:30" }],
      },
      jumua: {
        time1: "12:30",
        rota: [{ date: "2027-01-01", session: 1, khateeb: "Imam Yusuf", topic: "Patience" }],
      },
    },
  },
  days: [
    { year: 2027, month: 1, day: 1, fajr: "04:58", shuruq: "06:21", dhuhr: "12:13", asr: "15:34", maghrib: "18:04", isha: "19:18", estimatedFromYear: 2026 },
    { year: 2027, month: 1, day: 2, fajr: "04:58", shuruq: "06:21", dhuhr: "12:13", asr: "15:34", maghrib: "18:04", isha: "19:18" },
  ],
  upcomingEvents: [{ id: "e1", title: "Tafsir night", startsAt: "2027-01-05T13:30:00.000Z" }],
};

const event = (ics: string, uid: string) =>
  ics.replace(/\r\n /g, "").split("BEGIN:VEVENT").find((block) => block.includes(`UID:${uid}@`)) ?? "";

describe("wallTimeToUtc", () => {
  it("follows the mosque's clock through a time change", () => {
    expect(new Date(wallTimeToUtc("2027-03-27", "12:50", "Europe/Paris")).toISOString()).toBe("2027-03-27T11:50:00.000Z");
    expect(new Date(wallTimeToUtc("2027-03-28", "13:50", "Europe/Paris")).toISOString()).toBe("2027-03-28T11:50:00.000Z");
    expect(new Date(wallTimeToUtc("2027-01-01", "05:00", "Asia/Colombo")).toISOString()).toBe("2026-12-31T23:30:00.000Z");
  });
});

describe("buildMosqueCalendar", () => {
  const ics = buildMosqueCalendar(widget);

  it("uses the adhan offset, the iqamah and any scheduled change", () => {
    expect(event(ics, "2027-01-01-fajr")).toContain("DTSTART:20261231T233000Z");
    expect(event(ics, "2027-01-01-fajr")).toContain("SUMMARY:Fajr\\, iqamah 5:20 AM");
    expect(event(ics, "2027-01-01-fajr")).toContain("Based on the 2026 timetable");
    expect(event(ics, "2027-01-02-fajr")).toContain("SUMMARY:Fajr\\, iqamah 5:30 AM");
  });

  it("uses Ramadan iqamah times, with the mosque's Hijri adjustment", () => {
    const iqama = { fajr: { mode: "delay", value: 20 }, ramadan: { enabled: true, fajr: { mode: "delay", value: 10 } } };
    const firstFast = { ...widget.days![1], month: 2, day: 8 };
    const feed = (hijriAdjust: number) =>
      buildMosqueCalendar({
        ...widget,
        mosque: { ...widget.mosque, config: { regional: { timeFormat: "24", hijriAdjust }, iqama } },
        days: [firstFast],
      });
    expect(event(feed(0), "2027-02-08-fajr")).toContain("SUMMARY:Fajr\\, iqamah 05:08");
    expect(event(feed(-1), "2027-02-08-fajr")).toContain("SUMMARY:Fajr\\, iqamah 05:18");
  });

  it("replaces Dhuhr with Jumu'ah on Fridays only", () => {
    expect(event(ics, "2027-01-01-dhuhr")).toBe("");
    expect(event(ics, "2027-01-01-jumua-1")).toContain("SUMMARY:Jumu'ah\\, Imam Yusuf");
    expect(event(ics, "2027-01-01-jumua-1")).toContain("DESCRIPTION:Patience");
    expect(event(ics, "2027-01-02-dhuhr")).not.toBe("");
    expect(event(ics, "2027-01-02-jumua-1")).toBe("");
  });

  it("puts a speaker at Dhuhr when no Jumu'ah time is set, and leaves other Fridays alone", () => {
    const jumua = { rota: [{ date: "2027-01-01", session: 1, khateeb: "Imam Yusuf" }] };
    const withConfig = (value: Record<string, unknown>) =>
      buildMosqueCalendar({
        ...widget,
        mosque: { ...widget.mosque, config: { ...widget.mosque.config, jumua: value } },
      });
    expect(event(withConfig(jumua), "2027-01-01-jumua-1")).toContain("DTSTART:20270101T064300Z");
    expect(event(withConfig({}), "2027-01-01-jumua-1")).toBe("");
    expect(event(withConfig({}), "2027-01-01-dhuhr")).not.toBe("");
    expect(event(withConfig({ ...jumua, enabled: false }), "2027-01-01-jumua-1")).toBe("");
  });

  it("includes mosque events and keeps lines within the size limit", () => {
    expect(event(ics, "event-e1")).toContain("DTEND:20270105T143000Z");
    const arabic = buildMosqueCalendar({ ...widget, mosque: { ...widget.mosque, name: "مسجد ".repeat(30) } });
    for (const line of arabic.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(arabic.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(arabic.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});
