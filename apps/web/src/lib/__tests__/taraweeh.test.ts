import { describe, expect, it } from "vitest";
import { addMinutes, type PhaseSettings } from "../display-utils";
import { screenPhase } from "../jumuah";
import { addDaysToKey } from "../schedule-utils";
import {
  hijriDate,
  readTaraweeh,
  ringPlace,
  setTimeProblem,
  taraweehEvenings,
  taraweehOn,
  taraweehPlan,
  taraweehSample,
  taraweehTonight,
} from "../taraweeh";

// Ramadan 1448: the first fast is 8 February 2027 and the last one 8 March.
const at = (month: number, day: number, h: number, m: number, s = 0) => new Date(2027, month - 1, day, h, m, s);

const prayer = (key: string, adhan: string, iqamaTime: string) => ({ key, label: key, adhan, iqamaTime, hasIqamah: true });
const day = (isha: string, ishaIqamah: string) => [
  prayer("fajr", "05:05", "05:25"),
  prayer("dhuhr", "12:26", "12:41"),
  prayer("asr", "15:45", "15:55"),
  prayer("maghrib", "18:20", "18:25"),
  prayer("isha", isha, ishaIqamah),
];
const prayers = day("19:32", "19:50");

/** Isha at 19:50 for 15 minutes, then Tharaweeh 10 minutes later for an hour. */
const taraweeh = { enabled: true, start: "after-isha" as const, minsAfterIsha: 10, duration: 60, countdown: true };
const having = (change: object, time = ""): PhaseSettings => ({
  athan: { duration: 3 },
  iqama: { displaySecs: 15 },
  durations: { isha: 15 },
  eid: { taraweehTime: time, taraweeh: { ...taraweeh, ...change } },
});
const settings = having({});
const atSetTime = (time: string) => having({ start: "fixed" }, time);

describe("the Tharaweeh settings", () => {
  it("are off until they are switched on", () => {
    expect(readTaraweeh(undefined).enabled).toBe(false);
    expect(readTaraweeh({ taraweehTime: "" }).enabled).toBe(false);
    expect(readTaraweeh({ taraweeh: { enabled: true } }).enabled).toBe(true);
  });

  it("start with ten minutes after Isha, an hour long, with the countdown", () => {
    expect(readTaraweeh({ taraweeh: { enabled: true } })).toEqual({
      enabled: true,
      start: "after-isha",
      time: "",
      minsAfterIsha: 10,
      ishaMins: undefined,
      duration: 60,
      countdown: true,
    });
  });

  it("keep a time that a mosque saved before there was a switch", () => {
    expect(readTaraweeh({ taraweehTime: "20:30" })).toMatchObject({ enabled: true, start: "fixed", time: "20:30" });
    expect(readTaraweeh({ taraweehTime: "20:30", taraweeh: { enabled: false } }).enabled).toBe(false);
  });

  it("use the usual lengths where a number is missing or makes no sense", () => {
    const odd = { enabled: true, minsAfterIsha: -5, ishaMins: 0, duration: "long" } as object;
    expect(readTaraweeh({ taraweeh: odd })).toMatchObject({ minsAfterIsha: 10, ishaMins: undefined, duration: 60 });
    expect(readTaraweeh({ taraweeh: { enabled: true, minsAfterIsha: 0 } }).minsAfterIsha).toBe(0);
  });
});

