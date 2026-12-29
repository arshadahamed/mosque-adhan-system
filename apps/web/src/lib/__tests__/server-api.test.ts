import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askApi, pathPart } from "../server-api";

const URL = "http://api.test/api/v1/mosques/al-noor";
const NOW = Date.parse("2027-01-04T12:00:00Z");

/** An answer of the API, sent some seconds ago. Next hands a saved one over with its old headers. */
const answer = (status: number, text: string, secondsAgo: number | null = 0) =>
  new Response(text, {
    status,
    headers: secondsAgo === null ? {} : { date: new Date(NOW - secondsAgo * 1000).toUTCString() },
  });

const fetched = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const read = async (response: Response) => [response.status, await response.text()];

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.stubEnv("API_INTERNAL_URL", "http://api.test/");
  vi.stubGlobal("fetch", fetched);
  fetched.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("asking the API for a public page", () => {
  it("shares an answer between visitors for the given time", async () => {
    fetched.mockResolvedValueOnce(answer(200, "saved", 299));
    expect(await read(await askApi("/mosques/al-noor", 300))).toEqual([200, "saved"]);
    expect(fetched.mock.calls).toEqual([[URL, { next: { revalidate: 300 } }]]);
  });

  it("closes the pages of a mosque that was deleted, although Next still has its last good answer", async () => {
    fetched.mockResolvedValueOnce(answer(200, "saved", 301)).mockResolvedValueOnce(answer(404, "gone"));
    expect(await read(await askApi("/mosques/al-noor", 300))).toEqual([404, "gone"]);
    expect(fetched).toHaveBeenLastCalledWith(URL, expect.objectContaining({ cache: "no-store" }));
  });

  it("gives today's answer to the first visitor after a quiet time, not the old one", async () => {
    fetched.mockResolvedValueOnce(answer(200, "yesterday", 86_400)).mockResolvedValueOnce(answer(200, "today"));
    expect(await read(await askApi("/mosques/al-noor", 300))).toEqual([200, "today"]);
  });

  it.each([
    ["is in trouble", () => Promise.resolve(answer(500, "error"))],
    ["asks to wait", () => Promise.resolve(answer(429, "slow down"))],
    ["cannot be reached", () => Promise.reject(new TypeError("fetch failed"))],
  ])("keeps the old answer while the API %s", async (_, trouble) => {
    fetched.mockResolvedValueOnce(answer(200, "saved", 86_400)).mockImplementationOnce(trouble);
    expect(await read(await askApi("/mosques/al-noor", 300))).toEqual([200, "saved"]);
  });

  it("does not wait for ever for an API that does not answer", async () => {
    fetched.mockResolvedValueOnce(answer(200, "saved", 86_400)).mockResolvedValueOnce(answer(200, "today"));
    await askApi("/mosques/al-noor", 300);
    expect(fetched.mock.calls[1][1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("takes an answer without a date as it is", async () => {
    fetched.mockResolvedValueOnce(answer(200, "saved", null));
    expect(await read(await askApi("/mosques/al-noor", 300))).toEqual([200, "saved"]);
    expect(fetched).toHaveBeenCalledTimes(1);
  });
});

describe("a page's name in an address of the API", () => {
  it("is the same whether Next hands it over encoded or not", () => {
    expect(pathPart("caf%C3%A9")).toBe("caf%C3%A9");
    expect(pathPart("caf\u00e9")).toBe("caf%C3%A9");
  });

  it("cannot lead to another address", () => {
    expect(pathPart("../users?x=")).toBe("..%2Fusers%3Fx%3D");
    expect(pathPart("100%")).toBe("100%25");
  });
});
