import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = { id: string; enabled: boolean; onMainScreen: boolean; startsAt: Date | null; endsAt: Date | null };
const rows = vi.hoisted(() => [] as unknown[]);

/** Applies the date and on/off conditions the way the database would. */
function matches(row: any, where: any): boolean {
  return Object.entries(where).every(([key, rule]: [string, any]) => {
    if (key === "AND") return rule.every((r: any) => matches(row, r));
    if (key === "OR") return rule.some((r: any) => matches(row, r));
    if (key === "mosqueId") return true;
    if (rule === null || typeof rule !== "object") return row[key] === rule;
    return row[key] !== null && Object.entries(rule).every(([op, value]: [string, any]) =>
      ({ gt: row[key] > value, gte: row[key] >= value, lt: row[key] < value, lte: row[key] <= value })[op]);
  });
}

vi.mock("../../../config/db.js", () => ({
  prisma: {
    mosque: { findUnique: vi.fn(() => Promise.resolve({ id: "m1", timezone: "Asia/Colombo" })) },
    prayerSchedule: { findUnique: vi.fn(() => Promise.resolve(null)), findMany: vi.fn(() => Promise.resolve([])) },
    flashMessage: { findMany: vi.fn(() => Promise.resolve([])) },
    event: { findMany: vi.fn(() => Promise.resolve([])) },
    announcement: { findMany: vi.fn(({ where }: any) => Promise.resolve(rows.filter((r) => matches(r, where)))) },
  },
}));

const { getWidgetData } = await import("../prayer.service.js");

const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY);
const notice = (id: string, extra: Partial<Row>): Row => ({
  id, enabled: true, onMainScreen: true, startsAt: null, endsAt: null, ...extra,
});

beforeEach(() => void rows.splice(0));

describe("notices sent to screens", () => {
  it("include those starting in the coming weeks, so a screen without internet can show them on time", async () => {
    rows.push(
      notice("now", {}),
      notice("next-week", { startsAt: inDays(7) }),
      notice("next-week-only-for-a-day", { startsAt: inDays(7), endsAt: inDays(8) }),
      notice("in-a-year", { startsAt: inDays(365) }),
      notice("switched-off", { startsAt: inDays(7), enabled: false }),
      notice("phones-only", { startsAt: inDays(7), onMainScreen: false }),
      notice("over", { startsAt: inDays(-7), endsAt: inDays(-1) })
    );
    const widget = await getWidgetData("m1");
    expect(widget.announcements.map((a) => a.id)).toEqual(["now"]);
    expect(widget.laterAnnouncements.map((a) => a.id)).toEqual(["next-week", "next-week-only-for-a-day"]);
  });
});