describe("when Tharaweeh begins", () => {
  it("counts the minutes from the end of Isha", () => {
    expect(taraweehPlan(prayers, settings)?.time).toBe("20:15");
    expect(taraweehPlan(prayers, having({ minsAfterIsha: 0 }))?.time).toBe("20:05");
  });

  it("uses the length of Isha for these nights, or else the usual length", () => {
    expect(taraweehPlan(prayers, having({ ishaMins: 9 }))?.time).toBe("20:09");
    expect(taraweehPlan(prayers, { ...settings, durations: { isha: 20 } })?.time).toBe("20:20");
    expect(taraweehPlan(prayers, { ...settings, durations: undefined })?.time).toBe("20:15");
  });

  it("counts from the end of the adhan in a mosque without an iqamah time", () => {
    const without = prayers.map((p) => ({ ...p, hasIqamah: false, iqamaTime: p.adhan }));
    expect(taraweehPlan(without, settings)?.time).toBe("20:00");
    expect(taraweehPlan(without, { ...settings, athan: { duration: 3, ishaEnabled: false } })?.time).toBe("19:57");
  });

  it("can be a set time", () => {
    expect(taraweehPlan(prayers, atSetTime("20:30"))?.time).toBe("20:30");
  });

  it("waits for Isha to end when the set time is too early", () => {
    expect(taraweehPlan(prayers, atSetTime("19:55"))?.time).toBe("20:05");
    expect(taraweehPlan(prayers, atSetTime("19:00"))?.time).toBe("20:05");
  });

  it("can be after midnight, but not in the morning", () => {
    expect(taraweehPlan(prayers, atSetTime("00:15"))?.time).toBe("00:15");
    expect(taraweehPlan(prayers, atSetTime("08:30"))).toBeNull();
  });

  it("is unknown without a time or a timetable", () => {
    expect(taraweehPlan(prayers, atSetTime(""))).toBeNull();
    expect(taraweehPlan([], settings)).toBeNull();
  });
});

describe("the nights of Tharaweeh", () => {
  const on = (evening: string, change: PhaseSettings = {}) =>
    taraweehOn(evening, prayers, { ...settings, ...change }) !== null;

  it("run from the evening before the first fast to the evening before the last", () => {
    expect(["2027-02-06", "2027-02-07", "2027-03-07", "2027-03-08"].map((d) => on(d))).toEqual([false, true, true, false]);
    expect(on("2027-06-15")).toBe(false);
  });

  it("follow the Hijri date of the mosque", () => {
    const later = { regional: { hijriAdjust: -1 } };
    expect(["2027-02-07", "2027-02-08", "2027-03-08", "2027-03-09"].map((d) => on(d, later))).toEqual([false, true, true, false]);
  });

  it("do not exist when it is switched off", () => {
    expect(on("2027-02-20", having({ enabled: false }))).toBe(false);
    expect(taraweehOn("2027-02-20", prayers, null)).toBeNull();
  });
});

