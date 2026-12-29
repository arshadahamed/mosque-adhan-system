import express from "express";
import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import { createApp } from "../../../app.js";
import { createRateLimiter } from "../../../middleware/rate-limit.js";
import { signAccessToken } from "../../../lib/jwt.js";
import { notifyMosqueSubscribers } from "../notifications.service.js";

const favoritesStore = new Map<string, any>();
const notificationsStore = new Map<string, any>([
  [
    "notif_1",
    {
      id: "notif_1",
      userId: "user_member_1",
      type: "TIMETABLE_UPDATED",
      channel: "IN_APP",
      payload: { title: "Ramadan timetable published" },
      readAt: null,
      createdAt: new Date(),
    },
  ],
]);
const settingsStore = new Map<string, any>();
const mosqueUsersStore = new Map<string, any>([
  [
    "user_owner_1:mosque_near_1",
    { id: "mu_1", userId: "user_owner_1", mosqueId: "mosque_near_1", role: "MOSQUE_ADMIN" },
  ],
]);
const usersStore = new Map<string, any>([
  [
    "owner@mosque.org",
    {
      id: "user_owner_1",
      email: "owner@mosque.org",
      role: "MOSQUE_ADMIN",
      emailVerified: true,
    },
  ],
  [
    "successor@mosque.org",
    {
      id: "user_succ_1",
      email: "successor@mosque.org",
      role: "PUBLIC",
      emailVerified: false,
    },
  ],
]);

const mockMosques = [
  {
    id: "mosque_near_1",
    slug: "colombo-grand-mosque",
    name: "Colombo Grand Mosque",
    city: "Colombo",
    countryCode: "LK",
    latitude: 6.9271,
    longitude: 79.8612,
    timezone: "Asia/Colombo",
    status: "ONLINE",
    config: {},
  },
  {
    id: "mosque_far_2",
    slug: "paris-grand-mosque",
    name: "Grande Mosquée de Paris",
    city: "Paris",
    countryCode: "FR",
    latitude: 48.842,
    longitude: 2.3551,
    timezone: "Europe/Paris",
    status: "ONLINE",
    config: {},
  },
];

