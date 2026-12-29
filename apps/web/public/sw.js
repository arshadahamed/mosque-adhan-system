/*
 * Keeps mosque screens and phone pages working without internet. This worker saves the page, all
 * of its code, fonts, icons and pictures, when lib/offline.ts asks for it. The page itself saves
 * prayer times and settings (lib/use-live-widget.ts) and videos (lib/keep-videos.ts).
 */
const PAGES = "mawaqit-pages-v1";
const STATIC = "mawaqit-static-v1";
const IMAGES = "mawaqit-images-v1";
const VIDEOS = "mawaqit-videos-v1";
const LIMITS = { [PAGES]: 16, [STATIC]: 800, [IMAGES]: 80 };
const PAGE_TIMEOUT_MS = 8000;
/** With a saved copy at hand, a slow connection gets this long before the copy is shown. */
const SAVED_PAGE_AFTER_MS = 3000;
/**
 * Pages register this worker for /mosques/ only. If it runs more than that, another project once
 * registered its own /sw.js at this address, which happens on localhost, and the browser took this
 * file for a new version of it. Saved code would then hide edits, so this worker steps aside.
 */
const MISPLACED = new URL(self.registration.scope).pathname !== "/mosques/";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      if (MISPLACED) return self.registration.unregister();
      const inUse = [...Object.keys(LIMITS), VIDEOS];
      const names = await caches.keys();
      await Promise.all(
        names.filter((n) => n.startsWith("mawaqit-") && !inUse.includes(n)).map((n) => caches.delete(n))
      );
      await self.clients.claim();
    })()
  );
});

/**
 * Replaces the old copy in one step, so there is always one. Entries are kept in the order they
 * were last saved, so the first ones are the oldest.
 */
async function save(cacheName, request, response) {
  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response);
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - LIMITS[cacheName])).map((k) => cache.delete(k)));
    return true;
  } catch {
    // Storage is full or blocked. The page keeps working online.
    return false;
  }
}

const absolute = (path) => new URL(path, self.location.origin).href;

const isStatic = (url) =>
  url.origin === self.location.origin &&
  (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/lottie/"));

// ── Saving a page with everything it needs ─────────────────────────────────────

/** Every code, style and font file a page mentions, including code it only loads later. */
const filesIn = (html) => [
  ...new Set(html.match(/\/_next\/static\/[\w./~%@+-]+\.(?:js|css|woff2?)(?:\?[\w=.%-]+)?/g) ?? []),
];

/** The code a page starts with. New names here mean the site has been updated. */
const codeIn = (html) => [
  ...[...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]),
  ...[...html.matchAll(/<link[^>]+>/g)]
    .filter((m) => m[0].includes('rel="stylesheet"'))
    .map((m) => m[0].match(/href="([^"]+)"/)?.[1]),
].filter((path) => path?.startsWith("/_next/static/"));

/** A static file from storage, or from the internet and then stored. Null when neither works. */
async function keepStatic(url) {
  const saved = await caches.match(url, { cacheName: STATIC });
  if (saved) return saved;
  const response = await fetch(url).catch(() => null);
  if (!response?.ok) return null;
  return (await save(STATIC, url, response.clone())) ? response : null;
}

const savedStatic = async (url) => (await caches.match(url, { cacheName: STATIC })) ?? null;

