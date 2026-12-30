import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../../../app.js";
import { signAccessToken } from "../../../lib/jwt.js";
import { sendMail, sender } from "../../../lib/email.js";
import { generateTotpSecret } from "../../../lib/totp.js";
import { imageType } from "../brand.service.js";

const settings = new Map<string, any>();
let databaseDown = false;

vi.mock("../../../config/db.js", () => {
  const up = async <T>(work: () => T) => {
    if (databaseDown) throw new Error("Can't reach database server");
    return work();
  };
  const prisma = {
    setting: {
      findUnique: ({ where }: any) => up(() => (settings.has(where.key) ? { key: where.key, value: settings.get(where.key) } : null)),
      findMany: ({ where }: any) =>
        up(() => where.key.in.filter((k: string) => settings.has(k)).map((key: string) => ({ key, value: settings.get(key) }))),
      upsert: ({ where, create, update }: any) =>
        up(() => settings.set(where.key, settings.has(where.key) ? update.value : create.value)),
      deleteMany: ({ where }: any) => up(() => where.key.in.forEach((k: string) => settings.delete(k))),
    },
    auditLog: { create: vi.fn(async () => ({})) },
    user: { findUnique: vi.fn(async () => ({ id: "u1", email: "person@example.org", status: "active" })) },
    $transaction: (steps: Promise<unknown>[]) => Promise.all(steps),
  };
  return { prisma };
});
vi.mock("../../../lib/email.js", async (original) => ({ ...(await original<object>()), sendMail: vi.fn(async () => undefined) }));

const app = createApp();
const as = (role: string) => `Bearer ${signAccessToken({ sub: `user_${role}`, email: `${role}@example.org`, role })}`;
const ADMIN = as("SUPER_ADMIN");

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("light")]);
const ICO = Buffer.from([0, 0, 1, 0, 1, 0, 16, 16]);
const SVG = Buffer.from('<?xml version="1.0"?>\n<!-- mark --><svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

const send = (kind: string, file: Buffer, type = "image/png", who = ADMIN) =>
  request(app).put(`/api/v1/brand/images/${kind}`).set("Authorization", who).set("Content-Type", type).send(file);
const brand = async () => (await request(app).get("/api/v1/brand")).body.data;

beforeEach(() => {
  settings.clear();
  databaseDown = false;
  vi.mocked(sendMail).mockClear();
});

describe("the brand", () => {
  it("is Minara, without pictures of its own, until somebody changes it", async () => {
    expect(await brand()).toEqual({ name: "Minara", showName: true, logoLight: null, logoDark: null, favicon: null });
  });

  it("gets a new name from a site administrator", async () => {
    const res = await request(app).patch("/api/v1/brand").set("Authorization", ADMIN).send({ name: "  Noor Times ", showName: false });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: "Noor Times", showName: false });
    expect(await brand()).toMatchObject({ name: "Noor Times", showName: false });
  });

  it("keeps the name when only the switch changes", async () => {
    await request(app).patch("/api/v1/brand").set("Authorization", ADMIN).send({ name: "Noor" });
    await request(app).patch("/api/v1/brand").set("Authorization", ADMIN).send({ showName: false });
    expect(await brand()).toMatchObject({ name: "Noor", showName: false });
  });

  it.each(["", "   ", "x".repeat(41), "two\nlines"])("refuses the name %j", async (name) => {
    expect((await request(app).patch("/api/v1/brand").set("Authorization", ADMIN).send({ name })).status).toBe(400);
    expect((await brand()).name).toBe("Minara");
  });

  it("can only be changed by a site administrator", async () => {
    for (const role of ["MOSQUE_ADMIN", "STAFF", "PUBLIC"]) {
      expect((await request(app).patch("/api/v1/brand").set("Authorization", as(role)).send({ name: "Mine" })).status).toBe(403);
      expect((await send("favicon", PNG, "image/png", as(role))).status).toBe(403);
      expect((await request(app).delete("/api/v1/brand/images/favicon").set("Authorization", as(role))).status).toBe(403);
    }
    expect((await request(app).patch("/api/v1/brand").send({ name: "Mine" })).status).toBe(401);
    expect(settings.size).toBe(0);
  });
});

