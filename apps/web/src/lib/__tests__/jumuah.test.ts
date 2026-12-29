import { describe, expect, it } from "vitest";
import {
  fitSize,
  fridayDhuhr,
  jumuahMoment,
  jumuahTimes,
  screenPhase,
  speakerText,
  topicWithoutKhateeb,
  withSpeakerEdits,
} from "../jumuah";

const friday = (h: number, m: number, s = 0) => new Date(2027, 0, 1, h, m, s);
const thursday = (h: number, m: number, s = 0) => new Date(2026, 11, 31, h, m, s);

const rota = [
  { date: "2027-01-01", session: 1, khateeb: "Imam Yusuf", topic: "Patience" },
  { date: "2027-01-01", session: 2, khateeb: "Imam Bilal" },
  { date: "2027-01-08", session: 1, khateeb: "Next Friday" },
];
const jumua = {
  enabled: true,
  reminder: true,
  blockScreen: true,
  duration: 30,
  times: ["12:30", "13:30"],
  time1: "12:30",
  time2: "13:30",
  time3: "",
  rota,
};

describe("Jumu'ah times", () => {
  it("lists each time once, in the order they were entered", () => {
    expect(jumuahTimes(jumua, "12:13")).toEqual(["12:30", "13:30"]);
    expect(jumuahTimes({ time1: "13:00", time3: "14:30" })).toEqual(["13:00", "14:30"]);
  });

  it("falls back to Dhuhr when no time was entered", () => {
    expect(jumuahTimes({ times: [], time1: "", time2: "" }, "12:13")).toEqual(["12:13"]);
    expect(jumuahTimes(null, "12:13")).toEqual(["12:13"]);
    expect(jumuahTimes(undefined)).toEqual([]);
  });

  it("finds the Dhuhr of the coming Friday, not of today", () => {
    const day = (d: number, dhuhr: string) => ({
      year: 2027, month: 1, day: d, fajr: "", shuruq: "", dhuhr, asr: "", maghrib: "", isha: "",
    });
    const days = [day(1, "12:13"), day(2, "12:14"), day(8, "12:16")];
    expect(fridayDhuhr(days, "2027-01-01")).toBe("12:13");
    expect(fridayDhuhr(days, "2027-01-02")).toBe("12:16");
    expect(fridayDhuhr(days, "2027-01-02", 3)).toBe("12:19");
    expect(fridayDhuhr(days, "2027-01-09")).toBeUndefined();
    expect(fridayDhuhr(undefined, "2027-01-01")).toBeUndefined();
    expect(fridayDhuhr(days, null)).toBeUndefined();
  });

  it("lists none when Jumu'ah is switched off", () => {
    expect(jumuahTimes({ ...jumua, enabled: false }, "12:13")).toEqual([]);
  });
});