describe("the screens on a night of Ramadan", () => {
  const screen = (now: Date, cfg = settings, times = prayers) => screenPhase(now, times, cfg);

  it("go from Isha to the countdown, to the prayer, and back to the usual board", () => {
    expect(screen(at(2, 10, 19, 32)).mode).toBe("ADHAN_CALLING");
    expect(screen(at(2, 10, 19, 40)).mode).toBe("IQAMAH_COUNTDOWN");
    expect(screen(at(2, 10, 19, 50)).mode).toBe("SILENCE");
    expect(screen(at(2, 10, 20, 5, 14)).mode).toBe("PRAYER_DARK");
    expect(screen(at(2, 10, 20, 5, 15))).toMatchObject({
      mode: "TARAWEEH",
      taraweeh: { phase: "before", time: "20:15", clock: "20:05", secondsLeft: 585, total: 585 },
    });
    expect(screen(at(2, 10, 20, 14, 59)).taraweeh).toMatchObject({ phase: "before", secondsLeft: 1, total: 585 });
    expect(screen(at(2, 10, 20, 15)).taraweeh).toMatchObject({ phase: "during", secondsLeft: 3600, total: 3600 });
    expect(screen(at(2, 10, 21, 14, 59)).taraweeh).toMatchObject({ phase: "during", secondsLeft: 1 });
    expect(screen(at(2, 10, 21, 15)).mode).toBe("NORMAL");
  });

  it("count down to a set time", () => {
    expect(screen(at(2, 10, 20, 5, 15), atSetTime("22:00")).taraweeh).toMatchObject({ time: "22:00", secondsLeft: 6885 });
  });

  it("go straight to the prayer when Isha ends after the set time", () => {
    const late = atSetTime("19:55");
    expect(screen(at(2, 10, 20, 5, 14), late).mode).toBe("PRAYER_DARK");
    expect(screen(at(2, 10, 20, 5, 15), late).taraweeh).toMatchObject({ phase: "during", secondsLeft: 3600 });
  });

  it("leave Isha earlier when it is shorter on these nights, and only on these nights", () => {
    const shorter = having({ ishaMins: 9 });
    expect(screen(at(2, 10, 19, 59, 15), shorter).mode).toBe("TARAWEEH");
    expect(screen(at(3, 20, 19, 59, 15), shorter).mode).toBe("PRAYER_DARK");
  });

  it("name the night by the fast that follows it", () => {
    const night = (now: Date, cfg = settings) => hijriDate(screen(now, cfg).taraweeh!.night).en;
    expect(night(at(2, 7, 20, 10))).toBe("1 Ramadan 1448");
    expect(night(at(3, 7, 20, 10))).toBe("29 Ramadan 1448");
    expect(night(at(2, 8, 20, 10), { ...settings, regional: { hijriAdjust: -1 } })).toBe("1 Ramadan 1448");
    expect(hijriDate(screen(at(2, 22, 20, 10)).taraweeh!.night).ar).toContain("١٦ رمضان ١٤٤٨");
  });

  it("keep the usual board until the prayer when the countdown is switched off", () => {
    const quiet = having({ countdown: false });
    expect(screen(at(2, 10, 20, 5, 15), quiet).mode).toBe("NORMAL");
    expect(screen(at(2, 10, 20, 14, 59), quiet).mode).toBe("NORMAL");
    expect(screen(at(2, 10, 20, 15), quiet).taraweeh?.phase).toBe("during");
    const dhikr = { ...quiet, content: { invocationsAfterSunnah: true } };
    expect(screen(at(2, 10, 20, 6), dhikr).mode).toBe("POST_PRAYER_DHIKR");
    expect(screen(at(2, 10, 20, 16), dhikr).mode).toBe("TARAWEEH");
  });

  it("show the countdown in place of the dhikr after Isha, but not after the other prayers", () => {
    const dhikr = { ...settings, content: { invocationsAfterSunnah: true } };
    expect(screen(at(2, 10, 20, 6), dhikr).taraweeh?.phase).toBe("before");
    expect(screen(at(2, 10, 18, 36), dhikr).mode).toBe("POST_PRAYER_DHIKR");
    expect(screen(at(3, 20, 20, 6), dhikr).mode).toBe("POST_PRAYER_DHIKR");
  });

  it("carry on past midnight", () => {
    const late = day("22:50", "23:05");
    const midnight = atSetTime("00:15");
    expect(screen(at(2, 7, 23, 30), midnight, late).taraweeh).toMatchObject({ phase: "before", secondsLeft: 2700 });
    expect(screen(at(2, 8, 0, 0), midnight, late).taraweeh).toMatchObject({ phase: "before", secondsLeft: 900, clock: "00:00" });
    expect(screen(at(2, 8, 1, 14, 59), midnight, late).taraweeh?.phase).toBe("during");
    expect(screen(at(2, 8, 1, 15), midnight, late).mode).toBe("NORMAL");
    expect(hijriDate(screen(at(2, 8, 0, 20), midnight, late).taraweeh!.night).en).toBe("1 Ramadan 1448");
    expect(screen(at(2, 7, 0, 20), midnight, late).mode).toBe("NORMAL");
    expect(screen(at(3, 8, 0, 20), midnight, late).mode).toBe("TARAWEEH");
    expect(screen(at(3, 9, 0, 20), midnight, late).mode).toBe("NORMAL");
  });

  it("count an Isha after midnight to the evening before", () => {
    const north = day("00:10", "00:25");
    const found = [at(2, 7, 0, 45), at(2, 8, 0, 45), at(3, 8, 0, 45), at(3, 9, 0, 45)].map((now) => screen(now, settings, north).mode);
    expect(found).toEqual(["NORMAL", "TARAWEEH", "TARAWEEH", "NORMAL"]);
  });

  it("give way to the adhan of Fajr", () => {
    const allNight = having({ start: "fixed", duration: 300 }, "03:00");
    expect(screen(at(2, 10, 4, 50), allNight).mode).toBe("TARAWEEH");
    expect(screen(at(2, 10, 4, 55), allNight).mode).toBe("PRE_ADHAN");
    expect(screen(at(2, 10, 5, 5), allNight).mode).toBe("ADHAN_CALLING");
    expect(screen(at(2, 10, 5, 30), allNight).mode).toBe("PRAYER_DARK");
  });

  it("change nothing else, at any moment of any day", () => {
    const without = { ...settings, eid: {} };
    const shorterIsha = having({ ishaMins: 9 });
    const taken: string[] = [];
    for (let s = 0; s < 86_400; s += 5) {
      const time = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60] as const;
      const inRamadan = at(2, 12, ...time); // a Friday
      const found = screen(inRamadan);
      if (found.mode === "TARAWEEH") taken.push(time.join(":"));
      else expect(found).toEqual(screen(inRamadan, without));
      const later = at(3, 20, ...time);
      expect(screen(later, shorterIsha)).toEqual(screen(later, without));
    }
    expect([taken[0], taken.at(-1)]).toEqual(["20:5:15", "21:14:55"]);
    expect(taken).toHaveLength((69 * 60 + 45) / 5);
  });
});

