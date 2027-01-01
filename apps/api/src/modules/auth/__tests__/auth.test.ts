import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { createApp } from "../../../app.js";
import { signAccessToken } from "../../../lib/jwt.js";

// Isolate from real DB and email
vi.mock("../../../config/db.js", () => {
  const users = new Map<string, any>();
  const settings = new Map<string, any>();
  const tokens = new Map<string, any>();
  const sessions = new Map<string, any>();

  return {
    prisma: {
      user: {
        findUnique: vi.fn(({ where }: any) => {
          if (where.email) return Promise.resolve(users.get(where.email) ?? null);
          if (where.id) return Promise.resolve([...users.values()].find(u => u.id === where.id) ?? null);
          return Promise.resolve(null);
        }),
        create: vi.fn(({ data }: any) => {
          const user = { id: `u_${Math.random()}`, ...data, emailVerified: false, twoFactorEnabled: false, twoFactorSecret: null, status: "active", role: "PUBLIC", createdAt: new Date(), updatedAt: new Date() };
          users.set(user.email, user);
          return Promise.resolve(user);
        }),
        update: vi.fn(({ where, data }: any) => {
          const user = [...users.values()].find(u => u.id === where.id);
          if (!user) return Promise.resolve(null);
          Object.assign(user, data);
          return Promise.resolve(user);
        }),
        delete: vi.fn(({ where }: any) => {
          const user = [...users.values()].find((u) => u.id === where.id);
          if (user) users.delete(user.email);
          return Promise.resolve(user ?? null);
        }),
        count: vi.fn(({ where }: any = {}) => {
          const list = [...users.values()].filter(
            (u) => (!where?.role || u.role === where.role) && (!where?.status || u.status === where.status)
          );
          return Promise.resolve(list.length);
        }),
        findMany: vi.fn(({ where, take = 60 }: any = {}) => {
          let list = [...users.values()];
          if (where?.role) list = list.filter((u) => u.role === where.role);
          return Promise.resolve(
            list.slice(0, take).map((u) => ({
              id: u.id,
              email: u.email,
              firstName: u.firstName ?? null,
              lastName: u.lastName ?? null,
              locale: u.locale ?? "en",
              role: u.role,
              emailVerified: u.emailVerified,
              twoFactorEnabled: u.twoFactorEnabled,
              status: u.status,
              createdAt: u.createdAt,
              _count: { sessions: 1 },
              mosqueLinks: [],
            }))
          );
        }),
      },
      refreshToken: {
        create: vi.fn(({ data }: any) => { const t = { id: `rt_${Math.random()}`, ...data, revokedAt: null }; tokens.set(t.tokenHash, t); return Promise.resolve(t); }),
        findUnique: vi.fn(({ where }: any) => Promise.resolve(tokens.get(where.tokenHash) ?? null)),
        update: vi.fn(({ where, data }: any) => { const t = tokens.get(where.id) ?? [...tokens.values()].find(t => t.id === where.id); if (t) Object.assign(t, data); return Promise.resolve(t); }),
        updateMany: vi.fn(({ where, data }: any) => {
          // Like the database: a row changes only when every given field matches
          const hits = [...tokens.values()].filter((t) => Object.entries(where).every(([k, v]) => t[k] === v));
          hits.forEach((t) => Object.assign(t, data));
          return Promise.resolve({ count: hits.length });
        }),
        deleteMany: vi.fn(() => Promise.resolve({ count: 0 })),
      },
      session: {
        upsert: vi.fn(({ create }: any) => {
          const row = sessions.get(create.id) ?? { ...create };
          row.lastSeenAt = new Date();
          sessions.set(create.id, row);
          return Promise.resolve(row);
        }),
        findMany: vi.fn(({ where }: any) =>
          Promise.resolve([...sessions.values()].filter((s) => s.userId === where.userId))
        ),
        delete: vi.fn(({ where }: any) => {
          sessions.delete(where.id);
          return Promise.resolve(null);
        }),
        deleteMany: vi.fn(({ where }: any) => {
          let count = 0;
          for (const [k, s] of sessions.entries()) {
            if (s.userId === where.userId && (!where.id || s.id === where.id)) {
              sessions.delete(k);
              count += 1;
            }
          }
          return Promise.resolve({ count });
        }),
      },
      setting: {
        findUnique: vi.fn(({ where }: any) => Promise.resolve(settings.get(where.key) ?? null)),
        upsert: vi.fn(({ where, create }: any) => { settings.set(where.key, { key: where.key, ...create }); return Promise.resolve({ key: where.key, ...create }); }),
        delete: vi.fn(({ where }: any) => { settings.delete(where.key); return Promise.resolve(null); }),
      },
      auditLog: {
        create: vi.fn(() => Promise.resolve({})),
      },
    },
  };
});