describe("the Jumu'ah screen", () => {
  const at = (h: number, m: number, s = 0) => jumuahMoment(friday(h, m, s), jumua, "12:13");

  it("names today's khateeb and topic before the khutbah and during it", () => {
    expect(at(12, 9, 59)).toBeNull();
    expect(at(12, 10)).toMatchObject({
      phase: "before",
      time: "12:30",
      speaker: { khateeb: "Imam Yusuf", topic: "Patience" },
    });
    expect(at(12, 30)).toMatchObject({
      phase: "during",
      time: "12:30",
      speaker: { khateeb: "Imam Yusuf", topic: "Patience" },
    });
    expect(at(12, 59, 59)?.phase).toBe("during");
    expect(at(13, 0)).toBeNull();
  });

  it("names the second khateeb for the second Jumu'ah", () => {
    expect(at(13, 10)).toMatchObject({ phase: "before", time: "13:30", speaker: { khateeb: "Imam Bilal" } });
    expect(at(13, 45)).toMatchObject({ phase: "during", time: "13:30", speaker: { khateeb: "Imam Bilal" } });
  });

  it("moves on to a Jumu'ah that starts before the last one was due to end", () => {
    const close = { ...jumua, times: ["12:30", "12:50"], time2: "12:50" };
    expect(jumuahMoment(friday(12, 49), close)).toMatchObject({ phase: "during", speaker: { khateeb: "Imam Yusuf" } });
    expect(jumuahMoment(friday(12, 50), close)).toMatchObject({ phase: "during", speaker: { khateeb: "Imam Bilal" } });
  });

  it("carries the time on the clock, for the large digits during the khutbah", () => {
    expect(at(12, 45, 59)?.clock).toBe("12:45");
    expect(at(12, 46)?.clock).toBe("12:46");
    expect(jumuahMoment(friday(9, 5), { times: ["09:00"] })?.clock).toBe("09:05");
  });

  it("names nobody when no speaker was entered for that Friday", () => {
    const later = jumuahMoment(new Date(2027, 0, 15, 12, 35), jumua);
    expect(later).toMatchObject({ phase: "during", time: "12:30" });
    expect(later?.speaker).toBeUndefined();
  });

  it("only appears on Fridays", () => {
    expect(jumuahMoment(thursday(12, 35), jumua, "12:13")).toBeNull();
  });

  it("follows the switches for the reminder, the dimmed screen and Jumu'ah itself", () => {
    const having = (change: object, h: number, m: number) => jumuahMoment(friday(h, m), { ...jumua, ...change });
    expect(having({ reminder: false }, 12, 15)).toBeNull();
    expect(having({ reminder: false }, 12, 35)?.phase).toBe("during");
    expect(having({ blockScreen: false }, 12, 15)?.phase).toBe("before");
    expect(having({ blockScreen: false }, 12, 35)).toBeNull();
    expect(having({ enabled: false }, 12, 35)).toBeNull();
  });

  it("does what the settings page shows when a mosque never saved it", () => {
    expect(jumuahMoment(friday(12, 0), null, "12:13")?.phase).toBe("before");
    expect(jumuahMoment(friday(12, 47, 59), { time1: "12:13" })?.phase).toBe("during");
    expect(jumuahMoment(friday(12, 48), { time1: "12:13" })).toBeNull();
  });
});

describe("screenPhase", () => {
  const prayers = [
    { key: "dhuhr", label: "Dhuhr", adhan: "12:13", iqamaTime: "12:17", hasIqamah: true },
    { key: "asr", label: "Asr", adhan: "15:34", iqamaTime: "15:44", hasIqamah: true },
  ];
  const noTimes = { ...jumua, times: [], time1: "", time2: "", reminder: false };
  const settings = { athan: { duration: 3 }, jumua: noTimes };

  it("shows the adhan first, then the Jumu'ah screen until it is over", () => {
    expect(screenPhase(friday(12, 13), prayers, settings).mode).toBe("ADHAN_CALLING");
    expect(screenPhase(friday(12, 16), prayers, settings)).toMatchObject({
      mode: "JUMUAH",
      jumuah: { phase: "during", time: "12:13", speaker: { khateeb: "Imam Yusuf", topic: "Patience" } },
    });
    expect(screenPhase(friday(12, 42, 59), prayers, settings).mode).toBe("JUMUAH");
    expect(screenPhase(friday(12, 43), prayers, settings).mode).toBe("NORMAL");
  });

  it("keeps the usual screens for the other prayers and the other days", () => {
    expect(screenPhase(friday(15, 38), prayers, settings).mode).toBe("IQAMAH_COUNTDOWN");
    expect(screenPhase(thursday(12, 16), prayers, settings).mode).toBe("IQAMAH_COUNTDOWN");
    expect(screenPhase(friday(9, 0), prayers, null).mode).toBe("NORMAL");
  });
});

describe("speakers typed in the settings", () => {
  const edits = {
    "2027-01-01:1": { khateeb: "  Sheikh Rasheed ", topic: " Mercy " },
    "2027-01-01:2": { khateeb: " ", topic: "" },
  };

  it("replaces the ones that were typed and keeps the others", () => {
    expect(withSpeakerEdits(rota, edits)).toEqual([
      { date: "2027-01-08", session: 1, khateeb: "Next Friday" },
      { date: "2027-01-01", session: 1, khateeb: "Sheikh Rasheed", topic: "Mercy" },
    ]);
    expect(withSpeakerEdits(rota, {})).toEqual(rota);
  });

  it("shows what was typed, or else what is saved", () => {
    expect(speakerText(rota, edits, "2027-01-01", 1).topic).toBe(" Mercy ");
    expect(speakerText(rota, {}, "2027-01-01", 1)).toEqual({ khateeb: "Imam Yusuf", topic: "Patience" });
    expect(speakerText(rota, {}, "2027-01-15", 1)).toEqual({ khateeb: "", topic: "" });
  });

  it("finds a topic without a khateeb", () => {
    expect(topicWithoutKhateeb(edits)).toBeUndefined();
    expect(topicWithoutKhateeb({ ...edits, "2027-01-08:1": { khateeb: " ", topic: "Mercy" } })).toBe("2027-01-08:1");
  });
});