describe("the Tharaweeh time in the lists of the boards", () => {
  const tonight = (now: Date, having = settings) => taraweehTonight(now, prayers, having);

  it("stands there from midnight until Tharaweeh is over", () => {
    expect([at(2, 22, 0, 0), at(2, 22, 14, 0), at(2, 22, 21, 14, 59)].map((now) => tonight(now))).toEqual(
      Array(3).fill("20:15")
    );
    expect(tonight(at(2, 22, 21, 15))).toBeUndefined();
  });

  it("stands there on the evening before the first fast, and not on the last one", () => {
    expect([at(2, 6, 12, 0), at(2, 7, 12, 0), at(3, 7, 12, 0), at(3, 8, 12, 0)].map((now) => tonight(now))).toEqual([
      undefined,
      "20:15",
      "20:15",
      undefined,
    ]);
  });

  it("is absent while Tharaweeh is switched off, and has nothing to do with the countdown", () => {
    expect(tonight(at(2, 22, 14, 0), having({ enabled: false }))).toBeUndefined();
    expect(tonight(at(2, 22, 14, 0), having({ countdown: false }))).toBe("20:15");
  });
});

describe("the evenings with Tharaweeh", () => {
  it("are those of the next Ramadan, from the evening before the first fast", () => {
    const evenings = taraweehEvenings("2026-12-29");
    expect(evenings).toHaveLength(29);
    expect([evenings[0], evenings.at(-1)]).toEqual(["2027-02-07", "2027-03-07"]);
  });

  it("are the ones still to come during Ramadan", () => {
    expect(taraweehEvenings("2027-03-05")).toEqual(["2027-03-05", "2027-03-06", "2027-03-07"]);
    expect(taraweehEvenings("2027-03-08")[0]).toBe("2028-01-27");
  });

  it("follow the mosque's own sighting of the moon", () => {
    expect(taraweehEvenings("2026-12-29", 1)[0]).toBe("2027-02-06");
    expect(taraweehEvenings("2026-12-29", -1)[0]).toBe("2027-02-08");
  });
});

