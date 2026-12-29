import { describe, expect, it } from "vitest";
import { getNextPrayer } from "../display-utils";
import {
  countdownParts,
  daysToEids,
  eidMorning,
  eidNotes,
  eidPrayers,
  nextEidDay,
  nextOnEid,
  takbirNow,
  turnOf,
  type EidSettings,
} from "../eid";

const at = (time: string, [month, day] = [3, 9]) => {
  const [h, m, s = 0] = time.split(":").map(Number);
  return new Date(2027, month - 1, day, h, m, s);
};

const settings: EidSettings = {
  time1: "06:45",
  imam1: "Sheikh Mohamed Rasheed",
  location1: "Main prayer hall",
  time2: "08:00",
  imam2: "Imam Bilal Hassan",
  time3: "09:15",
  location3: "Al-Azhar school grounds",
};
const states = (time: string, change: EidSettings = {}) =>
  eidPrayers({ ...settings, ...change }, at(time)).map((p) => p.state);

describe("eidPrayers", () => {
  it("lists every prayer with its time, imam and place", () => {
    expect(eidPrayers(settings, at("06:00"))).toEqual([
      { order: "1st", time: "06:45", imam: "Sheikh Mohamed Rasheed", place: "Main prayer hall", state: "next" },
      { order: "2nd", time: "08:00", imam: "Imam Bilal Hassan", place: undefined, state: "later" },
      { order: "3rd", time: "09:15", imam: undefined, place: "Al-Azhar school grounds", state: "later" },
    ]);
  });

  it("numbers them by the time they begin, not by the box they were typed in", () => {
    const typed = { time1: "08:00", imam1: " Imam Bilal ", time2: " ", time3: "06:45", imam3: "Sheikh Rasheed" };
    expect(eidPrayers(typed, at("06:00")).map((p) => [p.order, p.time, p.imam])).toEqual([
      ["1st", "06:45", "Sheikh Rasheed"],
      ["2nd", "08:00", "Imam Bilal"],
    ]);
  });

  it("gives a single prayer no number", () => {
    expect(eidPrayers({ time2: "07:00" }, at("06:00")).map((p) => p.order)).toEqual([undefined]);
  });

  it("gives prayers at the same time in two places the same number", () => {
    const two = { time1: "06:45", location1: "Main hall", time2: "06:45", location2: "School grounds" };
    expect(eidPrayers(two, at("06:00")).map((p) => [p.order, p.state])).toEqual([
      [undefined, "next"],
      [undefined, "next"],
    ]);
    expect(eidPrayers({ ...two, time3: "08:00" }, at("06:00")).map((p) => p.order)).toEqual(["1st", "1st", "2nd"]);
  });

  it("has none until a mosque sets its times", () => {
    expect(eidPrayers(undefined, at("06:00"))).toEqual([]);
    expect(eidPrayers({ time1: "", time2: "soon" }, at("06:00"))).toEqual([]);
  });

  it.each([
    ["06:44:59", ["next", "later", "later"]],
    ["06:45:00", ["now", "next", "later"]],
    ["07:14:59", ["now", "next", "later"]],
    ["07:15:00", ["finished", "next", "later"]],
    ["08:00:00", ["finished", "now", "next"]],
    ["09:15:00", ["finished", "finished", "now"]],
    ["09:45:00", ["finished", "finished", "finished"]],
  ])("at %s they are %j", (time, expected) => {
    expect(states(time)).toEqual(expected);
  });

  it("keeps a prayer going for the length the mosque set", () => {
    expect(states("07:04:59", { duration: 20 })[0]).toBe("now");
    expect(states("07:05:00", { duration: 20 })[0]).toBe("finished");
    expect(states("07:14:59", { duration: 0 })[0]).toBe("now");
  });

  it("ends a prayer when the next one begins, however long it was set", () => {
    expect(states("07:59:59", { duration: 90 })).toEqual(["now", "next", "later"]);
    expect(states("08:00:00", { duration: 90 })).toEqual(["finished", "now", "next"]);
  });

  it("gives them no state on another day", () => {
    expect(eidPrayers(settings, null).map((p) => p.state)).toEqual(["later", "later", "later"]);
  });
});

