import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../../../app.js";
import { signAccessToken } from "../../../lib/jwt.js";
import { sendMail } from "../../../lib/email.js";

// ─── A small in-memory database that understands the filters the API uses ─────

type Row = Record<string, any>;
const db = vi.hoisted(() => ({
  users: [] as Record<string, any>[],
  mosques: [] as Record<string, any>[],
  subscriptions: [] as Record<string, any>[],
  links: [] as Record<string, any>[],
  notifications: [] as Record<string, any>[],
  favorites: [] as Record<string, any>[],
  seq: 0,
}));

vi.mock("../../../config/db.js", () => {
  const nextId = (p: string) => `${p}_${++db.seq}`;
  const expand = (m: Row): Row => ({
    ...m,
    config: {},
    subscription: db.subscriptions.find((s) => s.mosqueId === m.id) ?? null,
    users: db.links
      .filter((l) => l.mosqueId === m.id)
      .map((l) => ({ ...l, user: db.users.find((u) => u.id === l.userId) })),
  });
  const expandLink = (l: Row): Row => ({
    ...l,
    user: db.users.find((u) => u.id === l.userId),
    mosque: expand(db.mosques.find((m) => m.id === l.mosqueId)!),
  });
  const one = (value: any, cond: any): boolean => {
    if (cond === undefined) return true;
    if (cond === null || typeof cond !== "object" || cond instanceof Date) return value === cond;
    if ("is" in cond) return cond.is === null ? value === null : value !== null && matches(value, cond.is);
    if ("some" in cond) return (value as Row[]).some((v) => matches(v, cond.some));
    if ("in" in cond) return cond.in.includes(value);
    if ("notIn" in cond) return !cond.notIn.includes(value);
    if ("startsWith" in cond) return String(value).startsWith(cond.startsWith);
    if ("contains" in cond) return String(value).toLowerCase().includes(cond.contains.toLowerCase());
    if ("equals" in cond) return String(value).toLowerCase() === String(cond.equals).toLowerCase();
    return value !== null && value !== undefined && matches(value, cond);
  };
  const matches = (row: Row, where: Row = {}): boolean =>
    Object.entries(where).every(([k, c]) => {
      if (k === "AND") return [c].flat().every((w: Row) => matches(row, w));
      if (k === "OR") return c.some((w: Row) => matches(row, w));
      if (k === "NOT") return !matches(row, c);
      return one(row[k], c);
    });
  const linkKey = ({ userId_mosqueId: k }: any) => (l: Row) => l.userId === k.userId && l.mosqueId === k.mosqueId;

  return {
    prisma: {
      $transaction: (args: Promise<unknown>[]) => Promise.all(args),
      user: {
        findUnique: async ({ where }: any) => db.users.find((u) => matches(u, where)) ?? null,
        findMany: async ({ where }: any = {}) => db.users.filter((u) => matches(u, where)),
        update: async ({ where, data }: any) => Object.assign(db.users.find((u) => matches(u, where))!, data),
        updateMany: async ({ where, data }: any) => {
          const hit = db.users.filter((u) => matches(u, where));
          hit.forEach((u) => Object.assign(u, data));
          return { count: hit.length };
        },
      },
      mosque: {
        findUnique: async ({ where }: any) => {
          const m = db.mosques.find((x) => matches(x, where));
          return m ? expand(m) : null;
        },
        findFirst: async ({ where }: any) => db.mosques.map(expand).find((m) => matches(m, where)) ?? null,
        findMany: async ({ where }: any = {}) => db.mosques.map(expand).filter((m) => matches(m, where)),
        count: async ({ where }: any = {}) => db.mosques.map(expand).filter((m) => matches(m, where)).length,
        create: async ({ data }: any) => {
          const { subscription, config, ...own } = data;
          const row = { id: nextId("mosque"), createdAt: new Date(), updatedAt: new Date(), ...own };
          db.mosques.push(row);
          if (subscription) db.subscriptions.push({ mosqueId: row.id, ...subscription.create });
          return expand(row);
        },
        update: async ({ where, data }: any) => {
          const { subscription, ...own } = data;
          const row = db.mosques.find((x) => matches(x, where))!;
          Object.assign(row, own);
          if (subscription) {
            Object.assign(db.subscriptions.find((s) => s.mosqueId === row.id)!, subscription.update);
          }
          return expand(row);
        },
      },
      mosqueConfig: { findUnique: async () => ({}), upsert: async () => ({}) },
      mosqueUser: {
        findUnique: async ({ where }: any) => db.links.find(linkKey(where)) ?? null,
        findFirst: async ({ where }: any) => db.links.map(expandLink).find((l) => matches(l, where)) ?? null,
        findMany: async ({ where }: any = {}) => db.links.map(expandLink).filter((l) => matches(l, where)),
        count: async ({ where }: any = {}) => db.links.map(expandLink).filter((l) => matches(l, where)).length,
        upsert: async ({ where, create, update }: any) => {
          const hit = db.links.find(linkKey(where));
          if (hit) return Object.assign(hit, update);
          db.links.push(create);
          return create;
        },
        delete: async ({ where }: any) => {
          db.links = db.links.filter((l) => !linkKey(where)(l));
        },
      },
      mosqueImage: { findMany: async () => [] },
      announcement: { findMany: async () => [] },
      flashMessage: { findMany: async () => [] },
      event: { findMany: async () => [] },
      prayerSchedule: { findMany: async () => [], findUnique: async () => null },
      favorite: {
        findMany: async ({ where }: any = {}) => db.favorites.filter((f) => matches(f, where)),
        upsert: async ({ create }: any) => (db.favorites.push(create), create),
      },
      notification: {
        create: async ({ data }: any) => (db.notifications.push(data), data),
        createMany: async ({ data }: any) => (db.notifications.push(...data), { count: data.length }),
      },
      auditLog: { create: async () => ({}) },
    },
  };
});

