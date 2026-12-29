import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeCaches, type Stores, type Target } from "./fake-caches";

/** Runs the real public/sw.js against in-memory storage and a pretend internet. */
const ORIGIN = "https://mawaqit.test";
const KIOSK = `${ORIGIN}/mosques/al-noor`;

type Reply = (() => Response | Promise<Response>) & { noCors?: boolean };
interface FakeEvent {
  waitUntil: (work: Promise<unknown>) => void;
  respondWith: (reply: Promise<Response>) => void;
  [more: string]: unknown;
}
let web: Map<string, Reply>;
let requests: string[];
let stores: Stores;
let full: boolean;
let handlers: Record<string, (event: FakeEvent) => void>;
let registered: boolean;

const urlOf = (r: Target) => new URL(typeof r === "string" ? r : r.url, ORIGIN).href;
const bare = (url: string) => url.split("?")[0];

/** `scope` is the part of the site the worker was registered for. */
function startWorker(scope = "/mosques/") {
  handlers = {};
  registered = true;
  const caches = fakeCaches(stores, ORIGIN, () => full);
  const fetch = async (r: Target, init?: { mode?: string }) => {
    requests.push(urlOf(r));
    const reply = web.get(urlOf(r)) ?? web.get(bare(urlOf(r)));
    if (!reply || (reply.noCors && init?.mode !== "no-cors")) throw new TypeError("Failed to fetch");
    return reply();
  };
  const self = {
    location: new URL(`${ORIGIN}/sw.js`),
    registration: { scope: ORIGIN + scope, unregister: async () => !(registered = false) },
    skipWaiting: () => undefined,
    clients: { claim: async () => undefined },
    addEventListener: (type: string, fn: (event: FakeEvent) => void) => (handlers[type] = fn),
  };
  vm.runInNewContext(readFileSync(join(__dirname, "../../../public/sw.js"), "utf8"), {
    self, caches, fetch, URL, Response, Promise, AbortSignal, console,
    setTimeout: (...args: Parameters<typeof setTimeout>) => setTimeout(...args), // follows a fake clock
  });
}

/** Fires an event and waits for everything the worker does because of it. */
async function fire(type: string, event: Record<string, unknown>) {
  const work: Promise<unknown>[] = [];
  let reply: Promise<Response> | undefined;
  handlers[type]({ ...event, waitUntil: (p: Promise<unknown>) => work.push(p), respondWith: (p: Promise<Response>) => (reply = p) });
  const response = await reply;
  for (let i = 0; i < work.length; i++) await work[i];
  return response;
}

const request = (url: string, extra: Record<string, unknown> = {}) => ({
  url, method: "GET", mode: "no-cors", destination: "", ...extra,
  headers: new Headers(extra.headers as Record<string, string> | undefined),
});
const open = (url: string) => fire("fetch", { request: request(url, { mode: "navigate", destination: "document" }) });
const load = (url: string, extra?: Record<string, unknown>) => fire("fetch", { request: request(url, extra) });

const messages: unknown[] = [];
const send = (data: unknown, url = KIOSK) =>
  fire("message", { data, source: { url, postMessage: (m: unknown) => messages.push(m) } });

const saved = (name: string) => [...(stores.get(`mawaqit-${name}-v1`)?.keys() ?? [])].map((u) => u.replace(ORIGIN, ""));

const html = (version: string) =>
  `<link rel="stylesheet" href="/_next/static/chunks/${version}.css"/><script src="/_next/static/chunks/${version}.js" async=""></script>` +
  `<script>self.__next_f.push([1,"2:I[1,[\\"/_next/static/chunks/${version}-later.js\\"]"])</script>`;

function publish(version: string) {
  for (const path of ["", "/classic", "/portrait", "/eid"]) web.set(KIOSK + path, () => new Response(html(version)));
  web.set(`${ORIGIN}/_next/static/chunks/${version}.js`, () => new Response("js"));
  web.set(`${ORIGIN}/_next/static/chunks/${version}-later.js`, () => new Response("later"));
  web.set(`${ORIGIN}/_next/static/chunks/${version}.css`, () => new Response("@font-face{src:url(../media/arabic.woff2)}"));
}
const sync = (extra: Record<string, unknown> = {}) =>
  send({ type: "sync", pages: ["/mosques/al-noor", "/mosques/al-noor/eid"], icons: ["/lottie/adhan.json"], loaded: [], ...extra });

beforeEach(() => {
  web = new Map();
  requests = [];
  stores = new Map();
  full = false;
  messages.length = 0;
  publish("one");
  web.set(`${ORIGIN}/_next/static/media/arabic.woff2`, () => new Response("font"));
  web.set(`${ORIGIN}/lottie/adhan.json`, () => new Response("{}"));
  startWorker();
});

