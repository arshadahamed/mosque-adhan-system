import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../config/db.js", () => ({
  // The check for mosques still waiting for approval finds nothing.
  prisma: { mosque: { findFirst: vi.fn(() => Promise.resolve(null)) } },
}));

const { createApp } = await import("../../../app.js");
const { getConnectedClientCount, notifyMosque } = await import("../sse.js");

let server: Server;
let address: string;

beforeEach(async () => {
  server = createApp().listen(0);
  await new Promise((done) => server.once("listening", done));
  address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/mosques/m1/stream`;
});
afterEach(() => new Promise((done) => server.close(done)));

describe("live messages to screens", () => {
  it("keep arriving on an open connection, and stop being counted when the screen goes away", async () => {
    const screen = new AbortController();
    const res = await fetch(address, { signal: screen.signal });
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    expect((await reader.read()).value).toContain('{"type":"connected"}');

    await new Promise((done) => setTimeout(done, 300));
    expect(getConnectedClientCount("m1")).toBe(1);
    expect(notifyMosque("m1", { type: "flash-now", message: "Please move your car" })).toBe(1);
    expect((await reader.read()).value).toContain("Please move your car");

    screen.abort();
    await vi.waitFor(() => expect(getConnectedClientCount("m1")).toBe(0));
  });
});