describe("text as large as its space allows", () => {
  const box = { width: 92, height: 18, max: 9, lineHeight: 1.2 };

  it("gives a short name the largest size", () => {
    expect(fitSize("Imam Yusuf", box)).toBe(9);
  });

  it("keeps a usual name on one line", () => {
    const size = fitSize("Sheikh Mohamed Rasheed", box);
    expect(size).toBeGreaterThan(6.5);
    expect(size * 22 * 0.56).toBeLessThanOrEqual(92);
  });

  it("makes long text smaller, but never tiny", () => {
    const sizes = [10, 80, 120].map((n) => fitSize("Mercy and hope ".repeat(9).slice(0, n), box));
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
    expect(sizes.at(-1)).toBeGreaterThan(3);
  });

  it("breaks a name over lines on a tall, narrow screen instead of shrinking it", () => {
    const tall = { ...box, width: 48, height: 34 };
    expect(fitSize("Sheikh Mohamed Rasheed", tall)).toBeGreaterThan(6.5);
  });

  it("starts a new line at a line break, and gives all lines one size", () => {
    const small = { width: 26, height: 6, max: 4, lineHeight: 1.2 };
    expect(fitSize("Main hall\nImam Yusuf", small)).toBe(2.5);
    // Three lines: a long place on two, and the imam below it
    const long = fitSize("Galgamuwa Central College playground\nSheikh Mohamed Rasheed", small);
    expect(long).toBeLessThanOrEqual(6 / 3 / 1.2);
    expect(long).toBeGreaterThan(1.5);
  });

  it("takes more lines for a long text when it may give up little of its size", () => {
    const small = { width: 28, height: 6.6, max: 2.5, lineHeight: 1.2 };
    const long = "Galgamuwa Central College Main Playground\nAsh-Sheikh Mohamed Rasheed Abdul Cader (Nooriya)";
    // Four lines instead of two
    expect(fitSize(long, small)).toBeLessThanOrEqual(1.1);
    expect(fitSize(long, { ...small, giveUp: 0.1 })).toBeGreaterThanOrEqual(1.3);
    // A usual name still stands on one line
    expect(fitSize("Main hall\nImam Yusuf", { ...small, giveUp: 0.1 })).toBe(2.5);
  });

  it("leaves more room for wide scripts, and none for vowel marks", () => {
    const oneLine = { ...box, height: 10 };
    // Measured in the display font: this name is 16.5 times as wide as its letters are tall.
    expect(fitSize("அஷ்ஷெய்க் முஹம்மது ரஷீத்", oneLine) * 16.5).toBeLessThanOrEqual(92);
    expect(fitSize("அஷ்ஷெய்க் முஹம்மது ரஷீத்", oneLine)).toBeLessThan(fitSize("Sheikh Mohamed Rashid at", oneLine));
    expect(fitSize("الصَّبْرُ فِي الشَّدَائِدِ", box)).toBe(fitSize("الصبر في الشدائد", box));
  });

  it("leaves room for signs that are wider than a letter", () => {
    const narrow = { width: 12, height: 100, max: 20, lineHeight: 1.2 };
    // Measured in the display font: 1.22 and 12.2 times as wide as a letter is tall.
    expect(fitSize("ﷺ", narrow) * 1.22).toBeLessThanOrEqual(12);
    expect(fitSize("﷽", narrow) * 12.2).toBeLessThanOrEqual(12);
  });

  it("shrinks one very long word until it fits", () => {
    expect(fitSize("x".repeat(80), box) * 80 * 0.5).toBeLessThanOrEqual(92);
  });
});
