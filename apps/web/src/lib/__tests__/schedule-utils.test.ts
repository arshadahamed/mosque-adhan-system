import { describe, expect, it } from "vitest";
import {
  comingFriday,
  effectiveIqama,
  iqamahNotices,
  mosqueNow,
  newerWidget,
  nextFridays,
  nextRamadan,
  usualIqama,
  offlineNote,
  widgetForDate,
  withCurrentNotices,
  type ScheduleDay,
} from "../schedule-utils";

const day = (year: number, month: number, d: number, fajr: string): ScheduleDay => ({
  year, month, day: d, fajr, shuruq: "06:20", dhuhr: "12:12", asr: "15:33", maghrib: "18:03", isha: "19:17",
});

const iqama = {
  enabled: true,
  fajr: { mode: "delay", value: 20 },
  isha: { mode: "delay", value: 10 },
  changes: [
    { from: "2027-01-02", prayer: "fajr", mode: "fixed", value: "05:30" },
    { from: "2027-01-02", prayer: "isha", mode: "delay", value: 15 },
    { from: "2027-02-01", prayer: "isha", mode: "fixed", value: "20:00" },
  ],
};

const widget = {
  generatedAt: "2026-12-31T08:00:00.000Z",
  mosque: { timezone: "Asia/Colombo", config: { iqama } },
  today: { fajr: "server" } as unknown,
  tomorrow: null as unknown,
  days: [day(2026, 12, 31, "04:57"), day(2027, 1, 1, "04:58"), day(2027, 1, 2, "04:59")],
};

describe("widgetForDate", () => {
  it("moves to the next day without a new download", () => {
    const next = widgetForDate(widget, "2027-01-01");
    expect(next.today).toMatchObject({ fajr: "04:58" });
    expect(next.tomorrow).toMatchObject({ fajr: "04:59" });
  });

  it("uses tomorrow's iqamah rule for tomorrow's Fajr", () => {
    const next = widgetForDate(widget, "2027-01-01");
    expect(next.mosque.config.iqama.fajr).toEqual({ mode: "delay", value: 20 });
    expect(next.tomorrowFajrRule).toEqual({ mode: "fixed", value: "05:30" });
  });

  it("shows nothing rather than wrong times once the saved days run out", () => {
    expect(widgetForDate(widget, "2027-01-03").today).toBeNull();
  });

  it("trusts the server when the device clock is behind", () => {
    expect(widgetForDate(widget, "2020-01-01").today).toEqual({ fajr: "server" });
  });

  it("still works with a saved copy from before day lists existed", () => {
    const old = { mosque: { timezone: "UTC" }, today: { fajr: "05:00" }, tomorrow: null };
    expect(widgetForDate(old, "2027-01-01").today).toEqual({ fajr: "05:00" });
  });
});

