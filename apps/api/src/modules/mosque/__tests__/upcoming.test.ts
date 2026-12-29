import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import request from "supertest";
import { signAccessToken } from "../../../lib/jwt.js";
import { foldIqamahChanges, fridayEntrySchema, iqamahChangeSchema, normaliseRota } from "../upcoming.js";

let config: any;
let schedules: any[];
const notified: any[] = [];

vi.mock("../../../config/db.js", () => {
  const mosque = { id: "m1", slug: "m-one", name: "Test Mosque", timezone: "Asia/Colombo" };
  return {
    prisma: {
      mosque: {
        findUnique: vi.fn(() => Promise.resolve({ ...mosque, config })),
        findMany: vi.fn(() => Promise.resolve([])),
        findFirst: vi.fn(() => Promise.resolve(null)), // approved
      },
      mosqueUser: {
        findUnique: vi.fn(({ where }: any) =>
          Promise.resolve(where.userId_mosqueId.userId === "staff" ? { role: "STAFF" } : null)
        ),
        findMany: vi.fn(() => Promise.resolve([{ userId: "someone" }])),
      },
      favorite: { findMany: vi.fn(() => Promise.resolve([])) },
      notification: {
        createMany: vi.fn(({ data }: any) => {
          notified.push(...data);
          return Promise.resolve({ count: data.length });
        }),
      },
      mosqueConfig: {
        findUnique: vi.fn(() => Promise.resolve(config)),
        upsert: vi.fn(({ update }: any) => {
          config = { ...config, ...update };
          return Promise.resolve(config);
        }),
      },
      prayerSchedule: {
        findUnique: vi.fn(({ where }: any) =>
          Promise.resolve(schedules.find((s) => s.year === where.mosqueId_year.year) ?? null)
        ),
        findMany: vi.fn(() => Promise.resolve(schedules)),
        deleteMany: vi.fn(() => Promise.resolve({})),
        create: vi.fn(({ data }: any) => {
          const row = { id: "new", ...data, days: data.days.createMany.data };
          schedules.push(row);
          return Promise.resolve(row);
        }),
      },
      flashMessage: { findMany: vi.fn(() => Promise.resolve([])) },
      announcement: { findMany: vi.fn(() => Promise.resolve([])) },
      event: { findMany: vi.fn(() => Promise.resolve([])) },
      auditLog: { create: vi.fn(() => Promise.resolve({})) },
      $transaction: vi.fn(async (fn: any) => fn((await import("../../../config/db.js")).prisma)),
    },
  };
});

const { createApp } = await import("../../../app.js");
const app = createApp();
const bearer = (sub: string) => ({ Authorization: `Bearer ${signAccessToken({ sub, role: "STAFF" } as any)}` });
let auth: { Authorization: string };
const day = (month: number, d: number) => ({ month, day: d, fajr: "04:57", shuruq: "06:20", dhuhr: "12:12", asr: "15:33", maghrib: "18:03", isha: "19:17" });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-31T08:00:00Z"));
  auth = bearer("staff"); // signed after the clock moves, or it would already have expired
  config = { iqama: { enabled: true, isha: { mode: "delay", value: 10 } }, jumua: { enabled: true } };
  schedules = [{ year: 2026, source: "CALENDAR", method: null, days: [day(12, 31), day(1, 1), day(1, 2)] }];
  notified.length = 0;
});
afterEach(() => vi.useRealTimers());