describe("a set time that cannot be kept", () => {
  // Isha moves on by a minute every evening: it ends at 20:05 on the first one and at 20:33 on the last.
  const nights = Array.from({ length: 29 }, (_, i) => ({
    evening: addDaysToKey("2027-02-07", i),
    prayers: day(addMinutes("19:32", i), addMinutes("19:50", i)),
  }));

  it("names the evenings on which Isha ends later, and the first time that suits them all", () => {
    expect(setTimeProblem(nights, atSetTime("20:30"))).toEqual({
      kind: "early",
      evenings: ["2027-03-05", "2027-03-06", "2027-03-07"],
      suits: "20:33",
    });
    expect(setTimeProblem(nights, atSetTime("20:33"))).toBeNull();
    expect(setTimeProblem(nights, atSetTime("00:30"))).toBeNull();
  });

  it("looks at the length of Isha on these nights", () => {
    expect(setTimeProblem(nights, having({ start: "fixed", ishaMins: 12 }, "20:30"))).toBeNull();
  });

  it("says when the time is missing, or was typed for the morning", () => {
    expect(setTimeProblem(nights, atSetTime(""))).toEqual({ kind: "missing" });
    expect(setTimeProblem(nights, atSetTime("08:30"))).toEqual({ kind: "morning", meant: "20:30" });
    expect(setTimeProblem([], atSetTime(""))).toEqual({ kind: "missing" });
  });

  it("matters only while Tharaweeh is on and has a set time", () => {
    expect(setTimeProblem(nights, having({ start: "fixed", enabled: false }, "20:00"))).toBeNull();
    expect(setTimeProblem(nights, having({ start: "after-isha" }, "20:00"))).toBeNull();
    expect(setTimeProblem([], atSetTime("20:00"))).toBeNull();
  });
});

describe("the sample in the settings", () => {
  const sample = (phase: "before" | "during", now = at(12, 29, 14, 0), having = settings) =>
    taraweehSample(phase, new Date(now.setFullYear(2026)), prayers, having);

  it("counts down to the mosque's own time, on the next night of Ramadan", () => {
    const moments = Array.from({ length: 900 }, (_, i) => sample("before", at(12, 29, 14, 0, i)));
    expect(new Set(moments.map((m) => m.time))).toEqual(new Set(["20:15"]));
    expect(hijriDate(moments[0].night).en).toBe("1 Ramadan 1448");
    expect(moments.every((m) => m.secondsLeft > 0 && m.secondsLeft < m.total && m.total === 585)).toBe(true);
    // The clock on the sample is the one that belongs to it, not the time of the visit
    expect(moments.every((m) => m.clock >= "20:05" && m.clock < "20:15")).toBe(true);
    expect(new Set(moments.map((m) => m.secondsLeft)).size).toBeGreaterThan(300);
  });

  it("shows the prayer some time after it began", () => {
    expect(sample("during")).toMatchObject({ phase: "during", total: 3600, secondsLeft: 1800 });
  });

  it("works while there is no time yet, or nothing to count down to", () => {
    expect(sample("before", undefined, atSetTime(""))).toMatchObject({ phase: "before", time: "20:30", total: 900 });
    expect(taraweehSample("during", at(12, 29, 14, 0), [], null)).toMatchObject({ phase: "during", time: "20:30" });
    const atOnce = sample("before", undefined, having({ minsAfterIsha: 0 }));
    expect(atOnce).toMatchObject({ time: "20:05", total: 900 });
    expect(atOnce.secondsLeft).toBeGreaterThan(60);
  });
});

describe("the ring around the countdown", () => {
  /** Degrees from the top, for a ring whose two arcs reach 70 degrees to either side. */
  const degrees = (progress: number) => {
    const { arc, reach } = ringPlace(progress);
    return arc * 180 + reach * 70;
  };

  it("begins at the top and closes there", () => {
    expect([0, 0.5, 1].map(degrees)).toEqual([0, 180, 360]);
    expect([-0.2, 1.3].map(degrees)).toEqual([0, 360]);
  });

  it("goes round in even steps, and never stands in the openings for the digits", () => {
    const places = Array.from({ length: 401 }, (_, i) => degrees(i / 400));
    const steps = places.slice(1).map((d, i) => Math.round((d - places[i]) * 10) / 10);
    expect(steps.filter((step) => step !== 0.7)).toEqual([40.7, 40.7]);
    expect(places.every((d) => d <= 70 || (d >= 110 && d <= 250) || d >= 290)).toBe(true);
  });
});
