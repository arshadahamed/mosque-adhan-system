import { describe, expect, it, vi } from "vitest";
import { fetchYearAhead } from "../year-ahead";

const reply = (body: unknown, ok = true) => ({ ok, json: async () => body }) as Response;

describe("fetchYearAhead", () => {
  it("collects this month and the next twelve, across the new year", async () => {
    const get = vi.fn(async (url: string) => {
      const [, year, month] = url.match(/prayer-times\/(\d+)\/(\d+)\?estimate=1$/)!.map(Number);
      return reply({ data: { days: [{ year, month, day: 1, fajr: "05:00" }] } });
    });
    const days = await fetchYearAhead("/api/v1", "m1", "2026-12-29", get);
    expect(get).toHaveBeenCalledTimes(13);
    expect(get.mock.calls[0][0]).toBe("/api/v1/mosques/m1/prayer-times/2026/12?estimate=1");
    expect(days?.map((d) => `${d.year}-${d.month}`)).toEqual([
      "2026-12", ...Array.from({ length: 12 }, (_, i) => `2027-${i + 1}`),
    ]);
  });

  it("gives nothing when any month fails, so a good saved copy is not replaced", async () => {
    let n = 0;
    expect(await fetchYearAhead("/api", "m1", "2026-12-29", async () => reply({ data: { days: [] } }, ++n !== 5))).toBeNull();
    expect(await fetchYearAhead("/api", "m1", "2026-12-29", async () => { throw new TypeError("offline"); })).toBeNull();
  });
});
