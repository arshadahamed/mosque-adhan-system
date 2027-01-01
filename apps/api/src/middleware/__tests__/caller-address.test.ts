import { describe, it, expect, vi, afterEach } from "vitest";
import express, { type Express } from "express";
import request from "supertest";
import { createApp } from "../../app.js";
import { env } from "../../config/env.js";
import { auditLog } from "../audit.js";

const auditRows = vi.hoisted(() => [] as Array<{ ip: string | null }>);

vi.mock("../../config/db.js", () => ({
  prisma: {
    user: { findUnique: vi.fn(() => Promise.resolve(null)) },
    auditLog: {
      create: vi.fn(({ data }: any) => {
        auditRows.push(data);
        return Promise.resolve(data);
      }),
    },
  },
}));

const original = { NODE_ENV: env.NODE_ENV, TRUST_PROXY: env.TRUST_PROXY };

afterEach(() => {
  Object.assign(env, original);
  auditRows.length = 0;
  vi.unstubAllEnvs();
});

/** The real app with its live limits (tests normally run with very high ones). */
function liveApp(proxiesInFront: number): Express {
  env.NODE_ENV = "production";
  env.TRUST_PROXY = proxiesInFront;
  return createApp();
}

async function trySignIn(app: Express, forwardedFor: string) {
  const res = await request(app)
    .post("/api/v1/auth/login")
    .set("X-Forwarded-For", forwardedFor)
    .send({ email: "nobody@example.com", password: "Password1!" });
  return res.status;
}

/** 100 wrong sign-ins, well past the limit; returns the status of the last one. */
async function hammer(app: Express, forwardedFor: (attempt: number) => string) {
  let status = 0;
  for (let i = 0; i < 100; i += 1) status = await trySignIn(app, forwardedFor(i));
  return status;
}

describe("sign-in limit", () => {
  it("is not reset by inventing a new x-forwarded-for each time", async () => {
    expect(await hammer(liveApp(0), (i) => `10.0.0.${i}`)).toBe(429);
  });

  it("behind one proxy, ignores addresses the caller put in front of the real one", async () => {
    expect(await hammer(liveApp(1), (i) => `10.0.0.${i}, 203.0.113.7`)).toBe(429);
  });

  it("behind one proxy, blocks only the visitor who went over the limit", async () => {
    const app = liveApp(1);
    expect(await hammer(app, () => "203.0.113.7")).toBe(429);
    expect(await trySignIn(app, "198.51.100.9")).toBe(401);
  });
});

describe("activity log address", () => {
  async function recordedIp(proxiesInFront: number, forwardedFor: string) {
    const app = express();
    app.set("trust proxy", proxiesInFront);
    app.post("/thing", auditLog("thing.create", "thing"), (_req, res) => {
      res.json({ ok: true });
    });
    await request(app).post("/thing").set("X-Forwarded-For", forwardedFor);
    await vi.waitFor(() => expect(auditRows).toHaveLength(1));
    return auditRows[0].ip;
  }

  it("records the connection address, not an invented one", async () => {
    expect(await recordedIp(0, "10.0.0.1")).toMatch(/127\.0\.0\.1$/);
  });

  it("behind one proxy, records the address that proxy saw", async () => {
    expect(await recordedIp(1, "10.0.0.1, 203.0.113.7")).toBe("203.0.113.7");
  });
});

describe("TRUST_PROXY setting", () => {
  async function loadWith(value: string) {
    vi.stubEnv("TRUST_PROXY", value);
    vi.resetModules();
    return (await import("../../config/env.js")).env.TRUST_PROXY;
  }

  it("is off when left blank and takes a number of proxies", async () => {
    expect(await loadWith("")).toBe(0);
    expect(await loadWith("1")).toBe(1);
  });

  it("refuses 'true', which would trust whatever address the caller sends", async () => {
    await expect(loadWith("true")).rejects.toThrow(/TRUST_PROXY/);
  });
});