vi.mock("../../../config/db.js", () => ({
  prisma: {
    $transaction: vi.fn((promises: Promise<unknown>[]) => Promise.all(promises)),
    user: {
      count: vi.fn(() => Promise.resolve(usersStore.size)),
      findUnique: vi.fn(({ where }: any) => {
        if (where.email) return Promise.resolve(usersStore.get(where.email) ?? null);
        if (where.id) {
          return Promise.resolve([...usersStore.values()].find((u) => u.id === where.id) ?? null);
        }
        return Promise.resolve(null);
      }),
      update: vi.fn(({ where, data }: any) => {
        const u = [...usersStore.values()].find((x) => x.id === where.id);
        if (u) Object.assign(u, data);
        return Promise.resolve(u ?? null);
      }),
    },
    mosque: {
      findMany: vi.fn(() =>
        Promise.resolve(
          mockMosques.map((m) => ({
            ...m,
            _count: { favorites: 2, announcements: 3, events: 1, schedules: 1 },
          }))
        )
      ),
      count: vi.fn(() => Promise.resolve(mockMosques.length)),
      findUnique: vi.fn(({ where }: any) => {
        const m = mockMosques.find((x) => x.id === where.id || x.slug === where.slug);
        return Promise.resolve(m ?? null);
      }),
      // Every mosque here is approved: found by id, and never in the unapproved lookup.
      findFirst: vi.fn(({ where }: any) =>
        Promise.resolve(mockMosques.find((x) => x.id === where.AND[0].id) ?? null)
      ),
    },
    mosqueUser: {
      findMany: vi.fn(({ where }: any = {}) =>
        Promise.resolve(
          [...mosqueUsersStore.values()].filter(
            (u) => !where?.mosqueId || u.mosqueId === where.mosqueId
          )
        )
      ),
      findUnique: vi.fn(({ where }: any) => {
        const k = `${where.userId_mosqueId.userId}:${where.userId_mosqueId.mosqueId}`;
        return Promise.resolve(mosqueUsersStore.get(k) ?? null);
      }),
      upsert: vi.fn(({ where, create, update }: any) => {
        const k = `${where.userId_mosqueId.userId}:${where.userId_mosqueId.mosqueId}`;
        const existing = mosqueUsersStore.get(k);
        const row = existing ? { ...existing, ...update } : { id: `mu_${Date.now()}`, ...create };
        mosqueUsersStore.set(k, row);
        return Promise.resolve(row);
      }),
      delete: vi.fn(({ where }: any) => {
        const k = `${where.userId_mosqueId.userId}:${where.userId_mosqueId.mosqueId}`;
        mosqueUsersStore.delete(k);
        return Promise.resolve(null);
      }),
    },
    prayerSchedule: {
      findMany: vi.fn(() =>
        Promise.resolve([{
          id: "sched_1",
          source: "CALENDAR",
          method: "MWL",
          year: 2026,
          days: [
            {
              month: 12,
              day: 28,
              fajr: "05:05",
              shuruq: "06:22",
              dhuhr: "12:18",
              asr: "15:40",
              maghrib: "18:04",
              isha: "19:18",
            },
          ],
        }])
      ),
    },
    flashMessage: { findMany: vi.fn(() => Promise.resolve([])) },
    announcement: { findMany: vi.fn(() => Promise.resolve([])) },
    event: { findMany: vi.fn(() => Promise.resolve([])) },
    favorite: {
      count: vi.fn(() => Promise.resolve(favoritesStore.size)),
      findMany: vi.fn(({ where }: any = {}) =>
        Promise.resolve(
          [...favoritesStore.values()].filter(
            (f) =>
              (!where?.userId || f.userId === where.userId) &&
              (!where?.mosqueId || f.mosqueId === where.mosqueId)
          )
        )
      ),
      upsert: vi.fn(({ where, create }: any) => {
        const k = `${where.userId_mosqueId.userId}:${where.userId_mosqueId.mosqueId}`;
        const row = favoritesStore.get(k) ?? {
          id: `fav_${Date.now()}`,
          ...create,
          mosque: mockMosques[0],
        };
        favoritesStore.set(k, row);
        return Promise.resolve(row);
      }),
      deleteMany: vi.fn(({ where }: any) => {
        favoritesStore.delete(`${where.userId}:${where.mosqueId}`);
        return Promise.resolve({ count: 1 });
      }),
    },
    notification: {
      findMany: vi.fn(({ where }: any) =>
        Promise.resolve(
          [...notificationsStore.values()].filter((n) => n.userId === where.userId)
        )
      ),
      create: vi.fn(({ data }: any) => {
        const row = { id: `notif_${Date.now()}_${Math.random()}`, readAt: null, createdAt: new Date(), ...data };
        notificationsStore.set(row.id, row);
        return Promise.resolve(row);
      }),
      createMany: vi.fn(({ data }: any) => {
        for (const item of data) {
          const row = { id: `notif_${Date.now()}_${Math.random()}`, readAt: null, createdAt: new Date(), ...item };
          notificationsStore.set(row.id, row);
        }
        return Promise.resolve({ count: data.length });
      }),
      updateMany: vi.fn(({ where, data }: any) => {
        let count = 0;
        for (const n of notificationsStore.values()) {
          const matchesId = !where.id || n.id === where.id;
          const matchesUser = !where.userId || n.userId === where.userId;
          const matchesUnread = where.readAt === undefined || n.readAt === where.readAt;
          if (matchesId && matchesUser && matchesUnread) {
            Object.assign(n, data);
            count += 1;
          }
        }
        return Promise.resolve({ count });
      }),
    },
    session: {
      count: vi.fn(() => Promise.resolve(3)),
    },
    setting: {
      findUnique: vi.fn(({ where }: any) => Promise.resolve(settingsStore.get(where.key) ?? null)),
      upsert: vi.fn(({ where, create, update }: any) => {
        const existing = settingsStore.get(where.key);
        const row = existing ? { ...existing, ...update } : { id: where.key, ...create };
        settingsStore.set(where.key, row);
        return Promise.resolve(row);
      }),
    },
    auditLog: {
      create: vi.fn(() => Promise.resolve({})),
      findMany: vi.fn(({ where }: any = {}) =>
        Promise.resolve([
          {
            id: "audit_1",
            action: "config.update",
            entity: where?.entity ?? "config",
            entityId: "mosque_near_1",
            createdAt: new Date("2026-12-28T10:00:00.000Z"),
            actor: { id: "user_owner_1", email: "owner@mosque.org", role: "MOSQUE_ADMIN" },
          },
        ])
      ),
    },
  },
}));