vi.mock("../../../lib/email.js", () => ({
  sendMail: vi.fn().mockResolvedValue(undefined),
  emailVerifyHtml: vi.fn(() => "<p>verify</p>"),
  passwordResetHtml: vi.fn(() => "<p>reset</p>"),
}));

const app = createApp();

describe("POST /api/v1/auth/register", () => {
  it("returns 201 with user id and email", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "test@example.com", password: "Password1!" });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({ email: "test@example.com" });
    expect(res.body.data.id).toBeDefined();
  });

  it("never gives the plain password to the database, which would refuse the whole sign-up", async () => {
    const { prisma } = await import("../../../config/db.js");
    await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "plain@example.com", password: "password123", firstName: "Amina" });

    expect(vi.mocked(prisma.user.create).mock.lastCall![0].data).toEqual({
      email: "plain@example.com",
      firstName: "Amina",
      passwordHash: expect.stringMatching(/^\$2/),
    });
  });

  it("returns 409 when email already exists", async () => {
    await request(app).post("/api/v1/auth/register").send({ email: "dup@example.com", password: "Password1!" });
    const res = await request(app).post("/api/v1/auth/register").send({ email: "dup@example.com", password: "Password1!" });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("EMAIL_TAKEN");
  });

  it("returns 403 while registration is switched off", async () => {
    const { prisma } = await import("../../../config/db.js");
    vi.mocked(prisma.setting.findUnique).mockResolvedValueOnce({
      id: "s1",
      key: "platform:global",
      value: { registrationOpen: false },
    } as never);
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "late@example.com", password: "Password1!" });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("REGISTRATION_CLOSED");
  });

  it("returns 400 for invalid email", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({ email: "not-an-email", password: "Password1!" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns 400 for short password", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({ email: "x@x.com", password: "short" });
    expect(res.status).toBe(400);
  });
});

describe("POST /api/v1/auth/login", () => {
  beforeEach(async () => {
    await request(app).post("/api/v1/auth/register").send({ email: "login@example.com", password: "Password1!" });
  });

  it("returns 401 for wrong password", async () => {
    const res = await request(app).post("/api/v1/auth/login").send({ email: "login@example.com", password: "WrongPass!" });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  it("returns 401 for unknown email", async () => {
    const res = await request(app).post("/api/v1/auth/login").send({ email: "nobody@example.com", password: "Password1!" });
    expect(res.status).toBe(401);
  });

  it("returns accessToken and sets refresh cookie on success", async () => {
    const res = await request(app).post("/api/v1/auth/login").send({ email: "login@example.com", password: "Password1!" });
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.user.email).toBe("login@example.com");
    const cookies = (res.headers["set-cookie"] as unknown as string[]) ?? [];
    expect(cookies.some((c: string) => c.startsWith("refresh_token="))).toBe(true);
  });
});

describe("GET /api/v1/auth/me", () => {
  it("returns 401 without token", async () => {
    const res = await request(app).get("/api/v1/auth/me");
    expect(res.status).toBe(401);
  });

  it("returns user when valid token supplied", async () => {
    await request(app).post("/api/v1/auth/register").send({ email: "me@example.com", password: "Password1!" });
    const loginRes = await request(app).post("/api/v1/auth/login").send({ email: "me@example.com", password: "Password1!" });
    const { accessToken } = loginRes.body.data;

    const res = await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe("me@example.com");
    expect(res.body.data.passwordHash).toBeUndefined();
    expect(res.body.data.twoFactorSecret).toBeUndefined();
  });
});

describe("POST /api/v1/auth/logout", () => {
  it("clears cookies and returns loggedOut", async () => {
    await request(app).post("/api/v1/auth/register").send({ email: "logout@example.com", password: "Password1!" });
    const loginRes = await request(app).post("/api/v1/auth/login").send({ email: "logout@example.com", password: "Password1!" });
    const cookie = ((loginRes.headers["set-cookie"] as unknown as string[]) ?? []).find((c: string) => c.startsWith("refresh_token="))!;

    const res = await request(app).post("/api/v1/auth/logout").set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body.data.loggedOut).toBe(true);
  });
});