describe("storing a screen", () => {
  it("keeps the page with all its code, fonts and icons, even ones not used yet", async () => {
    await sync();
    expect(saved("pages")).toEqual(["/mosques/al-noor", "/mosques/al-noor/eid"]);
    expect(saved("static").sort()).toEqual([
      "/_next/static/chunks/one-later.js", "/_next/static/chunks/one.css", "/_next/static/chunks/one.js",
      "/_next/static/media/arabic.woff2", "/lottie/adhan.json", "/lottie/fetched-for",
    ]);
  });

  it("opens without internet, with everything it needs", async () => {
    await sync();
    web.clear();
    startWorker(); // the device was restarted
    expect(await (await open(KIOSK))!.text()).toContain("one.js");
    expect(await (await load(`${ORIGIN}/_next/static/chunks/one-later.js`))!.text()).toBe("later");
    expect((await load(`${ORIGIN}/lottie/adhan.json`))!.ok).toBe(true);
  });

  it("keeps the old page when the connection drops halfway through an update", async () => {
    await sync();
    publish("two");
    web.delete(`${ORIGIN}/_next/static/chunks/two-later.js`);
    await sync();
    await open(KIOSK);
    web.clear();
    expect(await (await open(KIOSK))!.text()).toContain("one.js");
    expect((await load(`${ORIGIN}/_next/static/chunks/one.js`))!.ok).toBe(true);
  });

  it("keeps the old page when the device has no room for the new one", async () => {
    await sync();
    full = true;
    await sync(); // same code, freshly fetched page
    publish("two");
    await sync();
    await open(KIOSK);
    web.clear();
    expect(await (await open(KIOSK))!.text()).toContain("one.js");
    expect(await (await load(`${ORIGIN}/_next/static/chunks/one.js`))!.text()).toBe("js");
  });

  it("fetches icons again when the site is updated, because they keep their names", async () => {
    const icon = `${ORIGIN}/lottie/adhan.json`;
    await sync();
    web.set(icon, () => new Response("new drawing"));
    requests = [];
    await sync();
    expect(requests).not.toContain(icon);
    publish("two");
    await sync();
    expect(await (await load(icon))!.text()).toBe("new drawing");
    web.delete(icon);
    publish("three");
    await sync();
    expect(await (await load(icon))!.text()).toBe("new drawing");
  });

  it("keeps the icons of a screen when a phone page is opened on the same device", async () => {
    await sync();
    await sync({ pages: ["/mosques/al-noor/classic"], icons: [] });
    expect(saved("static")).toContain("/lottie/adhan.json");
  });

  it("tells the screen which code the newest page uses, and drops code nothing needs", async () => {
    await sync();
    publish("two");
    await sync({ loaded: ["/_next/static/chunks/one.js"] });
    expect(messages.at(-1)).toEqual({
      type: "synced",
      page: "/mosques/al-noor",
      code: ["/_next/static/chunks/two.js", "/_next/static/chunks/two.css"],
      complete: true,
    });
    expect(saved("static")).toContain("/_next/static/chunks/two-later.js");
    expect(saved("static")).toContain("/_next/static/chunks/one.js"); // still running on screen
    expect(saved("static")).not.toContain("/_next/static/chunks/one-later.js");
  });

  it("tells the screen when a layout or an icon is still missing, so that it can try again", async () => {
    web.delete(`${KIOSK}/eid`);
    await sync();
    publish("one");
    web.delete(`${ORIGIN}/lottie/adhan.json`);
    await sync({ icons: ["/lottie/adhan.json", "/lottie/sun.json"] });
    web.set(`${ORIGIN}/lottie/sun.json`, () => new Response("{}"));
    await sync({ icons: ["/lottie/sun.json"] });
    expect(messages.map((m) => (m as { complete: boolean }).complete)).toEqual([false, false, true]);
  });

  it("still updates a page from an earlier version, which may not send everything", async () => {
    await send({ type: "sync", pages: ["/mosques/al-noor"] });
    expect(saved("pages")).toEqual(["/mosques/al-noor"]);
    expect(messages).toHaveLength(1);
  });

  it("says nothing about new code when the server cannot be reached", async () => {
    await sync();
    messages.length = 0;
    web.clear();
    await sync();
    expect(messages).toEqual([]);
    expect(saved("static")).toContain("/_next/static/chunks/one.js");
  });
});

