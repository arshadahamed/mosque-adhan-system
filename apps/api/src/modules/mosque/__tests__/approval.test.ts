import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../../../app.js";
import { signAccessToken } from "../../../lib/jwt.js";
import { sendMail } from "../../../lib/email.js";
import { addClient, removeClient } from "../sse.js";

// ─── A small in-memory database that understands the filters the API uses ─────

type Row = Record<string, any>;
const db = vi.hoisted(() => ({
  users: [] as Record<string, any>[],
  mosques: [] as Record<string, any>[],
  subscriptions: [] as Record<string, any>[],
  links: [] as Record<string, any>[],
  notifications: [] as Record<string, any>[],
  favorites: [] as Record<string, any>[],
  schedules: [] as Record<string, any>[],
  images: [] as Record<string, any>[],
  audit: [] as Record<string, any>[],
  /** How long a count or a picture takes to answer, so that requests sent together really overlap. */
  countMs: 0,
  /** Rows changed by a transaction that has not finished: others wait for them, as in PostgreSQL. */
  locks: new Map<string, Promise<void>>(),
  seq: 0,
}));

vi.mock("../../../config/db.js", () => {
  const nextId = (p: string) => `${p}_${++db.seq}`;
  const expand = (m: Row): Row => ({
    ...m,
    config: {},
    subscription: db.subscriptions.find((s) => s.mosqueId === m.id) ?? null,
    images: db.images.filter((i) => i.mosqueId === m.id),
    schedules: [],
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
  const slowly = async <T>(answer: T): Promise<T> => {
    if (db.countMs) await new Promise((done) => setTimeout(done, db.countMs));
    return answer;
  };
  const linkKey = ({ userId_mosqueId: k }: any) => (l: Row) => l.userId === k.userId && l.mosqueId === k.mosqueId;

  const scheduleWrites = {
    deleteMany: async ({ where }: any) => {
      db.schedules = db.schedules.filter((s) => !matches(s, where));
    },
    create: async ({ data: { days, ...own } }: any) => {
      const row = { id: nextId("schedule"), ...own, days: days.createMany.data };
      db.schedules.push(row);
      return row;
    },
  };

  /** Runs `work` with a client whose changes to a mosque keep other transactions waiting until it ends. */
  const transact = async (work: (tx: Row) => Promise<unknown>) => {
    const mine: (() => void)[] = [];
    const update = async (args: any) => {
      const { id } = args.where;
      const before = db.locks.get(id);
      db.locks.set(id, new Promise((free) => mine.push(free)));
      await before;
      return prisma.mosque.update(args);
    };
    try {
      return await work({ ...prisma, mosque: { ...prisma.mosque, update } });
    } finally {
      mine.forEach((free) => free());
    }
  };

  const prisma: Row = {
    $transaction: (work: Promise<unknown>[] | ((tx: Row) => Promise<unknown>)) =>
      typeof work === "function" ? transact(work) : Promise.all(work),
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
      delete: async ({ where }: any) => {
        const row = db.mosques.find((x) => matches(x, where))!;
        db.mosques = db.mosques.filter((m) => m !== row);
        db.links = db.links.filter((l) => l.mosqueId !== row.id);
        db.subscriptions = db.subscriptions.filter((s) => s.mosqueId !== row.id);
        return row;
      },
    },
    mosqueConfig: { findUnique: async () => ({}), upsert: async () => ({}) },
    mosqueUser: {
      findUnique: async ({ where }: any) => db.links.find(linkKey(where)) ?? null,
      findFirst: async ({ where }: any) => db.links.map(expandLink).find((l) => matches(l, where)) ?? null,
      findMany: async ({ where }: any = {}) => db.links.map(expandLink).filter((l) => matches(l, where)),
      count: async ({ where }: any = {}) => slowly(db.links.map(expandLink).filter((l) => matches(l, where)).length),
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
    mosqueImage: {
      findMany: async ({ where }: any = {}) => slowly(db.images.filter((i) => matches(i, where))),
      findFirst: async ({ where }: any) => slowly(db.images.find((i) => matches(i, where)) ?? null),
      findUnique: async ({ where }: any) => db.images.find((i) => matches(i, where)) ?? null,
      count: async ({ where }: any = {}) => db.images.filter((i) => matches(i, where)).length,
      create: async ({ data }: any) => {
        const row = { id: nextId("image"), ...data };
        db.images.push(row);
        return slowly(row);
      },
      update: async ({ where, data }: any) => Object.assign(db.images.find((i) => matches(i, where))!, data),
      delete: async ({ where }: any) => {
        db.images = db.images.filter((i) => !matches(i, where));
      },
      deleteMany: async ({ where }: any) => {
        db.images = db.images.filter((i) => !matches(i, where));
      },
    },
    announcement: { findMany: async () => [], count: async () => 0 },
    flashMessage: { findMany: async () => [], count: async () => 0 },
    event: { findMany: async () => [], count: async () => 0 },
    prayerSchedule: {
      ...scheduleWrites,
      count: async () => 0,
      findMany: async () => [],
      findUnique: async ({ where: { mosqueId_year: k } }: any) =>
        db.schedules.find((s) => s.mosqueId === k.mosqueId && s.year === k.year) ?? null,
    },
    favorite: {
      findMany: async ({ where }: any = {}) => db.favorites.filter((f) => matches(f, where)),
      upsert: async ({ create }: any) => (db.favorites.push(create), create),
    },
    notification: {
      create: async ({ data }: any) => (db.notifications.push(data), data),
      createMany: async ({ data }: any) => (db.notifications.push(...data), { count: data.length }),
    },
    auditLog: {
      create: async ({ data }: any) => (db.audit.push(data), data),
      findMany: async () => [],
    },
  };
  return { prisma };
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
const PHOTOS = ["outside", "inside", "screen"] as const;
/** The first bytes of every JPEG, then something to tell one from another. */
const jpeg = (text = "") => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(text)]);
const photoUrl = (id: string, kind = "") => url(`/${id}/approval-photos${kind && `/${kind}`}`);
const sendPhoto = (who: Person, id: string, kind: string, photo = jpeg(kind), type = "image/jpeg") =>
  request(app).put(photoUrl(id, kind)).set("Authorization", as(who)).set("Content-Type", type).send(photo);
const sendAllPhotos = async (who: Person, id: string) => {
  for (const kind of PHOTOS) expect((await sendPhoto(who, id, kind)).status).toBe(200);
};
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
  db.schedules = [];
  db.images = [];
  db.audit = [];
  db.locks.clear();
  db.countMs = 0;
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

  it("does not trouble the site administrators before its photos are there", async () => {
    await add("newcomer");
    expect(noticesFor("boss")).toHaveLength(0);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("can have at most three waiting", async () => {
    for (let i = 0; i < 3; i++) expect((await add("newcomer")).status).toBe(201);
    const fourth = await add("newcomer");
    expect(fourth.status).toBe(409);
    expect(fourth.body.error.code).toBe("TOO_MANY_WAITING");
  });
});

describe("who needs photos and approval", () => {
  it("not a site administrator", async () => {
    const res = await add("boss", { status: "ONLINE" });
    expect(res.body.data).toMatchObject({ approval: "approved", status: "ONLINE" });
    expect(db.notifications).toHaveLength(0);
  });

  it("everybody else, also someone who already runs an approved mosque", async () => {
    const res = await add("established", { status: "ONLINE" });
    expect(res.body.data).toMatchObject({ approval: "pending", status: "OFFLINE" });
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

describe("the photos of a new mosque", () => {
  let id: string;
  beforeEach(async () => {
    id = (await add("newcomer")).body.data.id;
  });
  const get = (who: Person, kind = "", mosqueId = id) =>
    request(app).get(photoUrl(mosqueId, kind)).set("Authorization", as(who));
  const approve = () => request(app).post(url(`/${id}/approve`)).set("Authorization", as("boss"));

  it("shows its team which ones are still missing", async () => {
    expect((await get("newcomer")).body.data).toEqual({ outside: null, inside: null, screen: null });
    const sent = await sendPhoto("newcomer", id, "inside");
    expect(sent.status).toBe(200);
    expect(sent.body.data).toEqual({ outside: null, inside: expect.any(String), screen: null });
    expect((await get("newcomer")).body.data).toEqual(sent.body.data);
  });

  it("can be opened by its team and by site administrators", async () => {
    await sendPhoto("newcomer", id, "outside", jpeg("the front gate"));
    for (const who of ["newcomer", "boss"] as const) {
      const res = await get(who, "outside");
      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toBe("image/jpeg");
      expect(res.headers["cache-control"]).toBe("private, no-store");
      expect(res.body).toEqual(jpeg("the front gate"));
    }
    expect((await get("newcomer", "screen")).status).toBe(404);
  });

  it("are for nobody else, before and after the approval", async () => {
    await sendAllPhotos("newcomer", id);
    const statuses = async () => {
      const found: number[] = [];
      for (const kind of ["", "outside"]) {
        found.push((await request(app).get(photoUrl(id, kind))).status);
        for (const who of ["stranger", "established"] as const) found.push((await get(who, kind)).status);
      }
      return found;
    };
    expect(await statuses()).toEqual([404, 404, 404, 404, 404, 404]);
    expect((await sendPhoto("established", id, "outside")).status).toBe(404);
    expect((await approve()).status).toBe(200);
    expect(await statuses()).toEqual([401, 403, 403, 401, 403, 403]);
  });

  it("are replaced by sending another one", async () => {
    const first = (await sendPhoto("newcomer", id, "screen", jpeg("blurred"))).body.data.screen;
    const second = (await sendPhoto("newcomer", id, "screen", jpeg("sharp"))).body.data.screen;
    expect(second).not.toBe(first);
    expect((await get("boss", "screen")).body).toEqual(jpeg("sharp"));
    expect(db.images).toHaveLength(1);
  });

  it.each([
    ["another kind of picture", Buffer.from("\x89PNG picture"), "image/png"],
    ["a file that only says it is a photo", Buffer.from("<script>alert(1)</script>"), "image/jpeg"],
    ["nothing", Buffer.alloc(0), "image/jpeg"],
  ])("must be photos, not %s", async (_what, file, type) => {
    const res = await sendPhoto("newcomer", id, "outside", file, type);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("NOT_A_PHOTO");
    expect(db.images).toHaveLength(0);
  });

  it("must not be larger than the site sends them", async () => {
    const res = await sendPhoto("newcomer", id, "outside", jpeg("x".repeat(700_000)));
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("FILE_TOO_LARGE");
    expect(db.images).toHaveLength(0);
  });

  it("have three places and no other", async () => {
    expect((await sendPhoto("newcomer", id, "roof")).status).toBe(404);
    expect((await get("newcomer", "roof")).status).toBe(404);
  });

  it("can be added by a site administrator, for example when they came by phone", async () => {
    await sendAllPhotos("boss", id);
    expect(Object.values((await get("newcomer")).body.data)).not.toContain(null);
  });

  it("cannot be changed any more once the mosque is approved", async () => {
    await sendAllPhotos("newcomer", id);
    await approve();
    const res = await sendPhoto("newcomer", id, "outside");
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("ALREADY_APPROVED");
    expect((await get("boss", "outside")).status).toBe(200);
  });

  it("stay out of the mosque's own pictures", async () => {
    await sendAllPhotos("newcomer", id);
    await approve();
    const picture = { url: "/images/hall.jpg", kind: "interior" };
    await request(app).post(url(`/${id}/images`)).set("Authorization", as("newcomer")).send(picture);
    const shown = (await request(app).get(url(`/${id}/images`))).body.data;
    expect(shown).toEqual([expect.objectContaining(picture)]);

    const photo = `/${id}/images/${(await get("newcomer")).body.data.outside}`;
    expect((await request(app).patch(url(photo)).set("Authorization", as("newcomer")).send({ kind: "gallery" })).status).toBe(404);
    expect((await request(app).delete(url(photo)).set("Authorization", as("newcomer"))).status).toBe(404);

    const { body } = await request(app).get(url("/stats/overview")).set("Authorization", as("boss"));
    expect(body.data.totalImages).toBe(1);
  });

  it("are noted in the activity log, without the picture itself", async () => {
    await sendPhoto("newcomer", id, "outside", jpeg("x".repeat(50_000)));
    await vi.waitFor(() => expect(db.audit).toContainEqual(expect.objectContaining({ action: "mosque.photo", entityId: id })));
    const entry = db.audit.find((a) => a.action === "mosque.photo")!;
    expect(entry.metadata.params.kind).toBe("outside");
    expect(JSON.stringify(entry).length).toBeLessThan(1000);
  });

  it("tell the site administrators once, when the last one arrives", async () => {
    await sendPhoto("newcomer", id, "screen");
    await sendPhoto("newcomer", id, "outside");
    expect(noticesFor("boss")).toHaveLength(0);
    await sendPhoto("newcomer", id, "inside");
    expect(noticesFor("boss")).toHaveLength(1);
    expect(noticesFor("boss")[0]).toMatchObject({ type: "MOSQUE_WAITING", payload: { link: `/dashboard/mosques/${id}` } });
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: "boss@site.org" }));
    await sendPhoto("newcomer", id, "inside", jpeg("a better one"));
    expect(noticesFor("boss")).toHaveLength(1);
  });

  it("tell them once even when all three are sent together", async () => {
    db.countMs = 20;
    const results = await Promise.all(PHOTOS.map((kind) => sendPhoto("newcomer", id, kind)));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(db.images).toHaveLength(3);
    expect(noticesFor("boss")).toHaveLength(1);
  });
});

describe("deciding on a mosque without all three photos", () => {
  let id: string;
  beforeEach(async () => {
    id = (await add("newcomer")).body.data.id;
    await sendPhoto("newcomer", id, "outside");
  });
  const send = (who: Person, path: string, body: Row = {}) =>
    request(app).post(url(`/${id}/${path}`)).set("Authorization", as(who)).send(body);
  const approvalNow = async () =>
    (await request(app).get(url(`/${id}`)).set("Authorization", as("newcomer"))).body.data.approval;

  it("it cannot be approved, and the answer says what is missing", async () => {
    const res = await send("boss", "approve");
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("PHOTOS_MISSING");
    expect(res.body.error.message).toBe("Photos are still missing: inside, where the display is; the TV with this app on it.");
    expect(await approvalNow()).toBe("pending");
  });

  it("it can be declined, and is only sent again with its photos", async () => {
    expect((await send("boss", "decline", { reason: "This is not a mosque." })).status).toBe(200);
    const again = await send("newcomer", "request-approval");
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("PHOTOS_MISSING");
    expect(await approvalNow()).toBe("declined");

    db.notifications = [];
    await sendPhoto("newcomer", id, "inside");
    await sendPhoto("newcomer", id, "screen");
    expect(noticesFor("boss")).toHaveLength(0); // they are told when it is sent again
    expect((await send("newcomer", "request-approval")).body.data.approval).toBe("pending");
    expect(noticesFor("boss")).toHaveLength(1);
  });

  it("it is listed after the ones that are ready", async () => {
    const ready = (await add("stranger", { name: "Masjid Al-Huda" })).body.data.id;
    await sendAllPhotos("stranger", ready);
    const { body } = await request(app).get(url("/approvals")).set("Authorization", as("boss"));
    expect(names(body)).toEqual(["Masjid Al-Huda", "Masjid An-Noor"]);
    expect(Object.values(body.data[0].photos)).toEqual([expect.any(String), expect.any(String), expect.any(String)]);
    expect(body.data[1].photos).toEqual({ outside: expect.any(String), inside: null, screen: null });
    expect(JSON.stringify(body)).not.toContain("base64");
  });
});

describe("setting up the TV while a mosque waits", () => {
  let id: string;
  let slug: string;
  let code: string;
  beforeEach(async () => {
    ({ id, slug } = (await add("newcomer")).body.data);
    code = (await request(app).get(url(`/${id}`)).set("Authorization", as("newcomer"))).body.data.setupCode;
  });
  const onTv = (path = "", codes = code, key = id) =>
    request(app).get(url(`/${key}${path}`)).set("Cookie", `mosque_setup=${codes}`);
  const decide = (what: string, body: Row = {}) =>
    request(app).post(url(`/${id}/${what}`)).set("Authorization", as("boss")).send(body);

  it("gives its team eight digits, easy to type with a remote control", () => {
    expect(code).toMatch(/^\d{8}$/);
  });

  it("opens the page address that is typed on the TV", async () => {
    const res = await onTv("", code, slug);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id, approval: "pending" });
  });

  it.each(["/widget", "/images", "/announcements", "/flash-messages", "/events", "/prayer-times/years"])(
    "opens what a screen reads: %s",
    async (path) => expect((await onTv(path)).status).toBe(200)
  );

  it("does not hand the code to anyone else", async () => {
    expect((await onTv()).body.data).not.toHaveProperty("setupCode");
    await sendAllPhotos("newcomer", id);
    await decide("approve");
    const approved = await request(app).get(url(`/${id}`)).set("Authorization", as("newcomer"));
    expect(approved.body.data).not.toHaveProperty("setupCode");
  });

  it("stays shut for a wrong code and for the code of another mosque", async () => {
    const other = (await add("newcomer")).body.data.id;
    const shut = ["", "00000000", `${code}0`, code.slice(1)];
    for (const codes of shut) expect((await onTv("", codes)).status).toBe(404);
    expect((await onTv("", code, other)).status).toBe(404);
  });

  it("finds the right code on a device that set up several mosques", async () => {
    expect((await onTv("", `11111111.${code}.22222222`)).status).toBe(200);
  });

  it("only lets the TV read", async () => {
    const res = await request(app)
      .post(url(`/${id}/subscribe`))
      .set("Authorization", as("stranger"))
      .set("Cookie", `mosque_setup=${code}`);
    expect(res.status).toBe(404);
    expect((await onTv("/approval-photos")).status).toBe(401);
    expect((await onTv("/config")).status).toBe(401);
  });

  it("tells the screen whether the mosque is approved", async () => {
    expect((await onTv("/widget")).body.data.mosque.approval).toBe("pending");
    await sendAllPhotos("newcomer", id);
    await decide("approve");
    expect((await request(app).get(url(`/${id}/widget`))).body.data.mosque.approval).toBe("approved");
  });

  it("shuts the screen again when the mosque is declined", async () => {
    await sendAllPhotos("newcomer", id);
    await decide("decline", { reason: "This is not a mosque." });
    expect((await onTv()).status).toBe(404);
    await request(app).post(url(`/${id}/request-approval`)).set("Authorization", as("newcomer"));
    expect((await onTv()).status).toBe(200);
  });

  it("lets connected screens know of a decision at once", async () => {
    const screen = { write: vi.fn() } as any;
    addClient(id, screen);
    await decide("decline", { reason: "This is not a mosque." });
    expect(screen.write).toHaveBeenCalledTimes(1);
    await sendAllPhotos("newcomer", id);
    await request(app).post(url(`/${id}/request-approval`)).set("Authorization", as("newcomer"));
    await decide("approve");
    expect(screen.write).toHaveBeenCalledTimes(2);
    removeClient(id, screen);
  });
});

describe("deciding on a mosque", () => {
  let id: string;
  beforeEach(async () => {
    id = (await add("newcomer")).body.data.id;
    await sendAllPhotos("newcomer", id);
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

  // Extra hyphens are dropped when an address is saved, so each of these would end up as a word of the site.
  it.each(["-stats", "stats-", "--new", "audit--logs", "-approvals-"])(
    "refuses %s, for a new mosque and for a change",
    async (slug) => {
      const res = await add("newcomer", { slug });
      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain("used by the site");

      const { id, slug: own } = (await add("newcomer")).body.data;
      const change = await request(app).patch(url(`/${id}`)).set("Authorization", as("newcomer")).send({ slug });
      expect(change.status).toBe(400);
      expect(db.mosques.find((m) => m.id === id)!.slug).toBe(own);
    }
  );

  it("refuses an address without a letter or number", async () => {
    expect((await add("newcomer", { slug: "--" })).status).toBe(400);
    expect(db.mosques).toHaveLength(1);
  });

  it("saves a changed address as tidily as a new one", async () => {
    const { id, slug } = (await add("newcomer")).body.data;
    const change = (to: string) =>
      request(app).patch(url(`/${id}`)).set("Authorization", as("newcomer")).send({ slug: to });
    expect((await change(`${slug}-`)).body.data?.slug).toBe(slug); // its own, so not "already used"
    expect((await change("-an--noor-")).body.data.slug).toBe("an-noor");
  });

  it("does not uncover a waiting mosque that has a word of the site as its address", async () => {
    const { id } = (await add("newcomer")).body.data;
    db.mosques.find((m) => m.id === id)!.slug = "stats";
    for (const path of ["", "/images", "/announcements", "/widget"]) {
      expect((await request(app).get(url(`/stats${path}`))).status).toBe(404);
    }
    const res = await request(app).get(url("/stats")).set("Authorization", as("stranger"));
    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toContain("setupCode");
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

describe("a page address that copies another mosque's id", () => {
  const OPEN_ID = "cm5openmosque00000000001";
  beforeEach(() => {
    db.mosques[0].id = db.subscriptions[0].mosqueId = db.links[0].mosqueId = OPEN_ID;
  });
  /** As if it had been saved before such addresses were refused. */
  const addImpostor = async () => {
    const { id } = (await add("newcomer")).body.data;
    db.mosques.find((m) => m.id === id)!.slug = OPEN_ID;
    return id as string;
  };

  it("cannot be chosen", async () => {
    const res = await add("newcomer", { slug: OPEN_ID });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("SLUG_TAKEN");
  });

  it("cannot be switched to later", async () => {
    const { id, slug } = (await add("newcomer")).body.data;
    const change = (to: string) =>
      request(app).patch(url(`/${id}`)).set("Authorization", as("newcomer")).send({ slug: to });
    for (const taken of [OPEN_ID, "old-mosque"]) {
      const res = await change(taken);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("SLUG_TAKEN");
    }
    expect((await change(slug)).status).toBe(200); // keeping its own
    expect((await change("an-noor-kandy")).status).toBe(200);
  });

  it("cannot make the real mosque disappear", async () => {
    await addImpostor();
    for (const path of ["", "/images", "/announcements"]) {
      expect((await request(app).get(url(`/${OPEN_ID}${path}`))).status).toBe(200);
    }
  });

  it("cannot be shown in place of the real mosque", async () => {
    await addImpostor();
    expect((await request(app).get(url(`/${OPEN_ID}`))).body.data.name).toBe("Old Mosque");
  });

  it("does not uncover a hidden mosque whose id was copied", async () => {
    db.subscriptions[0].status = "pending_approval";
    await addImpostor();
    expect((await request(app).get(url(`/${OPEN_ID}`))).status).toBe(404);
    // The impostor's own admin has no say over the mosque whose id they copied
    const res = await request(app).get(url(`/${OPEN_ID}`)).set("Authorization", as("newcomer"));
    expect(res.status).toBe(404);
  });
});

describe("getting around the limit of three waiting mosques", () => {
  let id: string;
  beforeEach(async () => {
    id = (await add("newcomer")).body.data.id;
  });
  const send = (method: "post" | "patch", path: string, body: Row, who: Person = "newcomer") =>
    request(app)[method](url(`/${id}${path}`)).set("Authorization", as(who)).send(body);
  const adminsOf = (mosqueId: string) =>
    db.links.filter((l) => l.mosqueId === mosqueId && l.role === "MOSQUE_ADMIN").map((l) => l.userId);

  it.each([
    ["handing it to someone else", "post", "/transfer", { email: "stranger@x.org" }],
    ["adding a second admin", "post", "/users", { email: "stranger@x.org", role: "MOSQUE_ADMIN" }],
    ["adding yourself again as staff", "post", "/users", { email: "new@mosque.org", role: "STAFF" }],
    ["making yourself staff", "patch", "/users/u_new", { role: "STAFF" }],
  ] as const)("is not possible by %s", async (_how, method, path, body) => {
    const res = await send(method, path, body);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("AWAITING_APPROVAL");
    expect(adminsOf(id)).toEqual(["u_new"]);
    expect(db.users.find((u) => u.id === "u_stranger")!.role).toBe("PUBLIC");
  });

  it("is not possible by sending many at once", async () => {
    db.countMs = 50;
    const results = await Promise.all(Array.from({ length: 6 }, () => add("newcomer")));
    const refused = results.filter((r) => r.status !== 201);
    expect(refused.every((r) => r.body.error.code === "TOO_MANY_WAITING")).toBe(true);
    const waiting = db.links.filter((l) => l.userId === "u_new");
    expect(waiting.length).toBeLessThanOrEqual(3);
    expect(db.mosques).toHaveLength(waiting.length + 1); // and the old one
  });

  it("still lets staff help while it waits", async () => {
    expect((await send("post", "/users", { email: "stranger@x.org", role: "STAFF" })).status).toBe(201);
  });

  it("still lets a site administrator change its admins", async () => {
    const res = await send("post", "/users", { email: "stranger@x.org", role: "MOSQUE_ADMIN" }, "boss");
    expect(res.status).toBe(201);
  });

  it("no longer applies once it is approved", async () => {
    await sendAllPhotos("newcomer", id);
    await request(app).post(url(`/${id}/approve`)).set("Authorization", as("boss"));
    expect((await send("post", "/transfer", { email: "stranger@x.org" })).status).toBe(200);
  });
});

describe("copying a timetable from a mosque that is waiting", () => {
  let id: string;
  beforeEach(async () => {
    id = (await add("newcomer")).body.data.id;
    db.schedules = [{ mosqueId: id, year: 2027, source: "CALCULATED", method: null, days: [{ month: 1, day: 1, fajr: "05:00", shuruq: "06:20", dhuhr: "12:15", asr: "15:35", maghrib: "18:05", isha: "19:20" }] }];
  });
  const copy = (who: Person, to: string) =>
    request(app)
      .post(url(`/${to}/prayer-times/copy`))
      .set("Authorization", as(who))
      .send({ sourceMosqueId: id, year: 2027 });

  it("gives other mosques the same answer as a mosque without a timetable", async () => {
    const res = await copy("established", "m_open");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NO_SOURCE_SCHEDULE");
  });

  it("works for its own admin and for site administrators", async () => {
    const other = (await add("newcomer")).body.data.id;
    expect((await copy("newcomer", other)).status).toBe(201);
    expect((await copy("boss", "m_open")).status).toBe(201);
  });
});
