import { describe, expect, it } from "vitest";
import { ADHKAR, adhkarAfter, adhkarAt, readingMinutes } from "../adhkar";

const ids = (prayer: string) => adhkarAfter(prayer).map((d) => d.id);

describe("the adhkar after a prayer", () => {
  it("come in the order of the sheet, the ten times only after Fajr and Maghrib", () => {
    const always = ["istighfar", "none-withholds", "no-might", "help-me", "tasbih", "tahlil", "kursi", "ikhlas", "falaq", "nas"];
    for (const prayer of ["dhuhr", "asr", "isha"]) expect(ids(prayer)).toEqual(always);
    for (const prayer of ["fajr", "maghrib"]) expect(ids(prayer)).toEqual([...always, "ten-times"]);
  });

  it("say how often each is read", () => {
    const times = (id: string) => ADHKAR.find((d) => d.id === id)!.parts.map((p) => p.times);
    expect(times("istighfar")).toEqual([3, undefined]);
    expect(times("tasbih")).toEqual([33, 33, 33]);
    expect(times("ten-times")).toEqual([10]);
  });

  it("carry a meaning, or for the Qur'an the place where it stands", () => {
    for (const d of ADHKAR) expect(Boolean(d.meaning) !== Boolean(d.verses), d.id).toBe(true);
  });

  it("have clean Arabic, without a letter from somewhere else", () => {
    for (const d of ADHKAR) {
      for (const p of d.parts) {
        expect(p.text, d.id).toMatch(/^[\p{Script=Arabic}\p{Mn}،ـ ]+$/u);
        expect(p.text, d.id).toBe(p.text.trim());
      }
    }
  });

  it("are the whole surahs", () => {
    const verses = (id: string) => ADHKAR.find((d) => d.id === id)!.parts.filter((p) => p.verse).map((p) => p.verse);
    expect(verses("ikhlas")).toEqual([1, 2, 3, 4]);
    expect(verses("falaq")).toEqual([1, 2, 3, 4, 5]);
    expect(verses("nas")).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe("which one is shown", () => {
  const list = [{ seconds: 10 }, { seconds: 30 }, { seconds: 20 }];
  const at = (elapsed: number, total: number) => adhkarAt(list, elapsed, total).index;

  it("gives a longer dhikr more time", () => {
    expect([0, 9, 10, 39, 40, 59].map((s) => at(s, 60))).toEqual([0, 0, 1, 1, 2, 2]);
  });

  it("shows all of them once, also in less or a little more time", () => {
    expect([0, 4, 5, 19, 20, 29].map((s) => at(s, 30))).toEqual([0, 0, 1, 1, 2, 2]);
    expect([0, 13, 14, 53, 54, 79].map((s) => at(s, 80))).toEqual([0, 0, 1, 1, 2, 2]);
  });

  it("starts again when there is time to read them twice", () => {
    expect([0, 59, 60, 70, 119].map((s) => at(s, 120))).toEqual([0, 2, 0, 1, 2]);
  });

  it("knows how much of it has passed, for the beads", () => {
    const passed = (elapsed: number) => adhkarAt(list, elapsed, 60).passed;
    expect([0, 5, 10, 25, 50, 60].map(passed)).toEqual([0, 0.5, 0, 0.5, 0.5, 1]);
  });

  it("never leaves the list", () => {
    expect(at(-5, 60)).toBe(0);
    expect(at(60, 60)).toBe(2);
    expect(at(500, 60)).toBe(2);
    expect(at(0, 0)).toBe(0);
  });

  it("tells the admin panel how long reading takes", () => {
    expect(readingMinutes("dhuhr")).toBe(5);
    expect(readingMinutes("fajr")).toBe(6);
  });
});