/** Every file a page needs, including the fonts its styles use. `get` finds one file. */
async function filesFor(html, get) {
  const files = filesIn(html).map(absolute);
  const found = await Promise.all(files.map(get));
  const fonts = [];
  for (let i = 0; i < files.length; i++) {
    if (!found[i] || !new URL(files[i]).pathname.endsWith(".css")) continue;
    const css = await found[i].text();
    for (const [, path] of css.matchAll(/url\(["']?([^"')]+\.woff2?[^"')]*)["']?\)/g)) {
      fonts.push(new URL(path, files[i]).href);
    }
  }
  found.push(...(await Promise.all(fonts.map(get))));
  return { all: [...files, ...fonts], complete: !found.includes(null) };
}

/** Replaces the saved page only once all its files are stored, so a saved page always works. */
async function keepPage(url, response) {
  if (!response.ok || response.redirected) return null;
  const html = await response.clone().text();
  if (!(await filesFor(html, keepStatic)).complete) return null;
  return (await save(PAGES, url, response)) ? html : null;
}

/**
 * Stores icons, and says whether all of them are there. They keep their names when they change,
 * so all are fetched again when `version`, the code of the page that uses them, is new.
 */
async function keepIcons(icons, version) {
  const cache = await caches.open(STATIC);
  const note = absolute("/lottie/fetched-for");
  const known = await (await cache.match(note))?.text();
  if (!version || known === version) return !(await Promise.all(icons.map(keepStatic))).includes(null);
  const fetched = await Promise.all(
    icons.map(async (icon) => {
      const response = await fetch(icon, { cache: "no-cache" }).catch(() => null);
      return Boolean(response?.ok) && save(STATIC, icon, response);
    })
  );
  return !fetched.includes(false) && save(STATIC, note, new Response(version));
}

/** Removes code that no saved page, and nothing on screen, still uses. */
async function dropUnusedFiles(inUse) {
  const needed = new Set(inUse);
  const pages = await caches.open(PAGES);
  for (const request of await pages.keys()) {
    const page = await pages.match(request);
    const { all } = await filesFor(await page.text(), savedStatic);
    all.forEach((file) => needed.add(file));
  }
  const files = await caches.open(STATIC);
  for (const request of await files.keys()) {
    const isCode = new URL(request.url).pathname.startsWith("/_next/");
    if (isCode && !needed.has(request.url)) await files.delete(request);
  }
}

/**
 * Brings the saved copy of a screen up to date. Then tells the screen which code is newest, and
 * whether everything is stored. The screen may still run an earlier version of the site, so
 * everything but `pages` can be missing.
 */
async function sync(client, { pages, icons = [], loaded = [] }) {
  const [main, ...others] = pages.map(absolute);
  const response = await fetch(main, { cache: "no-cache" }).catch(() => null);
  const html = response && (await keepPage(main, response));
  const code = html && codeIn(html).map((path) => path.split("?")[0]);
  let complete = await keepIcons(icons.map(absolute), code?.join());
  if (!html) return;
  for (const url of others) {
    const page = await fetch(url, { cache: "no-cache" }).catch(() => null);
    if (!page || !(await keepPage(url, page))) complete = false;
  }
  await dropUnusedFiles(loaded.map(absolute));
  client?.postMessage({ type: "synced", page: pages[0], code, complete });
}

// ── Pictures and videos ────────────────────────────────────────────────────────

/** Asks for a readable copy first; some sites only allow showing a picture, not reading it. */
async function download(url) {
  const readable = await fetch(url, { mode: "cors" }).catch(() => null);
  if (readable?.ok) return readable;
  return fetch(url, { mode: "no-cors" }).catch(() => null);
}

async function keepPictures(pictures) {
  for (const url of pictures.map(absolute)) {
    if (await caches.match(url, { cacheName: IMAGES })) continue;
    const response = await download(url);
    if (response?.ok || response?.type === "opaque") await save(IMAGES, url, response);
  }
}

/** Addresses of stored videos, or null until storage has been read. */
let storedVideos = null;
const readStoredVideos = async () => {
  const keys = await (await caches.open(VIDEOS)).keys();
  storedVideos = new Set(keys.map((k) => k.url));
};
readStoredVideos().catch(() => undefined);

/** The video on screen. A player asks for many parts, and must not wait for the whole file each time. */
let playing = { url: "", file: null, type: "" };

/** Plays a stored video, answering the player's requests for parts of it. */
async function video(request) {
  if (playing.url !== request.url) {
    const saved = await caches.match(request.url, { cacheName: VIDEOS });
    if (!saved) return fetch(request);
    const type = saved.headers.get("content-type") ?? "video/mp4";
    playing = { url: request.url, file: await saved.blob(), type };
  }
  const { file, type } = playing;
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (!range) return new Response(file, { headers: { "content-type": type } });
  const [, from, to] = range;
  const start = from ? Number(from) : Math.max(0, file.size - Number(to));
  const end = from && to ? Math.min(Number(to), file.size - 1) : file.size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${file.size}` } });
  return new Response(file.slice(start, end + 1), {
    status: 206,
    headers: {
      "content-type": type,
      "content-length": String(end - start + 1),
      "content-range": `bytes ${start}-${end}/${file.size}`,
      "accept-ranges": "bytes",
    },
  });
}

// ── Answering requests ─────────────────────────────────────────────────────────

/** An error page is no use on a screen that has a saved copy. "Not found" is a real answer. */
const isAnswer = (response) =>
  response.ok || response.status === 404 || response.type === "opaqueredirect";

async function page(event) {
  const { request } = event;
  const { origin, pathname, search, searchParams } = new URL(request.url);
  const address = origin + pathname.replace(/\/+$/, "");
  // Someone may have typed a slash at the end. The site then sends them on, and so must this.
  if (pathname.endsWith("/")) return Response.redirect(address + search, 308);
  const saved = await caches.match(address, { cacheName: PAGES });
  const fresh = fetch(request, { signal: AbortSignal.timeout(PAGE_TIMEOUT_MS) }).then((response) => {
    if (!searchParams.has("simulate")) {
      event.waitUntil(keepPage(address, response.clone()).catch(() => undefined));
    }
    return response;
  });
  if (!saved) return fresh;
  event.waitUntil(fresh.catch(() => undefined));
  const slow = new Promise((resolve) => setTimeout(() => resolve(null), SAVED_PAGE_AFTER_MS));
  const response = await Promise.race([fresh.catch(() => null), slow]);
  return response && isAnswer(response) ? response : saved;
}

async function staticFile(event) {
  const { url } = event.request;
  const saved = await caches.match(url, { cacheName: STATIC });
  if (saved) return saved;
  const response = await fetch(event.request);
  if (response.ok) event.waitUntil(save(STATIC, url, response.clone()));
  return response;
}

async function picture(event) {
  const { url } = event.request;
  const saved = await caches.match(url, { cacheName: IMAGES });
  const fresh = download(url).then((response) => {
    if (response?.ok || response?.type === "opaque") event.waitUntil(save(IMAGES, url, response.clone()));
    return response ?? Response.error();
  });
  if (!saved) return fresh;
  event.waitUntil(fresh);
  return saved;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || MISPLACED) return;
  const url = new URL(request.url);
  if (!url.protocol.startsWith("http")) return;
  if (request.destination === "video") {
    // Videos that are not stored stay with the browser, which streams them best.
    if (!storedVideos || storedVideos.has(url.href)) event.respondWith(video(request));
    return;
  }
  if (request.headers.has("range")) return;
  if (request.mode === "navigate") event.respondWith(page(event));
  else if (isStatic(url)) event.respondWith(staticFile(event));
  else if (request.destination === "image") event.respondWith(picture(event));
});

self.addEventListener("message", (event) => {
  const { data } = event;
  let work;
  if (data?.type === "sync") work = sync(event.source, data);
  if (data?.type === "pictures") work = keepPictures(data.pictures);
  if (data?.type === "videos") work = readStoredVideos(); // the page has stored a new one
  if (work) event.waitUntil(work.catch(() => undefined));
});
