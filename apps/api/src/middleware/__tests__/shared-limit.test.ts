import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Express } from "express";
import request from "supertest";
import { createApp } from "../../app.js";
import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";

vi.mock("../../config/db.js", () => ({
  prisma: { user: { findUnique: vi.fn(() => Promise.resolve(null)) } },
}));

const WINDOW_MS = 15 * 60_000;
const TOKEN = "stand-in-token";
const original = {
  NODE_ENV: env.NODE_ENV,
  UPSTASH_REDIS_REST_URL: env.UPSTASH_REDIS_REST_URL,
  UPSTASH_REDIS_REST_TOKEN: env.UPSTASH_REDIS_REST_TOKEN,
};

/** Upstash's POST /pipeline, holding numbers and expiry times in memory. */
const store = {
  values: new Map<string, number>(),
  expiries: new Map<string, number>(),
  answers: true,
};
let server: Server;

function run([command, key, arg]: [string, string, number]) {
  if (command === "INCR") {
    store.values.set(key, (store.values.get(key) ?? 0) + 1);
    return { result: store.values.get(key) };
  }
  if (command === "PEXPIRE") {
    store.expiries.set(key, arg);
    return { result: 1 };
  }
  return { error: `ERR Command is not available: '${command}'` };
}

beforeEach(async () => {
  store.values.clear();
  store.expiries.clear();
  store.answers = true;
  // A fixed clock, so no run can straddle two 15-minute windows
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-29T06:01:00Z") });
  server = createServer(async (req, res) => {
    if (!store.answers) return; // never replies
    let body = "";
    for await (const chunk of req) body += chunk;
    res.setHeader("Content-Type", "application/json");
    if (req.headers.authorization !== `Bearer ${TOKEN}`) {
      res.writeHead(401).end(JSON.stringify({ error: "WRONGPASS invalid password" }));
    } else if (req.method !== "POST" || req.url !== "/pipeline") {
      res.writeHead(400).end(JSON.stringify({ error: "ERR unexpected request" }));
    } else {
      res.end(JSON.stringify(JSON.parse(body).map(run)));
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  env.NODE_ENV = "production"; // live limits
  env.UPSTASH_REDIS_REST_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  env.UPSTASH_REDIS_REST_TOKEN = TOKEN;
});

afterEach(async () => {
  Object.assign(env, original);
  vi.useRealTimers();
  vi.restoreAllMocks();
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
});

async function trySignIn(app: Express) {
  const res = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: "nobody@example.com", password: "Password1!" });
  return res.status;
}

/** 100 wrong sign-ins, well past the limit; returns the status of the last one. */
async function hammer(app: Express) {
  let status = 0;
  for (let i = 0; i < 100; i += 1) status = await trySignIn(app);
  return status;
}

describe("sign-in limit across copies of the API", () => {
  it("blocks a caller on every copy once they go over the limit on one", async () => {
    const [first, second] = [createApp(), createApp()];
    expect(await hammer(first)).toBe(429);
    expect(await trySignIn(second)).toBe(429);
  });

  it("lets the caller try again in the next 15 minutes", async () => {
    const app = createApp();
    expect(await hammer(app)).toBe(429);
    vi.setSystemTime(Date.now() + WINDOW_MS);
    expect(await trySignIn(app)).toBe(401);
  });

  it("stores only counts that expire by themselves", async () => {
    await trySignIn(createApp());
    expect(store.values.size).toBe(1);
    expect([...store.expiries]).toEqual([[[...store.values.keys()][0], WINDOW_MS]]);
  });

  it("does not send ordinary requests to the shared store", async () => {
    await request(createApp()).get("/api/v1/health");
    expect(store.values.size).toBe(0);
  });
});

describe("when the shared store has a problem", () => {
  beforeEach(() => {
    vi.spyOn(logger, "warn").mockImplementation(() => {});
  });

  it("still limits sign-ins, counting in this copy, when the token is wrong", async () => {
    env.UPSTASH_REDIS_REST_TOKEN = "wrong";
    const app = createApp();
    expect(await trySignIn(app)).toBe(401);
    expect(await hammer(app)).toBe(429);
    expect(logger.warn).toHaveBeenCalled();
  });

  it("still limits sign-ins when the store cannot be reached", async () => {
    env.UPSTASH_REDIS_REST_URL = "http://127.0.0.1:1";
    const app = createApp();
    expect(await trySignIn(app)).toBe(401);
    expect(await hammer(app)).toBe(429);
  });

  it("does not keep a sign-in waiting when the store never answers", async () => {
    store.answers = false;
    const started = performance.now();
    expect(await trySignIn(createApp())).toBe(401);
    expect(logger.warn).toHaveBeenCalled();
    expect(performance.now() - started).toBeLessThan(3000);
  });
});