describe("POST /api/v1/auth/refresh", () => {
  it("returns 401 MISSING_TOKEN when no refresh cookie is provided", async () => {
    const res = await request(app).post("/api/v1/auth/refresh");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("MISSING_TOKEN");
  });

  it("rotates refresh token and detects token reuse on replay", async () => {
    await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "refresh@example.com", password: "Password1!" });
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "refresh@example.com", password: "Password1!" });

    const firstCookie = ((loginRes.headers["set-cookie"] as unknown as string[]) ?? []).find((c) =>
      c.startsWith("refresh_token=")
    )!;
    expect(firstCookie).toBeDefined();

    // First refresh succeeds and issues a rotated refresh_token cookie
    const refreshRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", firstCookie);
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeDefined();

    const secondCookie = ((refreshRes.headers["set-cookie"] as unknown as string[]) ?? []).find(
      (c) => c.startsWith("refresh_token=")
    )!;
    expect(secondCookie).toBeDefined();
    expect(secondCookie).not.toBe(firstCookie);

    // Replaying the old refresh token triggers TOKEN_REUSE and revokes the family
    const replayRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", firstCookie);
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.error.code).toBe("TOKEN_REUSE");

    // Subsequent use of the second token in the revoked family is also rejected
    const afterRevokeRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", secondCookie);
    expect(afterRevokeRes.status).toBe(401);
  });
});

describe("DELETE /api/v1/auth/sessions/:sessionId", () => {
  const password = "Password1!";

  /** A browser of its own: keeps its cookies between requests. */
  async function signIn(email: string, device = request.agent(app)) {
    const res = await device.post("/api/v1/auth/login").send({ email, password });
    expect(res.status).toBe(200);
    const auth = { Authorization: `Bearer ${res.body.data.accessToken}` };
    const sessions = async () =>
      (await device.get("/api/v1/auth/sessions").set(auth)).body.data as Array<{
        id: string;
        ip: string;
        isCurrent: boolean;
      }>;
    return {
      device,
      sessions,
      ownSessionId: async () => (await sessions()).find((s) => s.isCurrent)!.id,
      signOut: async (sessionId: string) =>
        (await device.delete(`/api/v1/auth/sessions/${sessionId}`).set(auth)).body.data,
      refresh: async () => (await device.post("/api/v1/auth/refresh")).status,
    };
  }

  async function register(email: string) {
    const res = await request(app).post("/api/v1/auth/register").send({ email, password });
    return res.body.data.id as string;
  }

  it("stops the signed-out device refreshing while other devices keep working", async () => {
    await register("two-devices@example.com");
    const phone = await signIn("two-devices@example.com");
    const laptop = await signIn("two-devices@example.com");

    expect(await laptop.signOut(await phone.ownSessionId())).toEqual({ revoked: true });

    expect(await phone.refresh()).toBe(401);
    expect(await laptop.refresh()).toBe(200);
  });

  it("still works on a device that has refreshed since signing in", async () => {
    await register("refreshed-device@example.com");
    const phone = await signIn("refreshed-device@example.com");
    const laptop = await signIn("refreshed-device@example.com");
    expect(await phone.refresh()).toBe(200);

    await laptop.signOut(await phone.ownSessionId());

    expect(await phone.refresh()).toBe(401);
  });

  it("does nothing to another person's device", async () => {
    await register("owner@example.com");
    await register("stranger@example.com");
    const owner = await signIn("owner@example.com");
    const stranger = await signIn("stranger@example.com");

    expect(await stranger.signOut(await owner.ownSessionId())).toEqual({ revoked: false });

    expect(await owner.refresh()).toBe(200);
  });

  it("can sign out a device from before session and token ids were the same", async () => {
    const userId = await register("older-device@example.com");
    const phone = await signIn("older-device@example.com");
    const laptop = await signIn("older-device@example.com");
    // Give the phone the separate session id that older sign-ins were stored with
    const { prisma } = await import("../../../config/db.js");
    await prisma.session.deleteMany({ where: { id: await phone.ownSessionId(), userId } });
    await prisma.session.upsert({ where: { id: "older-id" }, create: { id: "older-id", userId }, update: {} });
    phone.device.jar.setCookie("session_id=older-id; Path=/", "127.0.0.1");

    expect(await phone.refresh()).toBe(200);
    expect(await phone.sessions()).toHaveLength(2);
    await laptop.signOut(await phone.ownSessionId());

    expect(await phone.refresh()).toBe(401);
  });

  it("keeps one entry per browser when it signs in again, and retires the old sign-in", async () => {
    await register("same-browser@example.com");
    const first = await signIn("same-browser@example.com");
    const oldToken = first.device.jar.getCookie("refresh_token", {
      domain: "127.0.0.1", path: "/", secure: false, script: false,
    } as never)!.value;

    const again = await signIn("same-browser@example.com", first.device);

    expect(await again.sessions()).toHaveLength(1);
    const replay = await request(app).post("/api/v1/auth/refresh").set("Cookie", `refresh_token=${oldToken}`);
    expect(replay.status).toBe(401);
    expect(await again.refresh()).toBe(200);
  });

  it("lists the connection address, not one the caller invented", async () => {
    await register("address@example.com");
    const phone = await signIn(
      "address@example.com",
      request.agent(app).set("X-Forwarded-For", "10.9.8.7")
    );
    const [session] = await phone.sessions();
    expect(session.ip).toMatch(/127\.0\.0\.1$/);
  });
});