describe("opening a screen on a bad connection", () => {
  it("opens an address with a slash at the end, as the site does online", async () => {
    await sync();
    web.clear();
    const reply = await open(`${KIOSK}/?theme=emerald`);
    expect([reply!.status, reply!.headers.get("location")]).toEqual([308, `${KIOSK}?theme=emerald`]);
  });

  it("shows the saved page after 3 seconds instead of waiting", async () => {
    await sync();
    web.set(KIOSK, () => new Promise(() => undefined));
    vi.useFakeTimers();
    try {
      let shown = false;
      handlers.fetch({
        request: request(KIOSK, { mode: "navigate" }),
        waitUntil: () => undefined,
        respondWith: (p: Promise<Response>) => void p.then(() => (shown = true)),
      });
      await vi.advanceTimersByTimeAsync(2_900);
      expect(shown).toBe(false);
      await vi.advanceTimersByTimeAsync(200);
      expect(shown).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps one copy of a page, whatever is added to its address", async () => {
    await sync();
    publish("two");
    await open(`${KIOSK}?from=menu`);
    expect(saved("pages")).toEqual(["/mosques/al-noor/eid", "/mosques/al-noor"]);
    web.clear();
    expect(await (await open(`${KIOSK}?tv=2`))!.text()).toContain("two.js");
  });

  it.each([500, 503, 429, 403])("shows the saved page instead of error %i", async (status) => {
    await sync();
    web.set(KIOSK, () => new Response("oops", { status }));
    expect(await (await open(KIOSK))!.text()).toContain("one.js");
  });

  it("believes the server when a mosque no longer exists", async () => {
    await sync();
    web.set(KIOSK, () => new Response("Mosque not found", { status: 404 }));
    expect(await (await open(KIOSK))!.text()).toBe("Mosque not found");
  });
});

describe("an update of the worker itself", () => {
  it("clears storage of earlier versions, and nothing else", async () => {
    for (const name of ["mawaqit-pages-v1", "mawaqit-videos-v1", "mawaqit-pages-v0", "someone-else"]) stores.set(name, new Map());
    await fire("activate", {});
    expect([...stores.keys()].sort()).toEqual(["mawaqit-pages-v1", "mawaqit-videos-v1", "someone-else"]);
    expect(registered).toBe(true);
  });

  // Another project on localhost may have registered its own /sw.js for all pages. The browser then
  // gets this file as an update of it, and saved code would hide every edit during development.
  it("steps aside when it was registered for more than the mosque pages", async () => {
    await sync();
    startWorker("/");
    await fire("activate", {});
    expect(registered).toBe(false);
    // Pages that are already open keep asking until they are loaded again
    expect(await open(KIOSK)).toBeUndefined();
    expect(await load(`${ORIGIN}/_next/static/chunks/one.js`)).toBeUndefined();
  });
});

describe("pictures and videos", () => {
  const poster = "https://files.test/poster.png";
  const clip = "https://files.test/clip.mp4";
  const other = "https://other.test/logo.png";
  const range = (value: string) => load(clip, { destination: "video", headers: { range: value } });

  beforeEach(() => {
    web.set(poster, () => new Response("picture"));
    web.set(other, Object.assign(() => new Response("logo"), { noCors: true }));
  });

  it("stores pictures before they are first shown, also from sites that allow showing only", async () => {
    await send({ type: "pictures", pictures: [poster, other] });
    web.clear();
    expect(await (await load(poster, { destination: "image" }))!.text()).toBe("picture");
    expect(await (await load(other, { destination: "image" }))!.text()).toBe("logo");
  });

  it("keeps the readable copy of a picture when it is shown", async () => {
    await send({ type: "pictures", pictures: [poster] });
    requests = [];
    await load(poster, { destination: "image" });
    expect(requests).toEqual([poster]); // looked for a newer one
    web.clear();
    expect(await (await load(poster, { destination: "image" }))!.text()).toBe("picture");
  });

  it("plays a video the page has stored, in the parts the player asks for", async () => {
    await send({ type: "videos" }); // none yet, so the browser streams it itself
    expect(await range("bytes=0-")).toBeUndefined();
    stores.get("mawaqit-videos-v1")!.set(clip, new Response("0123456789", { headers: { "content-type": "video/mp4" } }));
    await send({ type: "videos" });
    const start = (await range("bytes=0-"))!;
    expect(start.status).toBe(206);
    expect(start.headers.get("content-range")).toBe("bytes 0-9/10");
    expect(start.headers.get("content-type")).toBe("video/mp4");
    const middle = (await range("bytes=4-6"))!;
    expect(middle.headers.get("content-range")).toBe("bytes 4-6/10");
    expect(await middle.text()).toBe("456");
  });
});