vi.mock("../../../lib/email.js", () => ({
  sendMail: vi.fn().mockResolvedValue(undefined),
  emailVerifyHtml: vi.fn(() => "<p>verify</p>"),
  passwordResetHtml: vi.fn(() => "<p>reset</p>"),
}));

const app = createApp();

describe("Cross-cutting middleware, ETag caching, OpenAPI docs & engagement endpoints", () => {
  it("propagates X-Request-ID and serves HTML OpenAPI docs at GET /api/v1/docs", async () => {
    const res = await request(app)
      .get("/api/v1/docs")
      .set("X-Request-ID", "trace-req-2026");
    expect(res.status).toBe(200);
    expect(res.headers["x-request-id"]).toBe("trace-req-2026");
    expect(res.headers["content-type"]).toContain("text/html");
    expect(res.text).toContain("OpenAPI 3.1.0");
  });

  it("enforces sliding-window rate limits with 429 RATE_LIMITED and X-RateLimit headers", async () => {
    const mini = express();
    mini.use(createRateLimiter({ windowMs: 60_000, max: 2, keyPrefix: "unit" }));
    mini.get("/ping", (_req, res) => res.json({ ok: true }));

    const r1 = await request(mini).get("/ping");
    expect(r1.status).toBe(200);
    expect(r1.headers["x-ratelimit-limit"]).toBe("2");

    const r2 = await request(mini).get("/ping");
    expect(r2.status).toBe(200);
    expect(r2.headers["x-ratelimit-remaining"]).toBe("0");

    const r3 = await request(mini).get("/ping");
    expect(r3.status).toBe(429);
    expect(r3.body.error.code).toBe("RATE_LIMITED");
    expect(r3.headers["retry-after"]).toBeDefined();
  });

  it("returns ETag on GET /mosques/:id/widget and 304 Not Modified when If-None-Match matches", async () => {
    const first = await request(app).get("/api/v1/mosques/mosque_near_1/widget");
    expect(first.status).toBe(200);
    const etag = first.headers["etag"];
    expect(etag).toBeDefined();

    const cached = await request(app)
      .get("/api/v1/mosques/mosque_near_1/widget")
      .set("If-None-Match", etag);
    expect(cached.status).toBe(304);
  });

  it("dispatches enumeration-safe resend verification emails", async () => {
    const res = await request(app)
      .post("/api/v1/auth/resend-verification")
      .send({ email: "successor@mosque.org" });
    expect(res.status).toBe(200);
    expect(res.body.data.sent).toBe(true);
  });

  it("finds nearby mosques sorted by Haversine distance", async () => {
    const res = await request(app).get(
      "/api/v1/mosques/nearby?lat=6.93&lng=79.86&radiusKm=25"
    );
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].slug).toBe("colombo-grand-mosque");
    expect(res.body.data[0].distanceKm).toBeLessThan(5);
  });

  it("transfers sanctuary ownership to another user and retains caller as STAFF", async () => {
    const ownerToken = signAccessToken({
      sub: "user_owner_1",
      email: "owner@mosque.org",
      role: "MOSQUE_ADMIN",
    });

    const res = await request(app)
      .post("/api/v1/mosques/mosque_near_1/transfer")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "successor@mosque.org", keepSelfAsStaff: true });
    expect(res.status).toBe(200);
    expect(res.body.data.transferredTo.email).toBe("successor@mosque.org");
    expect(mosqueUsersStore.get("user_succ_1:mosque_near_1")?.role).toBe("MOSQUE_ADMIN");
    expect(mosqueUsersStore.get("user_owner_1:mosque_near_1")?.role).toBe("STAFF");
  });

  it("manages worshipper favorites, notifications, and Super Admin global settings", async () => {
    const memberToken = signAccessToken({
      sub: "user_member_1",
      email: "member@mosque.org",
      role: "PUBLIC",
    });

    const addFav = await request(app)
      .post("/api/v1/favorites")
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ mosqueId: "mosque_near_1" });
    expect(addFav.status).toBe(201);

    const listFav = await request(app)
      .get("/api/v1/favorites")
      .set("Authorization", `Bearer ${memberToken}`);
    expect(listFav.status).toBe(200);
    expect(listFav.body.data.length).toBe(1);

    const delFav = await request(app)
      .delete("/api/v1/favorites/mosque_near_1")
      .set("Authorization", `Bearer ${memberToken}`);
    expect(delFav.status).toBe(200);
    expect(delFav.body.data.removed).toBe(true);

    const listNotif = await request(app)
      .get("/api/v1/notifications")
      .set("Authorization", `Bearer ${memberToken}`);
    expect(listNotif.status).toBe(200);
    expect(listNotif.body.data.length).toBe(1);

    const readNotif = await request(app)
      .patch("/api/v1/notifications/notif_1/read")
      .set("Authorization", `Bearer ${memberToken}`);
    expect(readNotif.status).toBe(200);
    expect(readNotif.body.data.updated).toBe(true);

    const forbiddenSettings = await request(app)
      .patch("/api/v1/settings")
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ bannerText: "Blocked" });
    expect(forbiddenSettings.status).toBe(403);

    const superToken = signAccessToken({
      sub: "super_1",
      email: "admin@mawaqit.local",
      role: "SUPER_ADMIN",
    });
    const updateSettings = await request(app)
      .patch("/api/v1/settings")
      .set("Authorization", `Bearer ${superToken}`)
      .send({ bannerText: "Ramadan Kareem 1448", defaultCalcMethod: "MAKKAH" });
    expect(updateSettings.status).toBe(200);
    expect(updateSettings.body.data.bannerText).toBe("Ramadan Kareem 1448");
    expect(updateSettings.body.data.defaultCalcMethod).toBe("MAKKAH");
  });

  it("supports mosque subscribe, notification fan-out deduplication, read-all, and filtered audit logs", async () => {
    const memberToken = signAccessToken({
      sub: "user_member_1",
      email: "member@mosque.org",
      role: "PUBLIC",
    });

    const subRes = await request(app)
      .post("/api/v1/mosques/mosque_near_1/subscribe")
      .set("Authorization", `Bearer ${memberToken}`);
    expect(subRes.status).toBe(201);
    expect(subRes.body.data.subscribed).toBe(true);

    const fannedOut = await notifyMosqueSubscribers({
      mosqueId: "mosque_near_1",
      type: "ANNOUNCEMENT_PUBLISHED",
      title: "Eid Announcement",
      message: "Eid Salah starts at 07:30 AM",
      excludeUserId: "user_owner_1",
    });
    expect(fannedOut).toBeGreaterThanOrEqual(1);

    const readAllRes = await request(app)
      .post("/api/v1/notifications/read-all")
      .set("Authorization", `Bearer ${memberToken}`);
    expect(readAllRes.status).toBe(200);
    expect(readAllRes.body.data.count).toBeGreaterThanOrEqual(1);

    const superToken = signAccessToken({
      sub: "super_1",
      email: "admin@mawaqit.local",
      role: "SUPER_ADMIN",
    });
    const auditRes = await request(app)
      .get("/api/v1/mosques/audit-logs?entity=config&actor=owner@mosque.org&from=2026-12-01&to=2026-12-31")
      .set("Authorization", `Bearer ${superToken}`);
    expect(auditRes.status).toBe(200);
    expect(Array.isArray(auditRes.body.data)).toBe(true);
    expect(auditRes.body.data[0].action).toBe("config.update");

    const analyticsRes = await request(app)
      .get("/api/v1/analytics/overview")
      .set("Authorization", `Bearer ${superToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.mosques.total).toBe(2);
    expect(analyticsRes.body.data.users.total).toBe(2);
    expect(analyticsRes.body.data.popularMosques.length).toBeGreaterThan(0);
    expect(analyticsRes.body.data.system.uptimeSec).toBeGreaterThanOrEqual(0);
  });
});
