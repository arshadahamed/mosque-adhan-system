import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import { createApp } from "../../../app.js";
import { signAccessToken } from "../../../lib/jwt.js";

// ─── DB mock ─────────────────────────────────────────────────────────────────
const mosques = new Map<string, any>();
const mosqueUsers = new Map<string, any>();
const mosqueImages = new Map<string, any>();
const usersByEmail = new Map<string, any>([
  [
    "volunteer@mosque.org",
    {
      id: "user_vol_1",
      email: "volunteer@mosque.org",
      firstName: "Bilal",
      lastName: "Rahman",
      role: "PUBLIC",
    },
  ],
]);
let idSeq = 0;

vi.mock("../../../config/db.js", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(({ where }: any) => {
        if (where.email) return Promise.resolve(usersByEmail.get(where.email) ?? null);
        if (where.id) {
          return Promise.resolve([...usersByEmail.values()].find((u) => u.id === where.id) ?? null);
        }
        return Promise.resolve(null);
      }),
      update: vi.fn(({ where, data }: any) => {
        const u = [...usersByEmail.values()].find((x) => x.id === where.id);
        if (u) Object.assign(u, data);
        return Promise.resolve(u ?? null);
      }),
      updateMany: vi.fn(() => Promise.resolve({ count: 0 })),
      findMany: vi.fn(() => Promise.resolve([])),
    },
    mosque: {
      findMany: vi.fn(({ where, skip = 0, take = 20 }: any) => {
        let list = [...mosques.values()];
        if (where?.OR?.[0].id) {
          return Promise.resolve(list.filter((m) => m.id === where.OR[0].id || m.slug === where.OR[1].slug));
        }
        if (where?.OR) {
          const q = where.OR[0].name.contains.toLowerCase();
          list = list.filter((m) => m.name.toLowerCase().includes(q));
        }
        if (where?.countryCode) list = list.filter((m) => m.countryCode === where.countryCode);
        return Promise.resolve(list.slice(skip, skip + take));
      }),
      count: vi.fn(({ where }: any = {}) => {
        let list = [...mosques.values()];
        if (where?.status) list = list.filter((m) => m.status === where.status);
        return Promise.resolve(list.length);
      }),
      findUnique: vi.fn(({ where }: any) => {
        const m = where.slug
          ? [...mosques.values()].find((x) => x.slug === where.slug)
          : mosques.get(where.id);
        return Promise.resolve(m ? { ...m, config: {}, subscription: {} } : null);
      }),
      create: vi.fn(({ data }: any) => {
        const id = `mosque_${++idSeq}`;
        const m = {
          id,
          ...data,
          status: "OFFLINE",
          createdAt: new Date(),
          updatedAt: new Date(),
          config: {},
          subscription: {},
        };
        mosques.set(id, m);
        return Promise.resolve(m);
      }),
      update: vi.fn(({ where, data }: any) => {
        const m = mosques.get(where.id);
        if (m) {
          Object.assign(m, data);
          mosques.set(where.id, m);
        }
        return Promise.resolve(m ? { ...m, config: {} } : null);
      }),
      delete: vi.fn(({ where }: any) => {
        const m = mosques.get(where.id);
        mosques.delete(where.id);
        return Promise.resolve(m);
      }),
    },
    mosqueConfig: {
      findUnique: vi.fn(() => Promise.resolve({})),
      upsert: vi.fn(() => Promise.resolve({})),
    },
    mosqueUser: {
      findMany: vi.fn(({ where }: any = {}) => {
        const all = [...mosqueUsers.values()];
        if (where?.mosqueId) {
          return Promise.resolve(all.filter((u) => u.mosqueId === where.mosqueId));
        }
        return Promise.resolve(all);
      }),
      findUnique: vi.fn(({ where }: any) => {
        const key = `${where.userId_mosqueId.userId}:${where.userId_mosqueId.mosqueId}`;
        return Promise.resolve(mosqueUsers.get(key) ?? null);
      }),
      upsert: vi.fn(({ where, create, update }: any) => {
        const key = `${where.userId_mosqueId.userId}:${where.userId_mosqueId.mosqueId}`;
        const existing = mosqueUsers.get(key);
        const userRec = [...usersByEmail.values()].find((u) => u.id === where.userId_mosqueId.userId);
        const saved = existing
          ? { ...existing, ...update, user: userRec }
          : { id: `mu_${++idSeq}`, ...create, user: userRec };
        mosqueUsers.set(key, saved);
        return Promise.resolve(saved);
      }),
      delete: vi.fn(({ where }: any) => {
        const key = `${where.userId_mosqueId.userId}:${where.userId_mosqueId.mosqueId}`;
        mosqueUsers.delete(key);
        return Promise.resolve(null);
      }),
      count: vi.fn(() => Promise.resolve(0)),
    },
    mosqueImage: {
      count: vi.fn(() => Promise.resolve(mosqueImages.size)),
      findMany: vi.fn(({ where }: any) =>
        Promise.resolve([...mosqueImages.values()].filter((img) => img.mosqueId === where.mosqueId))
      ),
      findUnique: vi.fn(({ where }: any) => Promise.resolve(mosqueImages.get(where.id) ?? null)),
      create: vi.fn(({ data }: any) => {
        const img = { id: `img_${++idSeq}`, ...data };
        mosqueImages.set(img.id, img);
        return Promise.resolve(img);
      }),
      update: vi.fn(({ where, data }: any) => {
        const img = mosqueImages.get(where.id);
        if (img) Object.assign(img, data);
        return Promise.resolve(img);
      }),
      delete: vi.fn(({ where }: any) => {
        const img = mosqueImages.get(where.id);
        mosqueImages.delete(where.id);
        return Promise.resolve(img);
      }),
    },
    announcement: { count: vi.fn(() => Promise.resolve(0)) },
    flashMessage: { count: vi.fn(() => Promise.resolve(0)) },
    event: { count: vi.fn(() => Promise.resolve(0)) },
    prayerSchedule: { count: vi.fn(() => Promise.resolve(0)) },
    subscription: { create: vi.fn(() => Promise.resolve({})) },
    auditLog: {
      create: vi.fn(() => Promise.resolve({})),
      findMany: vi.fn(() => Promise.resolve([])),
    },
    $transaction: vi.fn((args: any[]) => Promise.all(args)),
  },
}));

