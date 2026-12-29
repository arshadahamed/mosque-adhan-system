import { afterEach, expect, it, vi } from "vitest";
import { DEFAULT_BRAND } from "../brand";
import { getBrand } from "../server-brand";

afterEach(() => vi.unstubAllGlobals());

const answering = (answer: () => Promise<Response>) => {
  const fetched = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(answer);
  vi.stubGlobal("fetch", fetched);
  return fetched;
};

it("reads the brand, shared between visitors until it is changed", async () => {
  const fetched = answering(async () => Response.json({ success: true, data: { ...DEFAULT_BRAND, name: "Noor" } }));
  expect((await getBrand()).name).toBe("Noor");
  expect(fetched.mock.calls[0][0]).toMatch(/\/brand$/);
  expect(fetched.mock.calls[0][1]).toMatchObject({ next: { revalidate: 60, tags: ["brand"] } });
});

it.each([
  ["cannot be reached", async () => Promise.reject(new TypeError("fetch failed"))],
  ["does not know it yet", async () => new Response("{}", { status: 404 })],
  ["answers something else", async () => new Response("<html>")],
])("is Minara when the API %s", async (_why, answer) => {
  answering(answer);
  expect(await getBrand()).toEqual(DEFAULT_BRAND);
});