describe("a screen that stays without internet", () => {
  it("uses the year of times it saved once the first weeks run out", () => {
    const later = [day(2027, 1, 3, "05:00"), day(2027, 6, 1, "03:10"), day(2027, 6, 2, "03:09")];
    const june = widgetForDate(widget, "2027-06-01", later);
    expect(june.today).toMatchObject({ fajr: "03:10" });
    expect(june.tomorrow).toMatchObject({ fajr: "03:09" });
    // The newest copy wins where both have the day
    expect(widgetForDate(widget, "2027-01-02", [day(2027, 1, 2, "09:99")]).today).toMatchObject({ fajr: "04:59" });
    expect(widgetForDate(widget, "2027-01-02", later).tomorrow).toMatchObject({ fajr: "05:00" });
  });

  it("says so in the footer, and points out a clock that has fallen behind", () => {
    const savedAt = Date.parse("2027-01-01T12:00:00Z");
    expect(offlineNote(false, savedAt + 60_000, savedAt)).toBeNull();
    expect(offlineNote(true, savedAt + 60_000, savedAt)).toBe("Offline, showing saved times");
    expect(offlineNote(true, savedAt - 60_000, savedAt)).toBe("Offline, showing saved times"); // within a few minutes
    expect(offlineNote(true, savedAt - 3 * 3600_000, savedAt)).toBe("Offline, device clock is wrong");
    expect(offlineNote(true, 0, savedAt)).toBe("Offline, showing saved times"); // clock not read yet
  });

  it("starts and ends notices and events on time", () => {
    const at = (iso: string) => Date.parse(iso);
    const screen = {
      ...widget,
      announcements: [
        { id: "always", sortOrder: 2 },
        { id: "ends", sortOrder: 3, startsAt: "2026-12-01T00:00:00Z", endsAt: "2027-01-02T00:00:00Z" },
      ],
      laterAnnouncements: [{ id: "starts", sortOrder: 1, startsAt: "2027-01-01T00:00:00Z", endsAt: null }],
      upcomingEvents: [{ id: "past", startsAt: "2027-01-01T18:00:00Z" }, { id: "next", startsAt: "2027-01-09T18:00:00Z" }],
    };
    const ids = (iso: string) => withCurrentNotices(screen, at(iso)).announcements.map((a) => a.id);
    expect(ids("2026-12-31T12:00:00Z")).toEqual(["always", "ends"]);
    expect(ids("2027-01-01T12:00:00Z")).toEqual(["starts", "always", "ends"]);
    expect(ids("2027-01-03T12:00:00Z")).toEqual(["starts", "always"]);
    // The Eid screen receives lists that were already sorted out once
    const twice = withCurrentNotices(withCurrentNotices(screen, at("2027-01-01T12:00:00Z")), at("2027-01-01T12:00:00Z"));
    expect(twice.announcements.map((a) => a.id)).toEqual(["starts", "always", "ends"]);
    const phone = { ...widget, mobileAnnouncements: screen.announcements };
    expect(withCurrentNotices(phone, at("2027-01-03T12:00:00Z")).mobileAnnouncements).toEqual([screen.announcements[0]]);
    expect(withCurrentNotices(screen, at("2027-01-03T12:00:00Z")).upcomingEvents).toEqual([screen.upcomingEvents[1]]);
    expect(withCurrentNotices(widget, at("2027-01-03T12:00:00Z"))).toEqual(widget);
  });
});

describe("iqamah changes", () => {
  it("applies each change from its own date", () => {
    expect(effectiveIqama(iqama, "2027-01-01").isha).toEqual({ mode: "delay", value: 10 });
    expect(effectiveIqama(iqama, "2027-01-15").isha).toEqual({ mode: "delay", value: 15 });
    expect(effectiveIqama(iqama, "2027-02-01").isha).toEqual({ mode: "fixed", value: "20:00" });
  });

  it("announces changes in the coming week only", () => {
    expect(iqamahNotices(iqama, "2026-12-30", (t) => t)).toEqual([
      "New iqamah from Saturday 2 January: Fajr at 05:30, Isha 15 minutes after the adhan",
    ]);
    expect(iqamahNotices(iqama, "2027-01-02", (t) => t)).toEqual([]);
    expect(iqamahNotices({ ...iqama, enabled: false }, "2026-12-30", (t) => t)).toEqual([]);
  });
});

describe("iqamah times on chosen weekdays", () => {
  const weekly = {
    fajr: { mode: "delay", value: 20 },
    dhuhr: { mode: "delay", value: 15 },
    weekdays: [{ prayer: "fajr", days: [6, 0], mode: "fixed", value: "06:30" }],
  };

  it("apply on those days only, and to that prayer only", () => {
    const on = (key: string) => effectiveIqama(weekly, key);
    expect(on("2027-01-01").fajr).toEqual({ mode: "delay", value: 20 }); // Friday
    expect(on("2027-01-02").fajr).toEqual({ mode: "fixed", value: "06:30" }); // Saturday
    expect(on("2027-01-03").fajr).toEqual({ mode: "fixed", value: "06:30" }); // Sunday
    expect(on("2027-01-04").fajr).toEqual({ mode: "delay", value: 20 }); // Monday
    expect(on("2027-01-02").dhuhr).toEqual({ mode: "delay", value: 15 });
  });

  it("stay on top of a planned change to the usual time", () => {
    const planned = { ...weekly, changes: [{ from: "2027-01-01", prayer: "fajr", mode: "fixed", value: "05:45" }] };
    expect(effectiveIqama(planned, "2027-01-02").fajr).toEqual({ mode: "fixed", value: "06:30" });
    expect(effectiveIqama(planned, "2027-01-04").fajr).toEqual({ mode: "fixed", value: "05:45" });
    expect(usualIqama(planned, "2027-01-02").fajr).toEqual({ mode: "fixed", value: "05:45" });
  });

  it("are ignored when the saved list is damaged", () => {
    expect(effectiveIqama({ ...weekly, weekdays: "x" }, "2027-01-02").fajr).toEqual({ mode: "delay", value: 20 });
    expect(effectiveIqama({ ...weekly, weekdays: [null, {}] }, "2027-01-02").fajr).toEqual({ mode: "delay", value: 20 });
  });
});