describe("its pictures", () => {
  it("are served to everybody, at an address that changes with the picture", async () => {
    expect((await send("logo-light", PNG)).status).toBe(200);
    const first = (await brand()).logoLight;
    expect(first).toMatch(/^\/api\/v1\/brand\/images\/logo-light\?v=\w+$/);

    const res = await request(app).get(first);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("image/png");
    expect(res.headers["cache-control"]).toContain("immutable");
    expect(res.body).toEqual(PNG);

    await send("logo-light", Buffer.concat([PNG, Buffer.from("2")]));
    expect((await brand()).logoLight).not.toBe(first);
    // Somebody with the old page open gets the new picture, and must not keep it as the old one
    expect((await request(app).get(first)).headers["cache-control"]).toBe("no-cache");
  });

  it("are kept apart: two logos and an icon", async () => {
    await Promise.all([send("logo-light", PNG), send("logo-dark", SVG, "image/svg+xml"), send("favicon", ICO, "image/x-icon")]);
    const now = await brand();
    expect((await request(app).get(now.logoLight)).headers["content-type"]).toBe("image/png");
    expect((await request(app).get(now.logoDark)).headers["content-type"]).toContain("image/svg+xml");
    expect((await request(app).get(now.favicon)).headers["content-type"]).toBe("image/x-icon");
  });

  it("cannot run code when an SVG is opened by itself", async () => {
    await send("logo-dark", SVG, "image/svg+xml");
    const { headers } = await request(app).get((await brand()).logoDark);
    expect(headers["content-security-policy"]).toBe("default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox");
    expect(headers["x-content-type-options"]).toBe("nosniff");
  });

  it("go back to the built-in ones when removed", async () => {
    await send("favicon", ICO);
    const old = (await brand()).favicon;
    expect((await request(app).delete("/api/v1/brand/images/favicon").set("Authorization", ADMIN)).status).toBe(200);
    expect((await brand()).favicon).toBeNull();
    expect((await request(app).get(old)).status).toBe(404);
    expect(settings.size).toBe(0);
  });

  it("must really be pictures, whatever they say they are", async () => {
    expect((await send("logo-light", Buffer.from("<html><script>alert(1)</script></html>"))).status).toBe(400);
    expect((await send("logo-light", Buffer.from('{"a":1}'), "application/json")).status).toBe(400);
    expect((await send("logo-light", ICO, "image/x-icon")).status).toBe(400); // an icon is no logo
    expect((await send("logo-light", Buffer.alloc(0))).status).toBe(400);
    expect((await send("banner", PNG)).status).toBe(404);
    expect(settings.size).toBe(0);
  });

  // What drawing programs write before the picture itself
  it.each([
    ["nothing", ""],
    ["a byte order mark and empty lines", "\uFEFF\n\n"],
    ["a declaration and a comment", '<?xml version="1.0"?>\n<!-- made <b>by</b> hand -- really -->\n'],
    ["many comments", "<!---->".repeat(500)],
    ["a doctype", '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/svg11.dtd">\n'],
    ["a doctype with entities", '<!DOCTYPE svg [\n<!ENTITY ns "http://www.w3.org/2000/svg">\n] >'],
  ])("may be an SVG that starts with %s", (_name, start) => {
    expect(imageType(Buffer.from(`${start}<svg xmlns="http://www.w3.org/2000/svg"/>`))).toBe("image/svg+xml");
  });

  // A file can be made so that a careless check needs hours for it, and nobody gets an answer meanwhile.
  // These are just large enough to notice.
  it.each([
    ["comments", "<!---->".repeat(28)],
    ["comments that never end", "<!--".repeat(4000)],
    ["declarations", "<?a?>".repeat(3000)],
    ["a doctype full of spaces", "<!DOCTYPE" + " ".repeat(16_000)],
  ])("are refused quickly when a file has only %s", (_name, text) => {
    const start = performance.now();
    expect(imageType(Buffer.from(text))).toBeNull();
    expect(performance.now() - start).toBeLessThan(100);
  });

  it("may have 1 MB", async () => {
    const big = Buffer.alloc(1024 * 1024 + 1);
    PNG.copy(big);
    const res = await send("logo-light", big);
    expect(res.status).toBe(413);
    expect(res.body.error.message).toContain("1 MB");
    expect((await send("logo-light", big.subarray(0, 1024 * 1024))).status).toBe(200);
  });
});

describe("the name elsewhere", () => {
  it("is in the emails and the API's own page", async () => {
    await request(app).patch("/api/v1/brand").set("Authorization", ADMIN).send({ name: "Noor" });
    await request(app).post("/api/v1/auth/forgot-password").send({ email: "person@example.org" });
    expect(vi.mocked(sendMail).mock.calls[0][0].subject).toBe("Reset your Noor password");
    expect((await request(app).get("/api/v1/openapi.json")).body.info.title).toBe("Noor REST and SSE API");
  });

  it("is in the authenticator app", () => {
    const { otpauthUrl } = generateTotpSecret("person@example.org", "Noor");
    expect(decodeURIComponent(otpauthUrl)).toContain("otpauth://totp/Noor (person@example.org)");
  });

  it("is the sender of the emails", () => {
    expect(sender("Mawaqit <no-reply@example.org>", "Noor")).toEqual({ name: "Noor", address: "no-reply@example.org" });
    expect(sender("no-reply@example.org", "Noor")).toEqual({ name: "Noor", address: "no-reply@example.org" });
  });

  it("falls back to Minara while the database cannot be reached", async () => {
    databaseDown = true;
    expect((await request(app).get("/api/v1/openapi.json")).body.info.title).toBe("Minara REST and SSE API");
  });
});
