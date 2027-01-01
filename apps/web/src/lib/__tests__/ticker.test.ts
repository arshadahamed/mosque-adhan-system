import { describe, expect, it } from "vitest";
import { GLIDE_MS, nextMessage, tickerGlide, tickerStay } from "../ticker";

const AREA = 1000;
const GAP = 60;
const short = { width: 400, rtl: false, letters: 40 };
const long = { width: 2600, rtl: false, letters: 200 };
const arabic = { width: 2600, rtl: true, letters: 200 };

describe("nextMessage", () => {
  it("goes through the messages in order and starts again", () => {
    expect(nextMessage(["a", "b", "c"], "a")).toBe("b");
    expect(nextMessage(["a", "b", "c"], "c")).toBe("a");
  });

  it("brings a single message back", () => {
    expect(nextMessage(["a"], "a")).toBe("a");
  });

  it("starts at the first one when the message on screen was removed", () => {
    expect(nextMessage(["b", "c"], "a")).toBe("b");
  });

  it("reaches every message when two are the same", () => {
    const seen = new Set<string>();
    let now = "a";
    for (let i = 0; i < 6; i++) seen.add((now = nextMessage(["a", "b", "a", "c"], now)));
    expect([...seen].sort()).toEqual(["a", "b", "c"]);
  });
});

describe("tickerStay", () => {
  it("keeps a message that fits still, in the middle", () => {
    const stay = tickerStay(short, AREA);
    expect(stay.from).toBe(300);
    expect(stay.to).toBe(300);
  });

  it("gives longer messages more time to be read", () => {
    expect(tickerStay({ ...short, letters: 90 }, AREA).ms).toBeGreaterThan(tickerStay(short, AREA).ms);
    expect(tickerStay({ ...short, letters: 5 }, AREA).ms).toBeGreaterThanOrEqual(5000);
  });

  it("moves a message that is too long from its first letters to its last", () => {
    expect(tickerStay(long, AREA)).toMatchObject({ from: 0, to: -1600 });
  });

  it("starts at the right for Arabic", () => {
    expect(tickerStay(arabic, AREA)).toMatchObject({ from: -1600, to: 0 });
  });

  it("stands still at both ends of a long message, and passes slowly enough to read", () => {
    const { ms, wait } = tickerStay(long, AREA);
    const lettersPassed = (1600 / 2600) * 200;
    expect(wait).toBeGreaterThanOrEqual(2000);
    expect(lettersPassed / ((ms - 2 * wait) / 1000)).toBeLessThanOrEqual(9);
  });
});

describe("tickerGlide", () => {
  /** The left edges of both messages at the start and at the end of the glide. */
  const edges = (now: typeof short, next: typeof short) => {
    const g = tickerGlide(now, next, AREA, GAP);
    return { now: [g.from, g.to], next: [g.from + g.nextAt, g.to + g.nextAt], ms: g.ms };
  };

  it.each([
    ["short to short", short, { ...short, width: 700 }],
    ["short to long", short, long],
    ["long to short", long, short],
    ["long to itself", long, long],
    ["Arabic to short", arabic, short],
    ["short to Arabic", short, arabic],
  ])("starts where the message stands and ends where the next one is read: %s", (_, now, next) => {
    const e = edges(now, next);
    expect(e.now[0]).toBe(tickerStay(now, AREA).to);
    expect(e.next[1]).toBe(tickerStay(next, AREA).from);
  });

  it.each([
    ["short", short],
    ["long", long],
    ["Arabic", arabic],
  ])("keeps the next message out of sight until it moves, and never lets them touch: %s", (_, now) => {
    const e = edges(now, short);
    expect(e.next[0]).toBeGreaterThanOrEqual(AREA);
    expect(e.next[0] - (e.now[0] + now.width)).toBeGreaterThanOrEqual(GAP);
    expect(e.now[1] + now.width).toBeLessThanOrEqual(0);
  });

  it("takes longer over a long way, so that nothing rushes past", () => {
    expect(edges(short, short).ms).toBe(GLIDE_MS);
    expect(edges(arabic, short).ms).toBeGreaterThan(GLIDE_MS);
  });
});