vi.mock("../../../lib/email.js", () => ({
  sendMail: vi.fn().mockResolvedValue(undefined),
  emailVerifyHtml: () => "",
  passwordResetHtml: () => "",
  noticeHtml: (lines: string[], link: { href: string; label: string }) => [...lines, link.href].join("\n"),
}));

// ─── People ───────────────────────────────────────────────────────────────────

const PEOPLE = {
  boss: { id: "u_boss", email: "boss@site.org", role: "SUPER_ADMIN" },
  newcomer: { id: "u_new", email: "new@mosque.org", role: "PUBLIC" },
  stranger: { id: "u_stranger", email: "stranger@x.org", role: "PUBLIC" },
  established: { id: "u_old", email: "old@mosque.org", role: "MOSQUE_ADMIN" },
};
type Person = keyof typeof PEOPLE;

/** Sign in as someone, with the role the database holds for them right now. */
const as = (who: Person) => {
  const u = db.users.find((x) => x.id === PEOPLE[who].id)!;
  return `Bearer ${signAccessToken({ sub: u.id, email: u.email, role: u.role })}`;
};

const app = createApp();
const url = (path = "") => `/api/v1/mosques${path}`;
const details = {
  name: "Masjid An-Noor",
  address: "12 Lake Road",
  city: "Kandy",
  zipcode: "20000",
  countryCode: "LK",
  latitude: 7.29,
  longitude: 80.63,
  timezone: "Asia/Colombo",
};
const add = (who: Person, extra: Row = {}) =>
  request(app).post(url()).set("Authorization", as(who)).send({ ...details, ...extra });
const names = (body: any) => body.data.map((m: Row) => m.name);
const noticesFor = (who: Person) => db.notifications.filter((n) => n.userId === PEOPLE[who].id);

beforeEach(() => {
  db.seq = 0;
  db.users = Object.values(PEOPLE).map((p) => ({ ...p, status: "active", emailVerified: false }));
  db.mosques = [
    { id: "m_open", slug: "old-mosque", name: "Old Mosque", city: "Galle", countryCode: "LK", status: "ONLINE", latitude: 6, longitude: 80, timezone: "Asia/Colombo" },
  ];
  db.subscriptions = [{ mosqueId: "m_open", plan: "free", status: "active" }];
  db.links = [{ userId: "u_old", mosqueId: "m_open", role: "MOSQUE_ADMIN" }];
  db.notifications = [];
  db.favorites = [];
  vi.mocked(sendMail).mockClear();
});

describe("a new account adding a mosque", () => {
  it("can add one, which then waits for approval and is offline", async () => {
    const res = await add("newcomer", { status: "ONLINE" });
    expect(res.status).toBe(201);
    expect(res.body.data.approval).toBe("pending");
    expect(res.body.data.status).toBe("OFFLINE");
  });

  it("becomes the admin of that mosque so it can be set up while waiting", async () => {
    const { body } = await add("newcomer");
    expect(db.users.find((u) => u.id === "u_new")!.role).toBe("MOSQUE_ADMIN");
    expect(db.links).toContainEqual(expect.objectContaining({ userId: "u_new", mosqueId: body.data.id, role: "MOSQUE_ADMIN" }));
  });

  it("tells the site administrators", async () => {
    const { body } = await add("newcomer");
    expect(noticesFor("boss")).toHaveLength(1);
    expect(noticesFor("boss")[0].payload.link).toBe(`/dashboard/mosques/${body.data.id}`);
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: "boss@site.org" }));
  });

  it("can have at most three waiting", async () => {
    for (let i = 0; i < 3; i++) expect((await add("newcomer")).status).toBe(201);
    const fourth = await add("newcomer");
    expect(fourth.status).toBe(409);
    expect(fourth.body.error.code).toBe("TOO_MANY_WAITING");
  });
});