// Umm al-Qura: Ramadan 1448 runs from Monday 8 February to Monday 8 March 2027.
describe("Ramadan iqamah times", () => {
  const usual = { mode: "delay", value: 15 };
  const fajr = { mode: "delay", value: 10 };
  const isha = { mode: "fixed", value: "20:30" };
  const config = { fajr: usual, asr: usual, isha: usual, ramadan: { enabled: true, fajr, isha } };

  it("start and end by themselves", () => {
    expect(effectiveIqama(config, "2027-02-07").fajr).toEqual(usual);
    expect(effectiveIqama(config, "2027-02-08").fajr).toEqual(fajr);
    expect(effectiveIqama(config, "2027-03-08").fajr).toEqual(fajr);
    expect(effectiveIqama(config, "2027-03-09").fajr).toEqual(usual);
  });

  it("change Isha from the evening before the first fast until the last Tharaweeh", () => {
    expect(effectiveIqama(config, "2027-02-06").isha).toEqual(usual);
    expect(effectiveIqama(config, "2027-02-07").isha).toEqual(isha);
    expect(effectiveIqama(config, "2027-03-07").isha).toEqual(isha);
    expect(effectiveIqama(config, "2027-03-08").isha).toEqual(usual);
  });

  it("follow the mosque's own Hijri date adjustment", () => {
    expect(effectiveIqama(config, "2027-02-08", -1).fajr).toEqual(usual);
    expect(effectiveIqama(config, "2027-02-09", -1).fajr).toEqual(fajr);
  });

  it("leave prayers without a Ramadan time as usual", () => {
    expect(effectiveIqama(config, "2027-02-10").asr).toEqual(usual);
  });

  it("win over weekday times, and do nothing when switched off", () => {
    const both = { ...config, weekdays: [{ prayer: "fajr", days: [1], mode: "fixed", value: "06:30" }] };
    expect(effectiveIqama(both, "2027-02-08").fajr).toEqual(fajr);
    const off = { ...config, ramadan: { ...config.ramadan, enabled: false } };
    expect(effectiveIqama(off, "2027-02-08").fajr).toEqual(usual);
  });

  it("reach the screens, including tomorrow's Fajr", () => {
    const screen = {
      mosque: { config: { iqama: config, regional: { hijriAdjust: 0 } } },
      today: null as unknown,
    };
    expect(widgetForDate(screen, "2027-02-07").tomorrowFajrRule).toEqual(fajr);
    expect(widgetForDate(screen, "2027-02-08").mosque.config.iqama.fajr).toEqual(fajr);
    const adjusted = { ...screen, mosque: { config: { iqama: config, regional: { hijriAdjust: -1 } } } };
    expect(widgetForDate(adjusted, "2027-02-08").mosque.config.iqama.fajr).toEqual(usual);
  });

  it("hold back announcements of a change that Ramadan times will cover", () => {
    const planned = {
      ...config,
      changes: [
        { from: "2027-02-10", prayer: "fajr", mode: "fixed", value: "05:30" },
        { from: "2027-02-10", prayer: "asr", mode: "fixed", value: "16:00" },
      ],
    };
    expect(iqamahNotices(planned, "2027-02-08", (t) => t)).toEqual([
      "New iqamah from Wednesday 10 February: Asr at 16:00",
    ]);
  });
});

describe("half-filled iqamah times", () => {
  it("fall back to the usual time instead of hiding the iqamah", () => {
    const usual = { mode: "delay", value: 20 };
    const config = {
      fajr: usual,
      asr: usual,
      weekdays: [{ prayer: "fajr", days: [1], mode: "fixed", value: "" }],
      ramadan: { enabled: true, asr: { mode: "fixed", value: "" } },
    };
    expect(effectiveIqama(config, "2027-02-08").fajr).toEqual(usual);
    expect(effectiveIqama(config, "2027-02-08").asr).toEqual(usual);
  });
});