vi.mock("../../../lib/email.js", () => ({
  sendMail: vi.fn().mockResolvedValue(undefined),
  emailVerifyHtml: vi.fn(() => ""),
  passwordResetHtml: vi.fn(() => ""),
}));

// ─── Tokens ───────────────────────────────────────────────────────────────────
const adminToken = signAccessToken({ sub: "user_admin", email: "admin@x.com", role: "SUPER_ADMIN" });
const staffToken = signAccessToken({ sub: "user_staff", email: "staff@x.com", role: "STAFF" });

const app = createApp();

const newMosque = {
  name: "Test Masjid",
  address: "123 Main St",
  city: "Colombo",
  zipcode: "00100",
  countryCode: "LK",
  latitude: 6.9271,
  longitude: 79.8612,
  timezone: "Asia/Colombo",
};

describe("GET /api/v1/mosques", () => {
  it("returns paginated list (public)", async () => {
    const res = await request(app).get("/api/v1/mosques");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.meta).toHaveProperty("total");
  });
});

describe("POST /api/v1/mosques", () => {
  it("returns 401 without auth", async () => {
    const res = await request(app).post("/api/v1/mosques").send(newMosque);
    expect(res.status).toBe(401);
  });

  it("lets any account add one, which then waits for approval", async () => {
    const res = await request(app)
      .post("/api/v1/mosques")
      .set("Authorization", `Bearer ${staffToken}`)
      .send({ ...newMosque, name: "Staff Masjid" });
    expect(res.status).toBe(201);
  });

  it("creates mosque as SUPER_ADMIN", async () => {
    const res = await request(app)
      .post("/api/v1/mosques")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(newMosque);
    expect(res.status).toBe(201);
    expect(res.body.data.slug).toBe("test-masjid");
    expect(res.body.data.name).toBe("Test Masjid");
  });

  it("returns 400 for missing required fields", async () => {
    const res = await request(app)
      .post("/api/v1/mosques")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "X" });
    expect(res.status).toBe(400);
  });
});