describe("scheduled iqamah changes", () => {
  it("applies started changes in order and keeps future ones", () => {
    const folded = foldIqamahChanges(
      {
        isha: { mode: "delay", value: 10 },
        changes: [
          { from: "2027-02-01", prayer: "isha", mode: "fixed", value: "20:30" },
          { from: "2027-01-10", prayer: "isha", mode: "fixed", value: "20:15" },
          { from: "2027-01-01", prayer: "isha", mode: "fixed", value: "20:00" },
        ],
      },
      "2027-01-15"
    );
    expect(folded.isha).toEqual({ mode: "fixed", value: "20:15" });
    expect(folded.changes).toHaveLength(1);
  });

  it("requires a time for fixed and minutes for delay", () => {
    expect(iqamahChangeSchema.safeParse({ from: "2027-01-01", prayer: "isha", mode: "fixed", value: 10 }).success).toBe(false);
    expect(iqamahChangeSchema.safeParse({ from: "2027-01-01", prayer: "isha", mode: "delay", value: 10 }).success).toBe(true);
  });

  it("saves changes, tells followers once, and survives a normal settings save", async () => {
    const changes = [{ from: "2027-01-02", prayer: "isha", mode: "fixed", value: "20:15" }];
    const saved = await request(app).put("/api/v1/mosques/m1/iqamah-changes").set(auth).send({ changes });
    expect(saved.status).toBe(200);
    expect(notified[0].payload.message).toBe("Isha iqamah at 20:15 from Saturday 2 January.");
    await request(app).put("/api/v1/mosques/m1/iqamah-changes").set(auth).send({ changes });
    expect(notified).toHaveLength(1);

    await request(app).patch("/api/v1/mosques/m1/config/iqama").set(auth).send({ enabled: true, isha: { mode: "delay", value: 5 } });
    expect(config.iqama.isha.value).toBe(5);
    expect(config.iqama.changes).toEqual(changes);
  });

  it("refuses people without access to the mosque", async () => {
    const res = await request(app).put("/api/v1/mosques/m1/iqamah-changes").set(bearer("outsider")).send({ changes: [] });
    expect(res.status).toBe(403);
  });
});

describe("Friday rota", () => {
  it("only accepts Fridays and drops past ones", async () => {
    expect(fridayEntrySchema.safeParse({ date: "2027-01-02", khateeb: "Imam A" }).success).toBe(false);
    expect(normaliseRota([
      { date: "2026-12-25", session: 1, khateeb: "Past" },
      { date: "2027-01-01", session: 2, khateeb: "Second" },
      { date: "2027-01-01", session: 1, khateeb: "First" },
    ], "2026-12-31").map((r) => r.khateeb)).toEqual(["First", "Second"]);

    await request(app).put("/api/v1/mosques/m1/friday-rota").set(auth).send({ rota: [{ date: "2027-01-01", khateeb: "Imam A", topic: "Patience" }] });
    await request(app).patch("/api/v1/mosques/m1/config/jumua").set(auth).send({ enabled: false });
    expect(config.jumua).toEqual({ enabled: false, rota: [{ date: "2027-01-01", session: 1, khateeb: "Imam A", topic: "Patience" }] });
  });
});

describe("New Year", () => {
  it("serves tomorrow's times on 31 December without a new timetable", async () => {
    const { body } = await request(app).get("/api/v1/mosques/m1/widget");
    expect(body.data.tomorrow).toMatchObject({ year: 2027, month: 1, day: 1, fajr: "04:57", estimatedFromYear: 2026 });
    expect(body.data.scheduleMeta).toMatchObject({ estimatedFrom: "2027-01-01", estimatedFromYear: 2026 });
    expect(body.data.days).toHaveLength(3);
  });

  it("creates the new year once and never overwrites it", async () => {
    const first = await request(app).post("/api/v1/mosques/m1/prayer-times/rollover").set(auth).send({ year: 2027 });
    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({ copiedFromYear: 2026, dayCount: 3 });
    const again = await request(app).post("/api/v1/mosques/m1/prayer-times/rollover").set(auth).send({ year: 2027 });
    expect(again.status).toBe(409);
  });

  it("shows estimates to the public month view but not to the editor", async () => {
    const editor = await request(app).get("/api/v1/mosques/m1/prayer-times/2027/1");
    const visitor = await request(app).get("/api/v1/mosques/m1/prayer-times/2027/1?estimate=1");
    expect(editor.body.data.days).toHaveLength(0);
    expect(visitor.body.data).toMatchObject({ estimated: true });
    expect(visitor.body.data.days).toHaveLength(2);
  });
});
