import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepVideos } from "../keep-videos";
import { fakeCaches, type Stores } from "./fake-caches";

const ORIGIN = "https://mawaqit.test";
const clip = "https://files.test/clip.mp4";
const other = "https://files.test/other.mp4";

let web: Map<string, () => Response | Promise<Response>>;
let requests: string[];
let stores: Stores;
let space: { usage: number; quota: number } | undefined;

const video = (length: string | null = "10") =>
  new Response("0123456789", { headers: length === null ? {} : { "content-length": length } });
const saved = () => [...(stores.get("mawaqit-videos-v1")?.keys() ?? [])];

beforeEach(() => {
  web = new Map([[clip, () => video()], [other, () => video()]]);
  requests = [];
  stores = new Map();
  space = { usage: 0, quota: 10 * 1024 ** 3 };
  vi.stubGlobal("window", { location: { href: `${ORIGIN}/mosques/al-noor` } });
  vi.stubGlobal("caches", fakeCaches(stores, ORIGIN, () => false));
  vi.stubGlobal("navigator", { storage: { estimate: async () => space } });
  vi.stubGlobal("fetch", async (url: string) => {
    requests.push(url);
    const reply = web.get(url);
    if (!reply) throw new TypeError("Failed to fetch");
    return reply();
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("storing videos", () => {
  it("downloads each one once, and says when it can be played", async () => {
    const upload = "/api/v1/uploads/m1/clip.mp4";
    web.set(ORIGIN + upload, () => video());
    const onStored = vi.fn();
    await keepVideos([clip, upload], onStored);
    expect(saved()).toEqual([clip, ORIGIN + upload]);
    expect(onStored).toHaveBeenCalledTimes(2);
    requests = [];
    await keepVideos([clip, upload], onStored);
    expect(requests).toEqual([]);
  });

  it("removes a video that is no longer shown", async () => {
    await keepVideos([clip], () => undefined);
    await keepVideos([other], () => undefined);
    expect(saved()).toEqual([other]);
  });

  it("does not start a download again while it is still running", async () => {
    let arrive: (file: Response) => void = () => undefined;
    web.set(clip, () => new Promise((resolve) => (arrive = resolve)));
    const run = keepVideos([clip], () => undefined);
    await vi.waitFor(() => expect(requests).toEqual([clip]));
    await keepVideos([clip], () => undefined); // an hour later, on a slow connection
    arrive(video());
    await run;
    expect(requests).toEqual([clip]);
    expect(saved()).toEqual([clip]);
  });

  it("follows a change of announcements during a download", async () => {
    let arrive: (file: Response) => void = () => undefined;
    web.set(clip, () => new Promise((resolve) => (arrive = resolve)));
    const run = keepVideos([clip, "https://files.test/never.mp4"], () => undefined);
    await vi.waitFor(() => expect(requests).toEqual([clip]));
    await keepVideos([other], () => undefined);
    arrive(video());
    await run;
    expect(requests).toEqual([clip, other]);
    expect(saved()).toEqual([other]);
  });

  it("goes on with the next one when the connection drops, and tries again later", async () => {
    const broken = new ReadableStream({ start: (c) => c.error(new TypeError("network error")) });
    web.set(clip, () => new Response(broken, { headers: { "content-length": "10" } }));
    await keepVideos([clip, other], () => undefined);
    expect(saved()).toEqual([other]);
    web.set(clip, () => video());
    await keepVideos([clip, other], () => undefined);
    expect(saved()).toEqual([other, clip]);
  });

  describe("when the browser drops a request", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());
    const drop = () => {
      throw new TypeError("Failed to fetch");
    };

    it("asks for the missing one again after a few seconds", async () => {
      web.set(clip, drop);
      await keepVideos([clip, other], () => undefined);
      expect(saved()).toEqual([other]);
      web.set(clip, () => video());
      await vi.advanceTimersByTimeAsync(5_000);
      expect(saved()).toEqual([other, clip]);
      expect(requests).toEqual([clip, other, clip]);
    });

    it("waits longer each time, and has it even when the first five requests are dropped", async () => {
      let left = 5;
      web.set(clip, () => (left-- > 0 ? drop() : video()));
      await keepVideos([clip], () => undefined);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(requests).toHaveLength(4); // at 0, 5, 15 and 35 seconds
      await vi.advanceTimersByTimeAsync(2 * 60_000);
      expect(saved()).toEqual([clip]);
    });

    it("stops after a few tries, since the next round comes within the hour", async () => {
      web.set(clip, drop);
      await keepVideos([clip], () => undefined);
      await vi.advanceTimersByTimeAsync(30 * 60_000);
      expect(requests).toHaveLength(6);
    });

    it("starts over when the list is sent again, instead of trying twice as often", async () => {
      web.set(clip, drop);
      await keepVideos([clip], () => undefined);
      await keepVideos([clip], () => undefined);
      await vi.advanceTimersByTimeAsync(30 * 60_000);
      expect(requests).toHaveLength(1 + 6);
    });

    it("leaves one that broke off midway to the next round, since it costs the whole file again", async () => {
      const broken = new ReadableStream({ start: (c) => c.error(new TypeError("network error")) });
      web.set(clip, () => new Response(broken, { headers: { "content-length": "10" } }));
      await keepVideos([clip], () => undefined);
      await vi.advanceTimersByTimeAsync(30 * 60_000);
      expect(requests).toEqual([clip]);
    });

    it("keeps to the newest list when that changed during a download", async () => {
      let fail: (reason: Error) => void = () => undefined;
      web.set(clip, () => new Promise((_, reject) => (fail = reject)));
      web.set(other, drop);
      const run = keepVideos([clip], () => undefined);
      await vi.waitFor(() => expect(requests).toEqual([clip]));
      await keepVideos([other], () => undefined);
      fail(new TypeError("Failed to fetch"));
      await run;
      web.set(other, () => video());
      await vi.advanceTimersByTimeAsync(5_000);
      expect(requests).toEqual([clip, other, other]);
      expect(saved()).toEqual([other]);
    });

    it("forgets it when the announcements change in the meantime", async () => {
      web.set(clip, drop);
      await keepVideos([clip], () => undefined);
      await keepVideos([other], () => undefined);
      await vi.advanceTimersByTimeAsync(30 * 60_000);
      expect(requests).toEqual([clip, other]);
      expect(saved()).toEqual([other]);
    });

    it("does not ask again for a video that cannot be kept", async () => {
      web.set(clip, () => video(String(500 * 1024 * 1024)));
      web.set(other, () => new Response(null, { status: 404 }));
      await keepVideos([clip, other], () => undefined);
      await vi.advanceTimersByTimeAsync(30 * 60_000);
      expect(requests).toEqual([clip, other]);
    });
  });

  it("leaves out a video too large to keep on a TV", async () => {
    web.set(clip, () => video(String(500 * 1024 * 1024)));
    await keepVideos([clip], () => undefined);
    expect(saved()).toEqual([]);
  });

  it("leaves out a video of unknown length, which could be an endless live stream", async () => {
    web.set(clip, () => video(null));
    await keepVideos([clip], () => undefined);
    expect(saved()).toEqual([]);
  });

  it("leaves out videos when space is short, so the screen itself can always be updated", async () => {
    space = { usage: 85, quota: 100 };
    await keepVideos([clip], () => undefined);
    expect(saved()).toEqual([]);
  });

  it("works on browsers that cannot say how much space is left", async () => {
    vi.stubGlobal("navigator", {});
    await keepVideos([clip], () => undefined);
    expect(saved()).toEqual([clip]);
  });

  it("does not download in circles when there are more videos than fit", async () => {
    const clips = Array.from({ length: 23 }, (_, i) => `https://files.test/${i}.mp4`);
    for (const url of clips) web.set(url, () => video());
    await keepVideos(clips, () => undefined);
    expect(saved()).toEqual(clips.slice(0, 20)); // the five adhans and fifteen announcements
    requests = [];
    await keepVideos(clips, () => undefined);
    expect(requests).toEqual([]);
  });
});
