import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getScreen, getScreenMosque } from "../screen-data";

const cookie = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "mosque_setup" && cookie.value ? { value: cookie.value } : undefined) }),
}));

const API = "http://api.test/api/v1";
const answers: Record<string, { status: number; data?: unknown }> = {};
const fetched = vi.fn(async (url: string) => {
  const { status, data } = answers[url.replace(API, "")] ?? { status: 404 };
  return new Response(JSON.stringify({ data }), { status });
});

beforeEach(() => {
  vi.stubEnv("API_INTERNAL_URL", "http://api.test/");
  vi.stubGlobal("fetch", fetched);
  cookie.value = undefined;
  fetched.mockClear();
  for (const key of Object.keys(answers)) delete answers[key];
  answers["/mosques/al-noor"] = { status: 200, data: { id: "m1", name: "Al Noor" } };
  answers["/mosques/m1/widget"] = { status: 200, data: { today: null } };
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("loading a TV page", () => {
  it("loads the mosque and its times", async () => {
    expect(await getScreen("al-noor")).toEqual({ mosque: { id: "m1", name: "Al Noor" }, widget: { today: null } });
  });

  it("shares saved answers between visitors, for a short time", async () => {
    await getScreen("al-noor");
    expect(fetched).toHaveBeenCalledWith(`${API}/mosques/al-noor`, { next: { revalidate: 300 } });
    expect(fetched).toHaveBeenCalledWith(`${API}/mosques/m1/widget`, { next: { revalidate: 60 } });
  });

  it("passes a setup code on, and never saves such an answer, because others may not see it", async () => {
    cookie.value = "01234567.76543210";
    await getScreen("al-noor");
    expect(fetched).toHaveBeenCalledTimes(2);
    for (const [, init] of fetched.mock.calls as unknown as [string, RequestInit][]) {
      expect(init).toEqual({ cache: "no-store", headers: { cookie: "mosque_setup=01234567.76543210" } });
    }
  });

  it("passes on nothing but codes", async () => {
    cookie.value = "01234567; refresh_token=stolen";
    await getScreenMosque("al-noor");
    expect(fetched).toHaveBeenCalledWith(`${API}/mosques/al-noor`, { next: { revalidate: 300 } });
  });

  it("closes the screen of a mosque that was deleted, although Next still has its last good answer", async () => {
    const day = new Date(Date.now() - 86_400_000).toUTCString();
    fetched.mockResolvedValueOnce(new Response(JSON.stringify({ data: { id: "m1" } }), { headers: { date: day } }));
    delete answers["/mosques/al-noor"];
    expect(await getScreen("al-noor")).toBeNull();
  });

  it("says when there is no such mosque", async () => {
    expect(await getScreen("unknown")).toBeNull();
  });

  it("fails loudly when the server is in trouble, so a saved copy is shown instead of an empty page", async () => {
    answers["/mosques/al-noor"] = { status: 500 };
    await expect(getScreen("al-noor")).rejects.toThrow();
  });

  it("shows the screen even when the times could not be loaded, since it asks for them itself", async () => {
    answers["/mosques/m1/widget"] = { status: 500 };
    expect(await getScreen("al-noor")).toEqual({ mosque: { id: "m1", name: "Al Noor" }, widget: null });
  });

  it("asks for the same mosque whether Next hands its name over encoded or not", async () => {
    await getScreenMosque("caf%C3%A9");
    await getScreenMosque("caf\u00e9");
    expect(fetched.mock.calls.map(([url]) => url)).toEqual(Array(2).fill(`${API}/mosques/caf%C3%A9`));
  });

  it("cannot be led to another address by a strange page name", async () => {
    await getScreenMosque("../users?x=");
    await getScreenMosque("100%");
    expect(fetched.mock.calls.map(([url]) => url)).toEqual([
      `${API}/mosques/..%2Fusers%3Fx%3D`,
      `${API}/mosques/100%25`,
    ]);
  });
});