describe("POST /api/v1/auth/forgot-password", () => {
  it("always returns sent:true (no enumeration)", async () => {
    const res = await request(app).post("/api/v1/auth/forgot-password").send({ email: "nobody@x.com" });
    expect(res.status).toBe(200);
    expect(res.body.data.sent).toBe(true);
  });
});

describe("PATCH /api/v1/auth/me & GET /api/v1/auth/export", () => {
  it("updates profile name/locale and exports redacted account JSON", async () => {
    await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "profile@example.com", password: "Password1!" });
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "profile@example.com", password: "Password1!" });
    const token = loginRes.body.data.accessToken as string;

    const patchRes = await request(app)
      .patch("/api/v1/auth/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ firstName: "Yusuf", lastName: "Mansur", locale: "en" });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.firstName).toBe("Yusuf");
    expect(patchRes.body.data.lastName).toBe("Mansur");
    expect(patchRes.body.data.passwordHash).toBeUndefined();

    const exportRes = await request(app)
      .get("/api/v1/auth/export")
      .set("Authorization", `Bearer ${token}`);
    expect(exportRes.status).toBe(200);
    expect(exportRes.body.data.account.email).toBe("profile@example.com");
    expect(exportRes.body.data.account.passwordHash).toBeUndefined();
    expect(exportRes.body.data.account.twoFactorSecret).toBeUndefined();
    expect(Array.isArray(exportRes.body.data.mosqueMemberships)).toBe(true);

    const sessionsRes = await request(app)
      .get("/api/v1/auth/sessions")
      .set("Authorization", `Bearer ${token}`);
    expect(sessionsRes.status).toBe(200);
    expect(sessionsRes.body.data.length).toBeGreaterThan(0);

    const targetSessionId = sessionsRes.body.data[0].id as string;
    const revokeRes = await request(app)
      .delete(`/api/v1/auth/sessions/${targetSessionId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.data.revoked).toBe(true);
  });
});

describe("Super Admin Users RBAC, GDPR Delete & OpenAPI 3.1 Spec", () => {
  it("serves OpenAPI 3.1.0 specification at GET /api/v1/openapi.json", async () => {
    const res = await request(app).get("/api/v1/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe("3.1.0");
    expect(res.body.paths).toHaveProperty("/auth/users");
    expect(res.body.paths).toHaveProperty("/mosques/{mosqueId}/widget");
  });

  it("allows SUPER_ADMIN to list users and update roles while blocking self-demotion and non-admins", async () => {
    const regRes = await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "member-rbac@example.com", password: "Password1!" });
    const memberId = regRes.body.data.id as string;

    const publicToken = signAccessToken({
      sub: memberId,
      email: "member-rbac@example.com",
      role: "PUBLIC",
    });
    const forbiddenRes = await request(app)
      .get("/api/v1/auth/users")
      .set("Authorization", `Bearer ${publicToken}`);
    expect(forbiddenRes.status).toBe(403);

    const superToken = signAccessToken({
      sub: "super_admin_1",
      email: "root@mawaqit.local",
      role: "SUPER_ADMIN",
    });
    const listRes = await request(app)
      .get("/api/v1/auth/users")
      .set("Authorization", `Bearer ${superToken}`);
    expect(listRes.status).toBe(200);
    expect(Array.isArray(listRes.body.data)).toBe(true);

    const promoteRes = await request(app)
      .patch(`/api/v1/auth/users/${memberId}/role`)
      .set("Authorization", `Bearer ${superToken}`)
      .send({ role: "MOSQUE_ADMIN" });
    expect(promoteRes.status).toBe(200);
    expect(promoteRes.body.data.role).toBe("MOSQUE_ADMIN");

    const selfDemoteRes = await request(app)
      .patch("/api/v1/auth/users/super_admin_1/role")
      .set("Authorization", `Bearer ${superToken}`)
      .send({ role: "STAFF" });
    expect(selfDemoteRes.status).toBe(400);
    expect(selfDemoteRes.body.error.code).toBe("CANNOT_DEMOTE_SELF");
  });

  it("supports password-verified GDPR account deletion at DELETE /api/v1/auth/me", async () => {
    await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "gdpr-delete@example.com", password: "Password1!" });
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "gdpr-delete@example.com", password: "Password1!" });
    const token = loginRes.body.data.accessToken as string;

    const wrongPwRes = await request(app)
      .delete("/api/v1/auth/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ password: "WrongPassword!" });
    expect(wrongPwRes.status).toBe(401);

    const delRes = await request(app)
      .delete("/api/v1/auth/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ password: "Password1!" });
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.deleted).toBe(true);
  });
});