describe("people you already trust", () => {
  it("a site administrator's mosque needs no approval", async () => {
    const res = await add("boss", { status: "ONLINE" });
    expect(res.body.data).toMatchObject({ approval: "approved", status: "ONLINE" });
    expect(db.notifications).toHaveLength(0);
  });

  it("someone who already runs an approved mosque needs no approval", async () => {
    const res = await add("established", { status: "ONLINE" });
    expect(res.body.data).toMatchObject({ approval: "approved", status: "ONLINE" });
  });
});

describe("a mosque that is waiting", () => {
  let id: string;
  let slug: string;
  beforeEach(async () => {
    const { body } = await add("newcomer");
    ({ id, slug } = body.data);
  });

  it("is not in the public list or the nearby list", async () => {
    expect(names((await request(app).get(url())).body)).toEqual(["Old Mosque"]);
    expect(names((await request(app).get(url("?status=OFFLINE"))).body)).toEqual([]);
    expect(names((await request(app).get(url("/nearby?lat=7.29&lng=80.63&radiusKm=500"))).body)).toEqual(["Old Mosque"]);
  });

  it.each([
    "",
    "/images",
    "/widget",
    "/stream",
    "/announcements",
    "/flash-messages",
    "/events",
    "/prayer-times/today",
    "/prayer-times/years",
    "/prayer-times/2026/12",
  ])("looks as if it does not exist to visitors: %s", async (path) => {
    for (const key of [id, slug]) {
      const res = await request(app).get(url(`/${key}${path}`));
      expect(res.status).toBe(404);
      expect(res.body.error.message).toBe("Mosque not found");
    }
  });

  it("is hidden from other signed-in people too", async () => {
    const res = await request(app).get(url(`/${id}`)).set("Authorization", as("stranger"));
    expect(res.status).toBe(404);
  });

  it("can be opened by its own team and by site administrators", async () => {
    for (const who of ["newcomer", "boss"] as const) {
      const res = await request(app).get(url(`/${id}`)).set("Authorization", as(who));
      expect(res.status).toBe(200);
      expect(res.body.data.approval).toBe("pending");
    }
  });

  it("asks for a fresh sign-in, not 'not found', when its admin's token has expired", async () => {
    const res = await request(app).get(url(`/${id}`)).set("Authorization", "Bearer expired");
    expect(res.status).toBe(401);
  });

  it("cannot be followed", async () => {
    const auth = as("stranger");
    const fav = await request(app).post("/api/v1/favorites").set("Authorization", auth).send({ mosqueId: id });
    expect(fav.status).toBe(404);
    expect((await request(app).post(url(`/${id}/subscribe`)).set("Authorization", auth)).status).toBe(404);
  });

  it("cannot be put online by its admin", async () => {
    const res = await request(app).patch(url(`/${id}`)).set("Authorization", as("newcomer")).send({ status: "ONLINE" });
    expect(res.status).toBe(409);
    expect(db.mosques.find((m) => m.id === id)!.status).toBe("OFFLINE");
  });

  it("can still have its details corrected", async () => {
    const res = await request(app)
      .patch(url(`/${id}`))
      .set("Authorization", as("newcomer"))
      .send({ address: "14 Lake Road", status: "OFFLINE" });
    expect(res.status).toBe(200);
  });

  it("cannot store uploaded files yet", async () => {
    const res = await request(app)
      .post(url(`/${id}/media/upload`))
      .set("Authorization", as("newcomer"))
      .set("Content-Type", "image/png")
      .send(Buffer.from("not really a picture"));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("AWAITING_APPROVAL");
  });
});

describe("the list of your own mosques", () => {
  it("has only yours, with the ones still waiting", async () => {
    await add("newcomer");
    const res = await request(app).get(url("?mine=true")).set("Authorization", as("newcomer"));
    expect(res.body.data.map((m: Row) => [m.name, m.approval])).toEqual([["Masjid An-Noor", "pending"]]);
  });

  it("has every mosque for a site administrator", async () => {
    await add("newcomer");
    const res = await request(app).get(url("?mine=true")).set("Authorization", as("boss"));
    expect(names(res.body).sort()).toEqual(["Masjid An-Noor", "Old Mosque"]);
  });

  it("needs a sign-in", async () => {
    expect((await request(app).get(url("?mine=true"))).status).toBe(401);
  });
});

