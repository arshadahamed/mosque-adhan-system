import { describe, expect, it, vi } from "vitest";
import { fitWithin, smallestGoodCopy } from "../shrink-photo";

describe("fitWithin", () => {
  it("makes the longest side fit and keeps the shape", () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
  });

  it("never makes a picture larger", () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });

  it("never makes a side vanish", () => {
    expect(fitWithin(9000, 3, 1600)).toEqual({ width: 1600, height: 1 });
  });
});

describe("smallestGoodCopy", () => {
  /** Stands in for the browser's JPEG writer: more dots and better quality need more bytes. */
  const writer = (bytesPerDot: number) =>
    vi.fn(async (width: number, height: number, quality: number) => new Blob([new Uint8Array(width * height * quality * bytesPerDot)]));

  it("keeps the first copy when it is small enough", async () => {
    const encode = writer(0.1);
    const copy = await smallestGoodCopy({ width: 4000, height: 3000 }, encode, 500_000);
    expect(encode).toHaveBeenCalledTimes(1);
    expect(encode).toHaveBeenCalledWith(1600, 1200, expect.any(Number));
    expect(copy.size).toBeLessThanOrEqual(500_000);
  });

  it("goes down in quality first, because a sign must stay readable", async () => {
    const encode = writer(0.35);
    const copy = await smallestGoodCopy({ width: 4000, height: 3000 }, encode, 500_000);
    expect(copy.size).toBeLessThanOrEqual(500_000);
    expect(encode.mock.calls.every(([width]) => width === 1600)).toBe(true);
    const qualities = encode.mock.calls.map(([, , quality]) => quality);
    expect(qualities).toEqual([...qualities].sort((a, b) => b - a));
    expect(qualities.length).toBeGreaterThan(1);
  });

  it("makes a very detailed picture smaller until it fits", async () => {
    const encode = writer(3);
    const copy = await smallestGoodCopy({ width: 4000, height: 3000 }, encode, 500_000);
    expect(copy.size).toBeLessThanOrEqual(500_000);
    expect(encode.mock.calls.at(-1)![0]).toBeLessThan(1600);
  });

  it("gives up on a picture that never fits instead of trying for ever", async () => {
    const encode = vi.fn(async () => new Blob([new Uint8Array(900_000)]));
    await expect(smallestGoodCopy({ width: 4000, height: 3000 }, encode, 500_000)).rejects.toThrow();
    expect(encode.mock.calls.length).toBeLessThan(20);
  });
});