describe("nextRamadan", () => {
  it("gives the coming Ramadan, or the current one until it ends", () => {
    const ramadan = { from: "2027-02-08", to: "2027-03-08" };
    expect(nextRamadan("2026-12-29")).toEqual(ramadan);
    expect(nextRamadan("2027-02-20")).toEqual(ramadan);
    expect(nextRamadan("2027-03-08")).toEqual(ramadan);
    expect(nextRamadan("2027-03-09")?.from).toBe("2028-01-28");
  });

  it("follows the mosque's Hijri date adjustment", () => {
    expect(nextRamadan("2026-12-29", -1)).toEqual({ from: "2027-02-09", to: "2027-03-09" });
  });
});

describe("rounded iqamah times", () => {
  const config = {
    fajr: { mode: "fixed", value: "05:32" },
    dhuhr: 15,
    asr: { mode: "delay", value: 0 },
    maghrib: { mode: "delay", value: 5 },
    isha: { mode: "none" },
    roundTo: 5,
  };

  it("cover waits after the adhan, but not fixed times or an iqamah straight after the adhan", () => {
    const rules = effectiveIqama(config, "2027-01-01");
    expect(rules.dhuhr).toEqual({ mode: "delay", value: 15, roundTo: 5 });
    expect(rules.fajr).toEqual({ mode: "fixed", value: "05:32" });
    expect(rules.asr).toEqual({ mode: "delay", value: 0 });
    expect(rules.isha).toEqual({ mode: "none" });
  });

  it("leave Maghrib exact unless it is asked for", () => {
    expect(effectiveIqama(config, "2027-01-01").maghrib).toEqual({ mode: "delay", value: 5 });
    expect(effectiveIqama({ ...config, roundMaghrib: true }, "2027-01-01").maghrib).toEqual({
      mode: "delay", value: 5, roundTo: 5,
    });
  });

  it("also cover weekday, Ramadan and planned times", () => {
    const all = {
      ...config,
      changes: [{ from: "2027-01-01", prayer: "dhuhr", mode: "delay", value: 20 }],
      ramadan: { enabled: true, fajr: { mode: "delay", value: 10 } },
    };
    expect(effectiveIqama(all, "2027-01-04").dhuhr).toEqual({ mode: "delay", value: 20, roundTo: 5 });
    expect(effectiveIqama(all, "2027-02-08").fajr).toEqual({ mode: "delay", value: 10, roundTo: 5 });
  });

  it("are announced as an approximate wait", () => {
    const planned = { ...config, changes: [{ from: "2027-01-02", prayer: "dhuhr", mode: "delay", value: 20 }] };
    expect(iqamahNotices(planned, "2027-01-01", (t) => t)).toEqual([
      "New iqamah from Saturday 2 January: Dhuhr about 20 minutes after the adhan",
    ]);
  });
});

describe("the date and time at the mosque", () => {
  const evening = new Date("2026-12-29T20:00:00Z");

  it("follows the mosque's time zone, not the computer's", () => {
    expect(mosqueNow(evening, "Asia/Colombo")).toEqual({ date: "2026-12-30", time: "01:30", zone: "Sri Lanka Time" });
    expect(mosqueNow(evening, "America/Toronto")).toMatchObject({ date: "2026-12-29", time: "15:00" });
  });

  it("names no place when the time zone is unknown", () => {
    expect(mosqueNow(evening, "Nowhere/Land").zone).toBe("");
  });
});

describe("Friday rota", () => {
  it("lists Fridays including today", () => {
    expect(nextFridays("2027-01-01", 2)).toEqual(["2027-01-01", "2027-01-08"]);
    expect(nextFridays("2027-01-02", 1)).toEqual(["2027-01-08"]);
  });

  it("finds the coming Friday only", () => {
    const rota = [
      { date: "2027-01-08", session: 2, khateeb: "B" },
      { date: "2027-01-08", session: 1, khateeb: "A" },
      { date: "2027-01-15", session: 1, khateeb: "C" },
    ];
    expect(comingFriday({ rota }, "2027-01-05")?.entries.map((e) => e.khateeb)).toEqual(["A", "B"]);
    expect(comingFriday({ rota }, "2026-12-30")).toBeNull();
    expect(comingFriday({ rota: "broken" }, "2027-01-05")).toBeNull();
  });
});

describe("newerWidget", () => {
  it("keeps the most recently generated copy", () => {
    const old = { ...widget, generatedAt: "2026-12-01T00:00:00.000Z" };
    expect(newerWidget(old, widget)).toBe(widget);
    expect(newerWidget(widget, old)).toBe(widget);
    expect(newerWidget(null, old)).toBe(old);
  });
});