describe("deciding on a mosque", () => {
  let id: string;
  beforeEach(async () => {
    id = (await add("newcomer")).body.data.id;
    db.notifications = [];
    vi.mocked(sendMail).mockClear();
  });
  const decide = (who: Person, what: "approve" | "decline", body: Row = {}) =>
    request(app).post(url(`/${id}/${what}`)).set("Authorization", as(who)).send(body);

  it("shows the site administrator what is waiting and who asked", async () => {
    const res = await request(app).get(url("/approvals")).set("Authorization", as("boss"));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({
      name: "Masjid An-Noor",
      requestedBy: { email: "new@mosque.org", emailVerified: false },
    });
  });

  it("is only for site administrators", async () => {
    expect((await decide("newcomer", "approve")).status).toBe(403);
    expect((await decide("newcomer", "decline", { reason: "No" })).status).toBe(403);
    expect((await request(app).get(url("/approvals")).set("Authorization", as("newcomer"))).status).toBe(403);
  });

  it("approving puts it online for everyone and tells its admin", async () => {
    const res = await decide("boss", "approve");
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ approval: "approved", status: "ONLINE" });
    expect(names((await request(app).get(url())).body)).toContain("Masjid An-Noor");
    expect((await request(app).get(url(`/${id}`))).status).toBe(200);
    expect(noticesFor("newcomer")[0].type).toBe("MOSQUE_APPROVED");
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: "new@mosque.org" }));
  });

  it("declining keeps it hidden and passes on the reason", async () => {
    const res = await decide("boss", "decline", { reason: "The address is not complete." });
    expect(res.status).toBe(200);
    expect(res.body.data.approval).toBe("declined");
    expect((await request(app).get(url(`/${id}`))).status).toBe(404);
    expect(noticesFor("newcomer")[0].payload.message).toContain("The address is not complete.");
  });

  it("declining needs a reason", async () => {
    expect((await decide("boss", "decline")).status).toBe(400);
  });

  it("a declined mosque can be sent for approval again by its admin", async () => {
    await decide("boss", "decline", { reason: "The address is not complete." });
    db.notifications = [];
    const res = await request(app).post(url(`/${id}/request-approval`)).set("Authorization", as("newcomer"));
    expect(res.status).toBe(200);
    expect(res.body.data.approval).toBe("pending");
    expect(noticesFor("boss")).toHaveLength(1);
  });

  it("asking again while it is already waiting does not tell the administrators twice", async () => {
    await request(app).post(url(`/${id}/request-approval`)).set("Authorization", as("newcomer"));
    expect(noticesFor("boss")).toHaveLength(0);
  });

  it("an approved mosque cannot be declined", async () => {
    await decide("boss", "approve");
    expect((await decide("boss", "decline", { reason: "Changed my mind" })).status).toBe(409);
  });
});

describe("page addresses", () => {
  it("adds the city when another mosque has the same name", async () => {
    const slugs = [];
    for (let i = 0; i < 3; i++) slugs.push((await add("boss")).body.data.slug);
    expect(slugs).toEqual(["masjid-an-noor", "masjid-an-noor-kandy", "masjid-an-noor-kandy-2"]);
  });

  it("keeps accented letters readable and copes with Arabic names", async () => {
    expect((await add("boss", { name: "Grande Mosquée" })).body.data.slug).toBe("grande-mosquee");
    expect((await add("boss", { name: "مسجد النور" })).body.data.slug).toBe("kandy");
  });

  it("refuses a chosen address that is taken or that the site itself uses", async () => {
    expect((await add("boss", { slug: "old-mosque" })).status).toBe(409);
    expect((await add("boss", { slug: "nearby" })).status).toBe(400);
    expect((await add("boss", { name: "Nearby" })).body.data.slug).toBe("nearby-kandy");
  });
});

describe("limits on what a mosque admin can do", () => {
  it("being an admin of one mosque gives no power over staff at another", async () => {
    await add("newcomer"); // now a mosque admin, of their own mosque
    db.links.push({ userId: "u_new", mosqueId: "m_open", role: "STAFF" });
    const auth = as("newcomer");
    const users = url("/m_open/users");
    expect((await request(app).get(users).set("Authorization", auth)).status).toBe(403);
    expect((await request(app).post(users).set("Authorization", auth).send({ email: "stranger@x.org", role: "STAFF" })).status).toBe(403);
    expect((await request(app).patch(`${users}/u_new`).set("Authorization", auth).send({ role: "MOSQUE_ADMIN" })).status).toBe(403);
    expect((await request(app).delete(`${users}/u_old`).set("Authorization", auth)).status).toBe(403);
  });

  it("only takes web links", async () => {
    expect((await add("newcomer", { website: "javascript:alert(1)" })).status).toBe(400);
    expect((await add("newcomer", { paymentUrl: "javascript:alert(1)" })).status).toBe(400);
    expect((await add("newcomer", { website: "https://an-noor.org" })).status).toBe(201);
  });
});