describe("nextOnEid", () => {
  const day = [
    { key: "fajr", label: "Fajr", adhan: "05:05" },
    { key: "dhuhr", label: "Dhuhr", adhan: "12:26" },
    { key: "isha", label: "Isha", adhan: "19:32" },
  ];
  const next = (time: string, set: EidSettings = settings) => {
    const now = at(time);
    const found = nextOnEid(eidPrayers(set, now), getNextPrayer(day, now, { fajr: "05:04" }), now);
    return found && [found.eid?.order ?? found.daily?.key, found.secondsUntil];
  };

  it.each([
    ["04:30:00", "fajr", 35 * 60],
    ["05:05:00", "1st", 100 * 60],
    ["06:44:59", "1st", 1],
    ["06:45:00", "2nd", 75 * 60],
    ["09:15:00", "dhuhr", 191 * 60],
  ])("at %s the mosque waits for %s", (time, name, seconds) => {
    expect(next(time)).toEqual([name, seconds]);
  });

  it("goes on to the Fajr of tomorrow after Isha", () => {
    const now = at("20:04");
    const found = nextOnEid(eidPrayers(settings, now), getNextPrayer(day, now, { fajr: "05:04" }), now);
    expect(found?.daily).toMatchObject({ key: "fajr", isTomorrow: true });
    expect(found?.secondsUntil).toBe(9 * 3600);
  });

  it("shows the daily prayers when no Eid times are set", () => {
    expect(next("06:00", {})?.[0]).toBe("dhuhr");
  });

  it("finds nothing without a timetable and without Eid times", () => {
    expect(nextOnEid([], null, at("06:00"))).toBeNull();
  });
});

describe("daysToEids", () => {
  it("counts the days to each Eid", () => {
    expect(daysToEids(at("10:00", [3, 4]))).toEqual({ fitr: 5, adha: 73 });
    expect(daysToEids(at("23:59", [3, 8])).fitr).toBe(1);
    expect(daysToEids(at("00:00", [3, 9])).fitr).toBe(0);
    expect(daysToEids(at("06:00", [3, 10])).fitr).toBeGreaterThan(340);
  });

  // The moon is often sighted a day or two after the calendar's date.
  it("can count the days after it as that Eid", () => {
    expect(daysToEids(at("06:00", [3, 11]), 0, 2)).toEqual({ fitr: 0, adha: 66 });
    expect(daysToEids(at("06:00", [3, 12]), 0, 2).fitr).toBeGreaterThan(340);
  });

  it("follows the Hijri adjustment of the mosque", () => {
    expect(daysToEids(at("10:00", [3, 4]), 1).fitr).toBe(4);
    expect(daysToEids(at("10:00", [3, 4]), -1).fitr).toBe(6);
  });
});

describe("nextEidDay", () => {
  it("names the next Eid and its date, today included", () => {
    expect(nextEidDay("2026-12-29")).toEqual({ type: "fitr", date: "2027-03-09" });
    expect(nextEidDay("2027-03-09")).toEqual({ type: "fitr", date: "2027-03-09" });
    expect(nextEidDay("2027-03-10")).toEqual({ type: "adha", date: "2027-05-16" });
  });

  it("follows the Hijri adjustment of the mosque", () => {
    expect(nextEidDay("2026-12-29", -1)?.date).toBe("2027-03-10");
  });
});

describe("eidMorning", () => {
  const prayers = eidPrayers(settings, null);

  it("previews the same moment at any hour, with the seconds running", () => {
    const shown = eidMorning(at("15:20:07"), prayers);
    expect([shown.getHours(), shown.getMinutes(), shown.getSeconds()]).toEqual([6, 5, 7]);
    expect(eidMorning(at("23:59:08"), prayers).getSeconds()).toBe(8);
    expect(eidPrayers(settings, shown)[0].state).toBe("next");
  });

  it("shows the date of that Eid", () => {
    const shown = eidMorning(at("15:20:07", [2, 26]), prayers, 11);
    expect([shown.getMonth() + 1, shown.getDate(), shown.getHours()]).toEqual([3, 9, 6]);
  });
});