describe("GET /api/v1/mosques/:slug", () => {
  it("returns 404 for unknown slug", async () => {
    const res = await request(app).get("/api/v1/mosques/does-not-exist");
    expect(res.status).toBe(404);
  });
});

describe("PATCH /api/v1/mosques/:id/config/:section", () => {
  it("returns 400 for invalid section", async () => {
    const res = await request(app)
      .patch("/api/v1/mosques/mosque_1/config/invalid_section")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ foo: "bar" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_SECTION");
  });

  it("updates config section as SUPER_ADMIN", async () => {
    const res = await request(app)
      .patch("/api/v1/mosques/mosque_1/config/display")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ theme: "dark" });
    expect(res.status).toBe(200);
  });
});

describe("Overview Stats, Remote Broadcast, Staff CRUD & Gallery CRUD", () => {
  it("returns overview KPI telemetry for authenticated admin", async () => {
    const res = await request(app)
      .get("/api/v1/mosques/stats/overview")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty("totalMosques");
    expect(res.body.data).toHaveProperty("connectedScreens");
  });

  it("pushes live SSE flash broadcast and reports stream status", async () => {
    const statusRes = await request(app)
      .get("/api/v1/mosques/mosque_1/stream-status")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.connectedScreens).toBe(0);

    const bRes = await request(app)
      .post("/api/v1/mosques/mosque_1/broadcast")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ type: "flash-now", message: "Silence phones before Iqamah" });
    expect(bRes.status).toBe(200);
    expect(bRes.body.data.type).toBe("flash-now");
  });

  it("manages staff members by email (create, list, role update, delete)", async () => {
    const addRes = await request(app)
      .post("/api/v1/mosques/mosque_1/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ email: "volunteer@mosque.org", role: "STAFF" });
    expect(addRes.status).toBe(201);
    expect(addRes.body.data.role).toBe("STAFF");

    const patchRes = await request(app)
      .patch("/api/v1/mosques/mosque_1/users/user_vol_1")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "MOSQUE_ADMIN" });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.role).toBe("MOSQUE_ADMIN");

    const delRes = await request(app)
      .delete("/api/v1/mosques/mosque_1/users/user_vol_1")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.removed).toBe(true);
  });

  it("performs full MosqueImage gallery CRUD", async () => {
    const createRes = await request(app)
      .post("/api/v1/mosques/mosque_1/images")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ url: "https://cdn.example.com/hall.jpg", kind: "interior" });
    expect(createRes.status).toBe(201);
    const imgId = createRes.body.data.id;

    const listRes = await request(app).get("/api/v1/mosques/mosque_1/images");
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThanOrEqual(1);

    const updateRes = await request(app)
      .patch(`/api/v1/mosques/mosque_1/images/${imgId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ kind: "exterior" });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.kind).toBe("exterior");

    const delRes = await request(app)
      .delete(`/api/v1/mosques/mosque_1/images/${imgId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.deleted).toBe(true);
  });

  it("accepts uploaded local /api/v1/uploads/... logoUrl on PATCH /mosques/:id and blocks unsafe schemes", async () => {
    const okRes = await request(app)
      .patch("/api/v1/mosques/mosque_1")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ logoUrl: "/api/v1/uploads/mosque-emblem.png" });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.logoUrl).toBe("/api/v1/uploads/mosque-emblem.png");

    const badRes = await request(app)
      .patch("/api/v1/mosques/mosque_1")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ logoUrl: "javascript:alert(1)" });
    expect(badRes.status).toBe(400);
  });
});