describe("eidNotes", () => {
  const notes = (type: "fitr" | "adha", time: string, set: EidSettings = {}) =>
    eidNotes(type, set, eidPrayers({ ...settings, ...set }, at(time)), at(time));

  it("asks for Fitrana until the last Eid prayer begins", () => {
    const set = { fitranaAmount: " Rs 600 per person " };
    expect(notes("fitr", "06:00", set)).toEqual(["Fitrana Rs 600 per person, due before the Eid prayer"]);
    expect(notes("fitr", "09:14:59", set)).toHaveLength(1);
    expect(notes("fitr", "09:15", set)).toEqual([]);
  });

  it("does not say twice that it is due before the prayer", () => {
    expect(notes("fitr", "06:00", { fitranaAmount: "$15 per person before Eid Salah" })).toEqual([
      "Fitrana $15 per person before Eid Salah",
    ]);
  });

  it("has a reminder of its own when nothing is set", () => {
    expect(notes("fitr", "06:00")).toEqual(["Give Fitrana for everyone at home before the Eid prayer"]);
    expect(notes("adha", "15:00")).toEqual(["Qurbani begins after the Eid prayer, until sunset on 13 Dhul Hijjah"]);
  });

  it("keeps the Qurbani note all day and the note about the place until the last prayer ends", () => {
    const set = { qurbaniNote: "Meat from 11:30 AM at the east wing", venueNote: "Ladies enter by the east gate" };
    expect(notes("adha", "09:44:59", set)).toEqual([set.qurbaniNote, set.venueNote]);
    expect(notes("adha", "09:45", set)).toEqual([set.qurbaniNote]);
  });

  it("shows both notes while no Eid times are set, on the day itself until noon", () => {
    const unset = (now: Date | null) => eidNotes("fitr", { venueNote: "East gate" }, [], now);
    expect(unset(null)).toHaveLength(2);
    expect(unset(at("11:59:59"))).toHaveLength(2);
    expect(unset(at("12:00"))).toEqual([]);
  });
});

describe("takbirNow", () => {
  const takbir = (type: "fitr" | "adha", time: string, set = settings) =>
    takbirNow(type, eidPrayers(set, at(time)), at(time));

  it("ends on Eid al-Fitr with the last Eid prayer, and lasts all day on Eid al-Adha", () => {
    expect(takbir("fitr", "09:14:59")).toBe(true);
    expect(takbir("fitr", "09:15")).toBe(false);
    expect(takbir("adha", "15:00")).toBe(true);
  });

  it("is said all morning at a mosque that has not saved its times", () => {
    expect(takbir("fitr", "11:59:59", {})).toBe(true);
    expect(takbir("fitr", "12:00", {})).toBe(false);
    expect(takbir("adha", "15:00", {})).toBe(true);
  });
});

describe("turnOf", () => {
  it("shows the notes one after another, each for its own time", () => {
    const turns = [0, 14, 15, 48, 49, 63, 64].map((sec) => turnOf([15, 34, 15], sec));
    expect(turns).toEqual([0, 0, 1, 1, 2, 2, 0]);
    expect(turnOf([], 100)).toBe(0);
  });
});

describe("countdownParts", () => {
  const text = (seconds: number) => countdownParts(seconds).map((p) => `${p.digits} ${p.unit}`);
  it("leaves out the hours when there are none, and counts the last minute in seconds", () => {
    expect(text(8196)).toEqual(["02 hours", "16 min", "36 sec"]);
    expect(text(3600)).toEqual(["01 hour", "00 min", "00 sec"]);
    expect(text(3599)).toEqual(["59 min", "59 sec"]);
    expect(text(59)).toEqual(["59 sec"]);
  });
});
